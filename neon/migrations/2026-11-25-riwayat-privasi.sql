-- Privasi riwayat tiket (25 November 2026).
--
-- Sebelumnya riwayat_tiket(p_phone) mengembalikan kode tiket, nama pasien, dan
-- jadwal hanya dengan nomor HP. Kode tiket + nomor HP adalah kredensial
-- /reschedule, jadi siapa pun yang mengetahui satu nomor HP bisa memindahkan
-- janji temu orang lain.
--
-- Perbaikan:
--   1. Parameter kode tiket ditambahkan. Tanpa kode, hasil per-HP DISAMARKAN:
--      kode tiket hanya "RSAU-YYMMDD-••••" dan nama pasien menjadi "P***".
--      Data penuh hanya keluar bila kode + nomor HP cocok (seperti cek_tiket).
--   2. Rate limit per nomor: maksimal 8 percobaan per 10 menit → RATE_LIMIT.
--      Catatan percobaan disimpan sebagai hash SHA-256 nomor di tabel
--      riwayat_attempts (RLS aktif, tanpa policy, tanpa grant Data API).
--   3. Signature lama di-drop agar panggilan tanpa kode tidak lagi
--      mengembalikan data penuh lewat overload lama.

create table if not exists public.riwayat_attempts (
  id           bigserial primary key,
  phone_hash   text not null,
  attempted_at timestamptz not null default now()
);

create index if not exists riwayat_attempts_phone_idx
  on public.riwayat_attempts (phone_hash, attempted_at desc);
create index if not exists riwayat_attempts_at_idx
  on public.riwayat_attempts (attempted_at);

alter table public.riwayat_attempts enable row level security;
revoke all on public.riwayat_attempts from authenticated, anonymous;
revoke all on sequence public.riwayat_attempts_id_seq from authenticated, anonymous;

drop function if exists public.riwayat_tiket(text);
drop function if exists public.riwayat_tiket(text, text);

create or replace function public.riwayat_tiket(p_phone text, p_code text)
returns table(
  code text, queue_no int, doctor_name text, poli text, room text,
  date date, start_time time, end_time time, status text, patient_name text,
  masked boolean
)
language plpgsql volatile security definer
set search_path = public
as $$
declare
  v_phone    text := regexp_replace(coalesce(p_phone, ''), '\D', '', 'g');
  v_key      text;
  v_attempts int;
  v_code     text := nullif(upper(btrim(coalesce(p_code, ''))), '');
begin
  if length(v_phone) < 9 or length(v_phone) > 15 then
    raise exception 'NOMOR_TIDAK_VALID' using errcode = 'P0001';
  end if;

  v_key := encode(sha256(convert_to(v_phone, 'UTF8')), 'hex');

  -- Serialisasi per nomor agar percobaan bersamaan tidak lolos rate limit.
  perform pg_advisory_xact_lock(hashtext('riwayat:' || v_key));

  -- Buang catatan lama nomor ini; sesekali bersihkan seluruh tabel.
  delete from riwayat_attempts
   where phone_hash = v_key and attempted_at < now() - interval '1 day';
  if random() < 0.02 then
    delete from riwayat_attempts where attempted_at < now() - interval '1 day';
  end if;

  insert into riwayat_attempts (phone_hash) values (v_key);

  select count(*) into v_attempts
    from riwayat_attempts
   where phone_hash = v_key and attempted_at > now() - interval '10 minutes';
  if v_attempts > 8 then
    raise exception 'RATE_LIMIT' using errcode = 'P0001';
  end if;

  if v_code is not null then
    -- Kode + nomor HP cocok: data penuh (dasar /tiket dan /riwayat detail).
    return query
      select a.code, a.queue_no::int, a.doctor_name, a.poli, a.room,
             a.date, a.start_time, a.end_time, a.status, a.patient_name, false
      from appointments a
      where a.phone = v_phone and a.code = v_code
      order by a.date desc
      limit 1;
  else
    -- Hanya nomor HP: riwayat tetap terlihat, tetapi kode & nama disamarkan
    -- supaya tidak bisa dipakai memindahkan jadwal (ubah_jadwal butuh kode).
    return query
      select left(a.code, 10) || '••••' as code,
             a.queue_no::int, a.doctor_name, a.poli, a.room,
             a.date, a.start_time, a.end_time, a.status,
             regexp_replace(coalesce(a.patient_name, ''), '(^|\s)(\S)\S*', '\1\2***', 'g'),
             true
      from appointments a
      where a.phone = v_phone
      order by a.date desc, a.created_at desc
      limit 50;
  end if;
end;
$$;

revoke all on function public.riwayat_tiket(text, text) from public;
grant execute on function public.riwayat_tiket(text, text) to anonymous, authenticated;
