-- RSAS versi Neon: skema awal untuk Data API + RPC.
--
-- Jalankan sekali di Neon → SQL Editor (database rsas). Satu-satunya
-- sumber kebenaran skema; folder supabase/ era lama sudah dihapus.
--
-- Desain: data modul disimpan sebagai satu JSONB per tabel (blob), sehingga
-- aplikasi tetap membaca/menulis record yang sama tanpa perubahan logika.
-- Login memakai klaim JWT app_metadata dari Neon Auth; RLS pada Neon Data API
-- membaca klaim tersebut.

create extension if not exists pgcrypto;

create table if not exists public.skm_responses (
  id          text primary key,
  data        jsonb not null default '{}'::jsonb,
  unit        text not null default '',
  user_id     text,
  created_at  timestamptz not null default now()
);

create table if not exists public.ikp_reports (
  id          text primary key,
  data        jsonb not null default '{}'::jsonb,
  unit        text not null default '',
  user_id     text,
  created_at  timestamptz not null default now()
);

create table if not exists public.sigat_attendance (
  id          text primary key,
  data        jsonb not null default '{}'::jsonb,
  employee    text not null default '',
  user_id     text,
  created_at  timestamptz not null default now()
);

create table if not exists public.sigat_requests (
  id          text primary key,
  data        jsonb not null default '{}'::jsonb,
  status      text not null default 'menunggu',
  user_id     text,
  created_at  timestamptz not null default now()
);

-- Pengaduan & newsletter dari formulir publik (footer / halaman pengaduan).
-- Formulir ini untuk pengunjung anonim. Keduanya ditulis HANYA lewat RPC
-- SECURITY DEFINER di bawah (kirim_pengaduan/kirim_newsletter) — tabelnya
-- dikunci total untuk akses langsung (tanpa grant/policy tulis), karena
-- INSERT langsung + return=representation gagal RLS dan membocorkan via
-- SELECT. BACA dibatasi Tim KP (is_quality_admin): data pengaduan bersifat
-- rahasia dan tidak boleh bocor seperti kebocoran appointments dulu (lihat
-- catatan privasi di bawah). Newsletter bersifat append-only: satu baris
-- per pengiriman (subscription 'aktif'/'berhenti'); baris terbaru per email
-- yang berlaku.
create table if not exists public.complaints (
  id          text primary key,
  data        jsonb not null default '{}'::jsonb,
  category    text not null default 'pengaduan',
  user_id     text,
  created_at  timestamptz not null default now()
);

create table if not exists public.newsletter_subscribers (
  id            text primary key,
  data          jsonb not null default '{}'::jsonb,
  email         text not null default '',
  subscription  text not null default 'aktif',
  user_id       text,
  created_at    timestamptz not null default now()
);

create table if not exists public.appointments (
  code          text primary key,
  doctor_slug   text not null,
  doctor_name   text not null,
  poli          text not null,
  room          text,
  date          date not null,
  start_time    time not null,
  end_time      time not null,
  capacity      smallint not null default 4 check (capacity between 1 and 4),
  queue_no      smallint not null check (queue_no > 0),
  patient_name  text not null,
  phone         text not null,
  payment       text not null default 'umum',
  complaint     text,
  status        text not null default 'menunggu',
  user_id     text,
  created_at    timestamptz not null default now(),
  unique (doctor_slug, date, queue_no)
);

-- Jadwal yang diizinkan untuk pendaftaran. RPC memvalidasi katalog ini di
-- server; data dari browser tidak dijadikan sumber kebenaran.
create table if not exists public.doctor_schedules (
  doctor_slug text not null,
  doctor_name text not null,
  poli        text not null,
  room        text not null,
  weekday     smallint not null check (weekday between 0 and 6),
  block_start time not null,
  block_end   time not null check (block_end > block_start),
  active      boolean not null default true,
  primary key (doctor_slug, weekday, block_start)
);
alter table public.doctor_schedules enable row level security;
revoke all on public.doctor_schedules from anonymous, authenticated;

-- Jadwal sesuai katalog frontend saat migrasi ini dibuat; perbarui setelah
-- jadwal resmi dikonfirmasi oleh rumah sakit.
update public.doctor_schedules set active = false;
insert into public.doctor_schedules
  (doctor_slug, doctor_name, poli, room, weekday, block_start, block_end)
values
  ('dr-ary-eko-arjuananto-sp-pd', 'dr. Ary Eko Arjunanto, Sp.PD', 'Penyakit Dalam', 'Poliklinik Spesialis Penyakit Dalam', 3, '08:00', '10:00'),
  ('dr-ary-eko-arjuananto-sp-pd', 'dr. Ary Eko Arjunanto, Sp.PD', 'Penyakit Dalam', 'Poliklinik Spesialis Penyakit Dalam', 4, '08:00', '10:00'),
  ('dr-ardi-sp-jp', 'dr. Ardi Yudha, Sp.JP', 'Jantung', 'Poliklinik Spesialis Jantung', 5, '08:00', '10:00'),
  ('dr-hambrah-sri-atradewi', 'dr. Hambrah Sri Atradewi, Sp.A', 'Anak', 'Poliklinik Spesialis Anak', 1, '08:00', '11:00'),
  ('dr-hambrah-sri-atradewi', 'dr. Hambrah Sri Atradewi, Sp.A', 'Anak', 'Poliklinik Spesialis Anak', 2, '08:00', '11:00'),
  ('dr-hambrah-sri-atradewi', 'dr. Hambrah Sri Atradewi, Sp.A', 'Anak', 'Poliklinik Spesialis Anak', 4, '08:00', '11:00'),
  ('dr-hambrah-sri-atradewi', 'dr. Hambrah Sri Atradewi, Sp.A', 'Anak', 'Poliklinik Spesialis Anak', 5, '08:00', '11:00'),
  ('cinantya-dwi-jayanti', 'dr. Cinantya Dwi Jayanti, Sp.OG', 'Obgyn', 'Poliklinik Spesialis Obgyn', 1, '08:00', '11:00'),
  ('cinantya-dwi-jayanti', 'dr. Cinantya Dwi Jayanti, Sp.OG', 'Obgyn', 'Poliklinik Spesialis Obgyn', 2, '08:00', '11:00'),
  ('cinantya-dwi-jayanti', 'dr. Cinantya Dwi Jayanti, Sp.OG', 'Obgyn', 'Poliklinik Spesialis Obgyn', 3, '11:00', '15:00'),
  ('cinantya-dwi-jayanti', 'dr. Cinantya Dwi Jayanti, Sp.OG', 'Obgyn', 'Poliklinik Spesialis Obgyn', 5, '08:00', '12:00'),
  ('dr-widyo-pramono-sp-n', 'dr. Widyo Pramono, Sp.N', 'Saraf', 'Poliklinik Spesialis Saraf', 1, '11:00', '13:00'),
  ('dr-widyo-pramono-sp-n', 'dr. Widyo Pramono, Sp.N', 'Saraf', 'Poliklinik Spesialis Saraf', 2, '11:00', '13:00'),
  ('dr-widyo-pramono-sp-n', 'dr. Widyo Pramono, Sp.N', 'Saraf', 'Poliklinik Spesialis Saraf', 3, '11:00', '13:00'),
  ('dr-widyo-pramono-sp-n', 'dr. Widyo Pramono, Sp.N', 'Saraf', 'Poliklinik Spesialis Saraf', 4, '11:00', '13:00'),
  ('dr-widyo-pramono-sp-n', 'dr. Widyo Pramono, Sp.N', 'Saraf', 'Poliklinik Spesialis Saraf', 5, '11:00', '13:00'),
  ('dr-yongki-sp-b-et', 'dr. Yongki, Sp.B-ET', 'Bedah', 'Poliklinik Bedah Umum', 1, '08:00', '10:00'),
  ('dr-yongki-sp-b-et', 'dr. Yongki, Sp.B-ET', 'Bedah', 'Poliklinik Bedah Umum', 3, '08:00', '10:00'),
  ('dr-ferdik-sukma-wahyudin-sp-s', 'dr. Ferdik Sukma Wahyudin, Sp.S', 'Saraf', 'Poliklinik Spesialis Saraf', 1, '08:00', '10:00'),
  ('dr-ferdik-sukma-wahyudin-sp-s', 'dr. Ferdik Sukma Wahyudin, Sp.S', 'Saraf', 'Poliklinik Spesialis Saraf', 2, '10:00', '12:00'),
  ('dr-ferdik-sukma-wahyudin-sp-s', 'dr. Ferdik Sukma Wahyudin, Sp.S', 'Saraf', 'Poliklinik Spesialis Saraf', 3, '10:00', '12:00'),
  ('dr-ferdik-sukma-wahyudin-sp-s', 'dr. Ferdik Sukma Wahyudin, Sp.S', 'Saraf', 'Poliklinik Spesialis Saraf', 4, '10:00', '12:00'),
  ('dr-ferdik-sukma-wahyudin-sp-s', 'dr. Ferdik Sukma Wahyudin, Sp.S', 'Saraf', 'Poliklinik Spesialis Saraf', 5, '10:00', '12:00'),
  ('dr-syahbudi-sp-m', 'dr. Syahbudi Saleh, Sp.M', 'Mata', 'Poliklinik Spesialis Mata', 3, '07:00', '10:00'),
  ('indarto-sigit', 'dr. Indarto Sigit, Sp.P', 'Paru', 'Poliklinik Spesialis Paru', 1, '08:00', '13:00'),
  ('indarto-sigit', 'dr. Indarto Sigit, Sp.P', 'Paru', 'Poliklinik Spesialis Paru', 3, '08:00', '13:00'),
  ('indarto-sigit', 'dr. Indarto Sigit, Sp.P', 'Paru', 'Poliklinik Spesialis Paru', 5, '08:00', '13:00'),
  ('dr-suhesti-sp-a', 'dr. Suhesti, Sp.A', 'Anak', 'Poliklinik Spesialis Anak', 3, '08:00', '11:00'),
  ('dr-i-wayan-sumandyasa-sp-og', 'dr. I Wayan Sumandyasa, Sp.OG', 'Obgyn', 'Poliklinik Spesialis Obgyn', 1, '11:00', '14:00'),
  ('dr-i-wayan-sumandyasa-sp-og', 'dr. I Wayan Sumandyasa, Sp.OG', 'Obgyn', 'Poliklinik Spesialis Obgyn', 3, '08:00', '11:00'),
  ('dr-i-wayan-sumandyasa-sp-og', 'dr. I Wayan Sumandyasa, Sp.OG', 'Obgyn', 'Poliklinik Spesialis Obgyn', 4, '08:00', '11:00'),
  ('dr-muslim-thaher-sp-pd', 'dr. Muslim Thaher, Sp.PD', 'Penyakit Dalam', 'Poliklinik Spesialis Penyakit Dalam', 1, '07:00', '10:00'),
  ('dr-muslim-thaher-sp-pd', 'dr. Muslim Thaher, Sp.PD', 'Penyakit Dalam', 'Poliklinik Spesialis Penyakit Dalam', 2, '07:00', '10:00'),
  ('dr-muslim-thaher-sp-pd', 'dr. Muslim Thaher, Sp.PD', 'Penyakit Dalam', 'Poliklinik Spesialis Penyakit Dalam', 5, '07:00', '10:00'),
  ('dedi-purnomo', 'dr. Dedi Purnomo, Sp.M', 'Mata', 'Poliklinik Spesialis Mata', 1, '09:00', '12:00'),
  ('dedi-purnomo', 'dr. Dedi Purnomo, Sp.M', 'Mata', 'Poliklinik Spesialis Mata', 2, '09:00', '12:00'),
  ('dedi-purnomo', 'dr. Dedi Purnomo, Sp.M', 'Mata', 'Poliklinik Spesialis Mata', 5, '09:00', '12:00'),
  ('dr-asnominanda-sp-tht-kl', 'dr. Asnominanda, Sp.THT-KL', 'THT', 'Poliklinik Spesialis THT-KL', 3, '08:00', '12:00'),
  ('dr-asnominanda-sp-tht-kl', 'dr. Asnominanda, Sp.THT-KL', 'THT', 'Poliklinik Spesialis THT-KL', 6, '08:00', '12:00'),
  ('dr-didik-kestito-sp-u', 'dr. Didik Kestito, Sp.U', 'Urologi', 'Poliklinik Spesialis Urologi', 2, '08:00', '10:00'),
  ('dr-didik-kestito-sp-u', 'dr. Didik Kestito, Sp.U', 'Urologi', 'Poliklinik Spesialis Urologi', 4, '08:00', '10:00'),
  ('dr-ruth-sp-m', 'dr. Ruth, Sp.M', 'Mata', 'Poliklinik Spesialis Mata', 5, '08:00', '10:00'),
  ('pandu-azhar', 'drg. Pandu Azhar', 'Gigi', 'Poliklinik Gigi', 2, '08:00', '12:00'),
  ('pandu-azhar', 'drg. Pandu Azhar', 'Gigi', 'Poliklinik Gigi', 3, '08:00', '12:00'),
  ('pandu-azhar', 'drg. Pandu Azhar', 'Gigi', 'Poliklinik Gigi', 4, '08:00', '12:00'),
  ('pandu-azhar', 'drg. Pandu Azhar', 'Gigi', 'Poliklinik Gigi', 5, '08:00', '12:00')
on conflict (doctor_slug, weekday, block_start) do update set
  doctor_name = excluded.doctor_name,
  poli = excluded.poli,
  room = excluded.room,
  block_end = excluded.block_end,
  active = true;

-- Catatan percobaan pendaftaran untuk rate limit (hash SHA-256 nomor HP,
-- bukan nomor asli). RLS aktif tanpa policy: hanya RPC SECURITY DEFINER
-- yang memakainya (lihat daftar_online di bawah).
create table if not exists public.appointment_attempts (
  id           bigserial primary key,
  phone_hash   text not null,
  attempted_at timestamptz not null default now()
);
create index if not exists appointment_attempts_phone_idx on public.appointment_attempts (phone_hash, attempted_at desc);
create index if not exists appointment_attempts_at_idx on public.appointment_attempts (attempted_at);
alter table public.appointment_attempts enable row level security;

-- Catatan percobaan /riwayat, di-key dengan hash nomor HP. RLS aktif tanpa
-- policy dan grant dicabut, jadi hanya fungsi SECURITY DEFINER yang membaca.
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

-- Batasi percobaan cek tiket dengan hash nomor HP; nomor asli tidak dicatat.
create table if not exists public.ticket_attempts (
  id           bigserial primary key,
  phone_hash   text not null,
  attempted_at timestamptz not null default now()
);
create index if not exists ticket_attempts_phone_idx
  on public.ticket_attempts (phone_hash, attempted_at desc);
create index if not exists ticket_attempts_at_idx
  on public.ticket_attempts (attempted_at);
alter table public.ticket_attempts enable row level security;

create index if not exists appointments_slot_idx on public.appointments (date, doctor_slug, start_time);
create index if not exists skm_responses_unit_idx on public.skm_responses (unit);
create index if not exists ikp_reports_unit_idx on public.ikp_reports (unit);

-- Default user_id dari klaim `sub` JWT: baris yang di-INSERT tanpa kolom
-- user_id tetap terikat pemiliknya untuk RLS. Klien tetap mengirim
-- user_id eksplisit (lihat rowFor di src/lib/modules-store.js).
alter table public.skm_responses alter column user_id set default nullif(current_setting('request.jwt.claims', true)::jsonb ->> 'sub', '');
alter table public.ikp_reports alter column user_id set default nullif(current_setting('request.jwt.claims', true)::jsonb ->> 'sub', '');
alter table public.sigat_attendance alter column user_id set default nullif(current_setting('request.jwt.claims', true)::jsonb ->> 'sub', '');
alter table public.sigat_requests alter column user_id set default nullif(current_setting('request.jwt.claims', true)::jsonb ->> 'sub', '');
alter table public.complaints alter column user_id set default nullif(current_setting('request.jwt.claims', true)::jsonb ->> 'sub', '');
alter table public.newsletter_subscribers alter column user_id set default nullif(current_setting('request.jwt.claims', true)::jsonb ->> 'sub', '');

-- Role efektif akun dari kolom neon_auth.user.role lewat klaim sub JWT.
-- (JWT Neon Auth TIDAK membawa app_metadata; klaim top-level role adalah
-- nama role Postgres "authenticated", bukan role aplikasi.)
create or replace function app_role() returns text
language sql stable as $$ select coalesce((select u.role from neon_auth."user" u where u.id = (nullif(current_setting('request.jwt.claims', true)::jsonb ->> 'sub','')::uuid)), ''); $$;

-- Profil staf (NRP/unit) — Neon Auth tidak menyimpan field kustom, jadi NRP
-- disimpan di tabel ini; dibaca pemiliknya sendiri lewat RLS. Diisi admin.
create table if not exists public.staff_profiles (
  user_id      uuid primary key,
  nrp          text not null default '',
  unit         text not null default '',
  display_name text not null default '',
  updated_at   timestamptz not null default now()
);
alter table public.staff_profiles enable row level security;
drop policy if exists "profil baca" on public.staff_profiles;
drop policy if exists "profil tulis" on public.staff_profiles;
drop policy if exists "profil ubah" on public.staff_profiles;
create policy "profil baca" on public.staff_profiles for select to authenticated
  using (user_id = (nullif(current_setting('request.jwt.claims', true)::jsonb ->> 'sub','')::uuid));
create policy "profil tulis" on public.staff_profiles for insert to authenticated
  with check (user_id = (nullif(current_setting('request.jwt.claims', true)::jsonb ->> 'sub','')::uuid));
create policy "profil ubah" on public.staff_profiles for update to authenticated
  using (user_id = (nullif(current_setting('request.jwt.claims', true)::jsonb ->> 'sub','')::uuid))
  with check (user_id = (nullif(current_setting('request.jwt.claims', true)::jsonb ->> 'sub','')::uuid));
grant select, insert, update on public.staff_profiles to authenticated;

create or replace function is_quality_admin() returns boolean
language sql stable as $$
  select app_role() in ('admin', 'komite_mutu');
$$;

create or replace function is_hr_admin() returns boolean
language sql stable as $$
  select app_role() in ('admin', 'sdm');
$$;

-- slot_terisi(p_date): sisa kuota per slot, tanpa membuka isi tabel.
create or replace function slot_terisi(p_date date)
returns table(doctor_slug text, start_time time, terisi bigint)
language sql stable security definer
set search_path = public
as $$
  select a.doctor_slug, a.start_time, count(*)::bigint
  from appointments a
  where a.date = p_date and a.status <> 'batal'
  group by a.doctor_slug, a.start_time;
$$;

-- daftar_online(...): advisory lock per nomor HP (batas + rate limit) dan
-- per dokter+tanggal (kuota), lalu menerbitkan nomor antrean serta kode tiket
-- dalam satu transaksi.
--   - nomor HP wajib 9–15 digit            → NOMOR_TIDAK_VALID
--   - maks. 2 tiket per nomor per tanggal   → BATAS_NOMOR
--   - maks. 5 percobaan per nomor per 10 menit → RATE_LIMIT
-- Kuota dipegang server (maks. 4); nilai dari klien tidak bisa menaikkan.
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
  v_today      date := (now() at time zone 'Asia/Jakarta')::date;
  v_now_time   time := (now() at time zone 'Asia/Jakarta')::time;
  v_phone_limit constant int := 2;
  v_rate_limit  constant int := 5;
  v_rate_window constant interval := interval '10 minutes';
begin
  if p_date < v_today or p_date > v_today + 21
     or (p_date = v_today and p_start < v_now_time + interval '15 minutes') then
    raise exception 'JADWAL_TIDAK_VALID' using errcode = 'P0001';
  end if;
  if length(btrim(coalesce(p_name, ''))) not between 1 and 100
     or coalesce(p_payment, '') not in ('umum', 'bpjs', 'asuransi')
     or length(coalesce(p_complaint, '')) > 500 then
    raise exception 'DATA_TIDAK_VALID' using errcode = 'P0001';
  end if;
  if not exists (
    select 1 from doctor_schedules s
    where s.active
      and s.doctor_slug = p_doctor_slug
      and s.doctor_name = p_doctor_name
      and s.poli = p_poli
      and s.room = p_room
      and s.weekday = extract(dow from p_date)::smallint
      and p_start >= s.block_start
      and p_end = p_start + interval '30 minutes'
      and p_end <= s.block_end
      and mod(extract(epoch from (p_start - s.block_start))::int, 1800) = 0
  ) then
    raise exception 'JADWAL_TIDAK_VALID' using errcode = 'P0001';
  end if;
  if length(v_phone) < 9 or length(v_phone) > 15 then
    raise exception 'NOMOR_TIDAK_VALID' using errcode = 'P0001';
  end if;

  v_phone_key := encode(sha256(convert_to(v_phone, 'UTF8')), 'hex');

  perform pg_advisory_xact_lock(hashtext('phone:' || v_phone_key));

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

  if v_count >= 4 then
    raise exception 'SLOT_PENUH' using errcode = 'P0001';
  end if;

  select coalesce(max(a.queue_no), 0) + 1 into v_queue from appointments a
   where a.doctor_slug = p_doctor_slug and a.date = p_date;

  loop
    v_code := 'RSAU-' || v_stamp || '-' || upper(encode(gen_random_bytes(6), 'hex'));
    exit when not exists (select 1 from appointments a where a.code = v_code);
  end loop;

  insert into appointments (code, doctor_slug, doctor_name, poli, room, date, start_time, end_time,
                            capacity, queue_no, patient_name, phone, payment, complaint, user_id)
  values (v_code, p_doctor_slug, p_doctor_name, p_poli, p_room, p_date, p_start, p_end,
          4, v_queue, p_name, v_phone, p_payment, p_complaint,
          nullif(current_setting('request.jwt.claims', true)::jsonb ->> 'sub', ''));

  return query
    select a.code, a.queue_no::int, a.doctor_name, a.poli, a.room,
           a.date, a.start_time, a.end_time, a.status
    from appointments a where a.code = v_code;
end;
$$;

-- cek_tiket(p_code, p_phone): tiket hanya untuk pemilik nomor HP.
create or replace function cek_tiket(p_code text, p_phone text)
returns table(
  code text, queue_no int, doctor_name text, poli text, room text,
  date date, start_time time, end_time time, status text, patient_name text
)
language plpgsql volatile security definer
set search_path = public
as $$
declare
  v_phone text := regexp_replace(coalesce(p_phone, ''), '\D', '', 'g');
  v_hash text;
  v_attempts int;
begin
  if length(v_phone) < 9 or length(v_phone) > 15 then
    raise exception 'NOMOR_TIDAK_VALID' using errcode = 'P0001';
  end if;
  v_hash := encode(sha256(convert_to(v_phone, 'UTF8')), 'hex');
  perform pg_advisory_xact_lock(hashtext('ticket:' || v_hash));
  delete from ticket_attempts
    where phone_hash = v_hash and attempted_at < now() - interval '1 day';
  if random() < 0.02 then
    delete from ticket_attempts where attempted_at < now() - interval '1 day';
  end if;
  insert into ticket_attempts (phone_hash) values (v_hash);
  select count(*) into v_attempts from ticket_attempts
   where phone_hash = v_hash and attempted_at > now() - interval '10 minutes';
  if v_attempts > 8 then
    raise exception 'RATE_LIMIT' using errcode = 'P0001';
  end if;

  return query
    select a.code, a.queue_no::int, a.doctor_name, a.poli, a.room,
           a.date, a.start_time, a.end_time, a.status, a.patient_name
    from appointments a
    where a.code = upper(btrim(coalesce(p_code, ''))) and a.phone = v_phone;
end;
$$;

-- riwayat_tiket(p_phone, p_code): riwayat tiket pasien.
--
-- Kode tiket + nomor HP adalah kredensial /reschedule, jadi nomor HP saja
-- tidak boleh membocorkan kode/nama. Tanpa p_code hasilnya disamarkan
-- (kode "RSAU-YYMMDD-••••", nama "P***"); data penuh hanya bila keduanya cocok.
-- Maksimal 8 percobaan per nomor per 10 menit (RATE_LIMIT).
drop function if exists public.riwayat_tiket(text);
drop function if exists public.riwayat_tiket(text, text);
create or replace function riwayat_tiket(p_phone text, p_code text)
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
  perform pg_advisory_xact_lock(hashtext('riwayat:' || v_key));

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
    return query
      select a.code, a.queue_no::int, a.doctor_name, a.poli, a.room,
             a.date, a.start_time, a.end_time, a.status, a.patient_name, false
      from appointments a
      where a.phone = v_phone and a.code = v_code
      order by a.date desc
      limit 1;
  else
    return query
      select left(a.code, least(length(a.code), 12)) ||
             repeat('•', greatest(length(a.code) - 12, 0)) as code,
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

-- ubah_jadwal(...): pindahkan tiket ke tanggal/jam baru. Dokter tidak berubah
-- (dokter diambil dari baris tiket). Hanya tiket berstatus 'menunggu' yang
-- boleh dipindah; kuota slot baru dicek atomik di dalam kunci per dokter+tanggal.
create or replace function ubah_jadwal(
  p_code text, p_phone text, p_date date, p_start time, p_end time
)
returns table(
  code text, queue_no int, doctor_name text, poli text, room text,
  date date, start_time time, end_time time, status text
)
language plpgsql security definer
set search_path = public
as $$
declare
  v_row appointments%ROWTYPE;
  v_count int;
  v_queue int;
  v_today date := (now() at time zone 'Asia/Jakarta')::date;
  v_now_time time := (now() at time zone 'Asia/Jakarta')::time;
begin
  select * into v_row from appointments a where a.code = p_code and a.phone = p_phone;
  if not found then
    raise exception 'TIDAK_DITEMUKAN' using errcode = 'P0001';
  end if;

  if v_row.status <> 'menunggu' then
    raise exception 'TIKET_TIDAK_DAPAT_UBAH' using errcode = 'P0001';
  end if;

  if p_date < v_today or p_date > v_today + 21
     or (p_date = v_today and p_start < v_now_time + interval '15 minutes')
     or not exists (
       select 1 from doctor_schedules s
       where s.active
         and s.doctor_slug = v_row.doctor_slug
         and s.weekday = extract(dow from p_date)::smallint
         and p_start >= s.block_start
         and p_end = p_start + interval '30 minutes'
         and p_end <= s.block_end
         and mod(extract(epoch from (p_start - s.block_start))::int, 1800) = 0
     ) then
    raise exception 'JADWAL_TIDAK_VALID' using errcode = 'P0001';
  end if;

  -- Kunci identik dengan daftar_online agar booking dan reschedule saling
  -- menunggu sebelum memeriksa kapasitas slot dokter/tanggal.
  perform pg_advisory_xact_lock(hashtext('slot:' || v_row.doctor_slug || '|' || p_date::text));

  select count(*) into v_count from appointments a
   where a.doctor_slug = v_row.doctor_slug and a.date = p_date
     and a.start_time = p_start and a.status <> 'batal' and a.code <> p_code;

  if v_count >= 4 then
    raise exception 'SLOT_PENUH' using errcode = 'P0001';
  end if;

  select coalesce(max(a.queue_no), 0) + 1 into v_queue from appointments a
   where a.doctor_slug = v_row.doctor_slug and a.date = p_date;

  update appointments a set
    date = p_date, start_time = p_start, end_time = p_end, queue_no = v_queue
   where a.code = p_code;

  return query
    select a.code, a.queue_no::int, a.doctor_name, a.poli, a.room,
           a.date, a.start_time, a.end_time, a.status
    from appointments a where a.code = p_code;
end;
$$;

-- Verifikasi SIGAT lewat fungsi server (tanpa SELECT langsung oleh SDM).
create or replace function sigat_pengajuan_verifikasi()
returns table(pk text, t jsonb)
language sql stable security definer
set search_path = public
as $$
  select r.id, r.data from sigat_requests r where is_hr_admin();
$$;

create or replace function sigat_verifikasi(p_id text, p_status text, p_note text)
returns boolean
language plpgsql security definer
set search_path = public
as $$
declare v_row record;
begin
  if not is_hr_admin() then return false; end if;
  if p_status not in ('disetujui', 'ditolak', 'menunggu') then return false; end if;
  select * into v_row from sigat_requests where id = p_id;
  if not found then return false; end if;
  -- Tabel sigat_requests tidak punya kolom updated_at; status denormalisasi
  -- disimpan di kolom `status`, sedangkan catatan & tanggal keputusan ikut
  -- disimpan di JSONB `data` agar terbaca aplikasi (note/reviewed).
  update sigat_requests
     set status = p_status,
         data = data || jsonb_build_object(
           'status', p_status,
           'note', coalesce(p_note, ''),
           -- now() mengikuti zona waktu sesi database (UTC di Neon), sehingga
           -- keputusan 00:00–06:59 WIB tercatat tanggal kemarin. Pakai WIB.
           'reviewed', to_char(now() at time zone 'Asia/Jakarta', 'YYYY-MM-DD')
         )
   where id = p_id;
  return true;
end;
$$;

-- RLS untuk Neon Data API: baca/tulis milik sendiri; Tim KP semua.
alter table public.skm_responses enable row level security;
alter table public.ikp_reports enable row level security;
alter table public.sigat_attendance enable row level security;
alter table public.sigat_requests enable row level security;
alter table public.appointments enable row level security;
alter table public.complaints enable row level security;
alter table public.newsletter_subscribers enable row level security;
alter table public.doctor_schedules enable row level security;
alter table public.ticket_attempts enable row level security;

drop policy if exists "skm semua" on public.skm_responses;
drop policy if exists "skm baca" on public.skm_responses;
drop policy if exists "skm tambah" on public.skm_responses;
create policy "skm baca" on public.skm_responses for select to authenticated
  using (user_id = nullif(current_setting('request.jwt.claims', true)::jsonb ->> 'sub', '') or is_quality_admin());
create policy "skm tambah" on public.skm_responses for insert to authenticated
  with check (user_id = nullif(current_setting('request.jwt.claims', true)::jsonb ->> 'sub', '') or is_quality_admin());

drop policy if exists "ikp milik" on public.ikp_reports;
create policy "ikp milik" on public.ikp_reports for all
  to authenticated using (user_id = nullif(current_setting('request.jwt.claims', true)::jsonb ->> 'sub', '') or is_quality_admin())
  with check (user_id = nullif(current_setting('request.jwt.claims', true)::jsonb ->> 'sub', '') or is_quality_admin());

drop policy if exists "sigat presensi" on public.sigat_attendance;
create policy "sigat presensi" on public.sigat_attendance for all
  to authenticated using (user_id = nullif(current_setting('request.jwt.claims', true)::jsonb ->> 'sub', '') or is_quality_admin())
  with check (user_id = nullif(current_setting('request.jwt.claims', true)::jsonb ->> 'sub', '') or is_quality_admin());

drop policy if exists "sigat pengajuan" on public.sigat_requests;
create policy "sigat pengajuan" on public.sigat_requests for all
  to authenticated using (user_id = nullif(current_setting('request.jwt.claims', true)::jsonb ->> 'sub', '') or is_quality_admin())
  with check (user_id = nullif(current_setting('request.jwt.claims', true)::jsonb ->> 'sub', '') or is_quality_admin());

-- PRIVASI (P0): appointments memuat PII pasien (nama, nomor HP). JANGAN ada
-- policy SELECT/INSERT langsung — policy lama "janji baca"/"janji tulis"
-- memakai USING (true) sehingga siapa pun yang terautentikasi (atau anon,
-- bila diberi grant) bisa membaca/menulis semua data pasien lewat Data API,
-- membypass perlindungan cek_tiket(kode, HP). Aplikasi hanya mengakses
-- tabel ini lewat RPC SECURITY DEFINER (slot_terisi, daftar_online,
-- cek_tiket). Tanpa policy permisif, RLS menolak semua akses langsung
-- (default-deny); DROP di bawah membersihkan policy lama saat skema ini
-- dijalankan ulang di database yang sudah terlanjur memilikinya.
drop policy if exists "pengaduan tulis" on public.complaints;
revoke insert on public.complaints from anonymous, authenticated;

drop policy if exists "pengaduan baca" on public.complaints;
create policy "pengaduan baca" on public.complaints for select
  to authenticated using (is_quality_admin());

drop policy if exists "newsletter tulis" on public.newsletter_subscribers;
revoke insert on public.newsletter_subscribers from anonymous, authenticated;

drop policy if exists "newsletter baca" on public.newsletter_subscribers;
create policy "newsletter baca" on public.newsletter_subscribers for select
  to authenticated using (is_quality_admin());

drop policy if exists "janji baca" on public.appointments;
drop policy if exists "janji tulis" on public.appointments;

-- Hak akses Data API. Role anon Neon bernama `anonymous` (bukan `anon`).
-- Pendaftaran publik (/daftar, /tiket) berjalan sebagai anonymous lewat
-- RPC security definer; butuh EXECUTE, bukan akses langsung ke tabel.
-- appointments SENGAJA dikecualikan dari grant tabel (lihat catatan privasi
-- di atas); REVOKE membersihkan grant lama pada database yang sudah ada.
revoke select, insert, update, delete on public.appointments from authenticated, anonymous;
revoke all on public.appointment_attempts, public.ticket_attempts, public.doctor_schedules from authenticated, anonymous;
revoke all on sequence public.appointment_attempts_id_seq from authenticated, anonymous;
revoke all on sequence public.ticket_attempts_id_seq from authenticated, anonymous;
revoke all on public.riwayat_attempts from authenticated, anonymous;
revoke all on sequence public.riwayat_attempts_id_seq from authenticated, anonymous;
grant usage on schema public to authenticated, anonymous;
revoke update, delete on public.skm_responses from authenticated;
grant select, insert on public.skm_responses to authenticated;
grant select, insert, update, delete on public.ikp_reports, public.sigat_attendance, public.sigat_requests to authenticated;
-- Formulir publik menulis lewat RPC di bawah; tabel hanya boleh dibaca
-- Tim KP lewat Data API (policy "baca" di atas).
grant select on public.complaints, public.newsletter_subscribers to authenticated;

-- Tulis formulir publik sebagai anon/authenticated tanpa membuka tabel:
-- fungsi SECURITY DEFINER mengembalikan id yang baru ditulis.
create or replace function kirim_pengaduan(p_id text, p_data jsonb, p_category text)
returns text
language plpgsql security definer
set search_path = public
as $$
begin
  insert into complaints (id, data, category, user_id)
  values (p_id, p_data, p_category,
          nullif(current_setting('request.jwt.claims', true)::jsonb ->> 'sub', ''));
  return p_id;
end;
$$;

create or replace function kirim_newsletter(p_id text, p_email text, p_subscription text)
returns text
language plpgsql security definer
set search_path = public
as $$
begin
  insert into newsletter_subscribers (id, data, email, subscription, user_id)
  values (p_id,
          jsonb_build_object('email', p_email, 'subscription', p_subscription,
                             'date', to_char(now(), 'YYYY-MM-DD')),
          p_email, p_subscription,
          nullif(current_setting('request.jwt.claims', true)::jsonb ->> 'sub', ''));
  return p_id;
end;
$$;

grant execute on function kirim_pengaduan(text, jsonb, text) to anonymous, authenticated;
grant execute on function kirim_newsletter(text, text, text) to anonymous, authenticated;
grant execute on function slot_terisi(date) to anonymous, authenticated;
grant execute on function daftar_online(text, text, text, text, date, time, time, int, text, text, text, text) to anonymous, authenticated;
grant execute on function cek_tiket(text, text) to anonymous, authenticated;
grant execute on function riwayat_tiket(text, text) to anonymous, authenticated;
grant execute on function ubah_jadwal(text, text, date, time, time) to anonymous, authenticated;
grant execute on function sigat_pengajuan_verifikasi() to authenticated;
grant execute on function sigat_verifikasi(text, text, text) to authenticated;

-- Rekap SKM publik hanya berisi agregat bulanan (tanpa nama, komentar, atau
-- unit). Bulan dengan kurang dari lima jawaban tidak ditampilkan.
create or replace function skm_rekap_publik()
returns table(
  month text, respondents bigint, ikm numeric,
  u1 numeric, u2 numeric, u3 numeric, u4 numeric, u5 numeric,
  u6 numeric, u7 numeric, u8 numeric, u9 numeric
)
language sql stable security definer
set search_path = public
as $$
  select substring(data ->> 'date' from 1 for 7),
         count(*)::bigint,
         round(avg(nullif(data ->> 'ikm', '')::numeric), 2),
         round(avg(nullif(data -> 'answers' ->> 'u1', '')::numeric), 2),
         round(avg(nullif(data -> 'answers' ->> 'u2', '')::numeric), 2),
         round(avg(nullif(data -> 'answers' ->> 'u3', '')::numeric), 2),
         round(avg(nullif(data -> 'answers' ->> 'u4', '')::numeric), 2),
         round(avg(nullif(data -> 'answers' ->> 'u5', '')::numeric), 2),
         round(avg(nullif(data -> 'answers' ->> 'u6', '')::numeric), 2),
         round(avg(nullif(data -> 'answers' ->> 'u7', '')::numeric), 2),
         round(avg(nullif(data -> 'answers' ->> 'u8', '')::numeric), 2),
         round(avg(nullif(data -> 'answers' ->> 'u9', '')::numeric), 2)
  from skm_responses
  where (data ->> 'date') ~ '^\d{4}-\d{2}-\d{2}$'
  group by substring(data ->> 'date' from 1 for 7)
  having count(*) >= 5
  order by 1;
$$;
grant execute on function skm_rekap_publik() to anonymous, authenticated;
