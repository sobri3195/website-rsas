-- Batas penyalahgunaan pendaftaran online (25 November 2026).
--
-- Sebelumnya daftar_online hanya membatasi kuota per slot, sehingga satu
-- nomor HP (atau skrip dengan satu nomor) bisa menghabiskan slot sehari.
-- Migrasi ini menambahkan, di dalam transaksi yang sama:
--
--   1. Nomor HP wajib 9–15 digit           → error NOMOR_TIDAK_VALID
--   2. Maksimal 2 tiket per nomor per tanggal → error BATAS_NOMOR
--   3. Maksimal 5 percobaan per nomor per 10 menit → error RATE_LIMIT
--
-- Catatan percobaan disimpan sebagai hash SHA-256 nomor (bukan nomor asli)
-- di tabel appointment_attempts, yang tidak dapat diakses lewat Data API:
-- RLS aktif tanpa policy dan grant dicabut. Fungsi SECURITY DEFINER tetap
-- bisa membacanya karena pemilik tabel melewati RLS.

create table if not exists public.appointment_attempts (
  id           bigserial primary key,
  phone_hash   text not null,
  attempted_at timestamptz not null default now()
);

create index if not exists appointment_attempts_phone_idx
  on public.appointment_attempts (phone_hash, attempted_at desc);
create index if not exists appointment_attempts_at_idx
  on public.appointment_attempts (attempted_at);

alter table public.appointment_attempts enable row level security;
revoke all on public.appointment_attempts from authenticated, anonymous;
revoke all on sequence public.appointment_attempts_id_seq from authenticated, anonymous;

-- daftar_online(...): batas kapasitas slot (tetap), ditambah batas per nomor
-- HP per tanggal dan rate limit percobaan. Signature tidak berubah supaya
-- pemanggil lama tetap kompatibel.
create or replace function daftar_online(
  p_doctor_slug text, p_doctor_name text, p_poli text, p_room text,
  p_date date, p_start time, p_end time, p_capacity int,
  p_name text, p_phone text, p_payment text, p_complaint text
)
returns table(
  code text, queue_no int, doctor_name text, poli text, room text,
  date date, start_time time, end_time time, status text
)
language plpgsql security definer
set search_path = public
as $$
declare
  v_phone      text := regexp_replace(coalesce(p_phone, ''), '\D', '', 'g');
  v_phone_key  text;
  v_attempts   int;
  v_same_phone int;
  v_count      int;
  v_queue      int;
  v_code       text;
  v_stamp      text := to_char(p_date, 'YYMMDD');
  v_alphabet   constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  v_pos        int;
  v_phone_limit  constant int := 2;  -- tiket per nomor HP per tanggal
  v_rate_limit   constant int := 5;  -- percobaan per nomor per jendela
  v_rate_window  constant interval := interval '10 minutes';
begin
  if length(v_phone) < 9 or length(v_phone) > 15 then
    raise exception 'NOMOR_TIDAK_VALID' using errcode = 'P0001';
  end if;

  v_phone_key := encode(sha256(convert_to(v_phone, 'UTF8')), 'hex');

  -- Serialisasi per nomor: dua permintaan bersamaan tidak bisa sama-sama
  -- lolos batas harian, dan pencatatan percobaan tidak saling menimpa.
  perform pg_advisory_xact_lock(hashtext('phone:' || v_phone_key));

  -- Buang catatan lama nomor ini; sesekali bersihkan seluruh tabel agar
  -- skrip yang mengganti-ganti nomor tidak menumpuk data selamanya.
  delete from appointment_attempts
   where phone_hash = v_phone_key and attempted_at < now() - interval '1 day';
  if random() < 0.02 then
    delete from appointment_attempts where attempted_at < now() - interval '1 day';
  end if;

  insert into appointment_attempts (phone_hash) values (v_phone_key);

  select count(*) into v_attempts
    from appointment_attempts
   where phone_hash = v_phone_key and attempted_at > now() - v_rate_window;
  if v_attempts > v_rate_limit then
    raise exception 'RATE_LIMIT' using errcode = 'P0001';
  end if;

  select count(*) into v_same_phone
    from appointments a
   where regexp_replace(a.phone, '\D', '', 'g') = v_phone
     and a.date = p_date
     and a.status <> 'batal';
  if v_same_phone >= v_phone_limit then
    raise exception 'BATAS_NOMOR' using errcode = 'P0001';
  end if;

  perform pg_advisory_xact_lock(hashtext('slot:' || p_doctor_slug || '|' || p_date::text));

  select count(*) into v_count from appointments a
   where a.doctor_slug = p_doctor_slug and a.date = p_date
     and a.start_time = p_start and a.status <> 'batal';

  if v_count >= least(p_capacity, 4) then
    raise exception 'SLOT_PENUH' using errcode = 'P0001';
  end if;

  select coalesce(max(a.queue_no), 0) + 1 into v_queue from appointments a
   where a.doctor_slug = p_doctor_slug and a.date = p_date;

  loop
    v_code := 'RSAU-' || v_stamp || '-';
    for v_pos in 1..4 loop
      v_code := v_code || substr(v_alphabet, 1 + floor(random() * length(v_alphabet))::int, 1);
    end loop;
    exit when not exists (select 1 from appointments a where a.code = v_code);
  end loop;

  insert into appointments (code, doctor_slug, doctor_name, poli, room, date, start_time, end_time,
                            capacity, queue_no, patient_name, phone, payment, complaint, user_id)
  values (v_code, p_doctor_slug, p_doctor_name, p_poli, p_room, p_date, p_start, p_end,
          least(p_capacity, 4), v_queue, p_name, v_phone, p_payment, p_complaint,
          nullif(current_setting('request.jwt.claims', true)::jsonb ->> 'sub', ''));

  return query
    select a.code, a.queue_no::int, a.doctor_name, a.poli, a.room,
           a.date, a.start_time, a.end_time, a.status
    from appointments a where a.code = v_code;
end;
$$;

grant execute on function daftar_online(text, text, text, text, date, time, time, int, text, text, text, text)
  to anonymous, authenticated;
