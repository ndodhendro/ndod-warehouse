-- Satu kali Submit di halaman Pesanan menjadi satu transaksi penjualan.
-- Pengurangan stok tetap tercatat di riwayat stok.
-- Pesanan lama dikelompokkan menurut waktu pencatatan stoknya.
-- Harga lama memakai harga barang saat skrip ini dijalankan, karena harga jual
-- waktu itu tidak disimpan.

create table transaksi_pesanan (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now()
);

comment on table transaksi_pesanan is
  'Satu submit pesanan. Rincian jualnya ada di baris_pesanan.';

create table baris_pesanan (
  id uuid primary key default gen_random_uuid(),
  transaksi_id uuid not null references transaksi_pesanan (id) on delete cascade,
  urutan integer not null,
  nama text not null,
  kanal text not null default '',
  jumlah integer not null,
  nilai bigint not null,
  biaya bigint not null,
  bersih bigint not null,
  constraint baris_pesanan_urutan_batas check (urutan >= 0),
  constraint baris_pesanan_nama_isi check (char_length(nama) between 1 and 160),
  constraint baris_pesanan_kanal_batas check (char_length(kanal) <= 80),
  constraint baris_pesanan_jumlah_batas check (jumlah >= 1 and jumlah <= 1000000),
  constraint baris_pesanan_nilai_batas check (nilai >= 0 and nilai <= 1000000000000000),
  constraint baris_pesanan_biaya_batas check (biaya >= 0 and biaya <= nilai),
  constraint baris_pesanan_bersih_batas check (bersih = nilai - biaya)
);

create index baris_pesanan_transaksi_idx on baris_pesanan (transaksi_id, urutan);
create index transaksi_pesanan_waktu_idx on transaksi_pesanan (created_at desc);

with sumber as (
  select
    r.created_at,
    r.id as riwayat_id,
    left(coalesce(nullif(trim(r.barang_label), ''), 'Barang'), 160) as nama,
    r.jumlah,
    least(1000000000000000, coalesce(b.harga, 0)::bigint * r.jumlah::bigint) as nilai
  from riwayat r
  left join barang b on b.id = r.barang_id
  where r.jenis = 'keluar' and r.keterangan = 'Pesanan'
),
bernomor as (
  select
    created_at,
    nama,
    jumlah,
    nilai,
    row_number() over (partition by created_at order by riwayat_id) as urutan
  from sumber
),
kelompok as (
  insert into transaksi_pesanan (created_at)
  select distinct created_at from bernomor
  returning id, created_at
)
insert into baris_pesanan (transaksi_id, urutan, nama, kanal, jumlah, nilai, biaya, bersih)
select kelompok.id, bernomor.urutan, bernomor.nama, '', bernomor.jumlah, bernomor.nilai, 0, bernomor.nilai
from bernomor
join kelompok on kelompok.created_at = bernomor.created_at;

alter table transaksi_pesanan enable row level security;
alter table baris_pesanan enable row level security;

revoke all on table transaksi_pesanan from public, anon, authenticated;
revoke all on table baris_pesanan from public, anon, authenticated;

create policy transaksi_pesanan_baca on transaksi_pesanan
  for select to authenticated
  using ((select boleh_masuk()));

create policy baris_pesanan_baca on baris_pesanan
  for select to authenticated
  using ((select boleh_masuk()));

grant select on table transaksi_pesanan to authenticated;
grant select on table baris_pesanan to authenticated;

create or replace function catat_pesanan(p_stok jsonb, p_baris jsonb)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid;
  v_baris jsonb;
  v_nama text;
  v_kanal text;
  v_jumlah integer;
  v_harga bigint;
  v_biaya bigint;
  v_nilai bigint;
  v_urut integer := 0;
begin
  perform wajib_masuk();
  if p_baris is null or jsonb_typeof(p_baris) <> 'array' or jsonb_array_length(p_baris) = 0 then
    raise exception 'Tidak ada pesanan';
  end if;
  if jsonb_array_length(p_baris) > 200 then
    raise exception 'Terlalu banyak baris pesanan';
  end if;

  perform keluarkan_banyak(p_stok, 'Pesanan');

  insert into transaksi_pesanan default values returning id into v_id;

  for v_baris in select value from jsonb_array_elements(p_baris)
  loop
    v_nama := regexp_replace(trim(coalesce(v_baris->>'nama', '')), '\s+', ' ', 'g');
    v_kanal := regexp_replace(trim(coalesce(v_baris->>'kanal', '')), '\s+', ' ', 'g');
    if (v_baris->>'jumlah') !~ '^[0-9]{1,7}$'
      or (v_baris->>'harga') !~ '^[0-9]{1,10}$'
      or (v_baris->>'biaya') !~ '^[0-9]{1,16}$' then
      raise exception 'Baris pesanan tidak wajar';
    end if;
    v_jumlah := (v_baris->>'jumlah')::integer;
    v_harga := (v_baris->>'harga')::bigint;
    v_biaya := (v_baris->>'biaya')::bigint;
    v_nilai := v_harga * v_jumlah;
    if char_length(v_nama) < 1 or char_length(v_nama) > 160
      or char_length(v_kanal) > 80
      or v_jumlah < 1 or v_jumlah > 1000000
      or v_harga < 0 or v_harga > 1000000000
      or v_nilai > 1000000000000000
      or v_biaya < 0 or v_biaya > v_nilai then
      raise exception 'Baris pesanan tidak wajar';
    end if;
    v_urut := v_urut + 1;
    insert into baris_pesanan (transaksi_id, urutan, nama, kanal, jumlah, nilai, biaya, bersih)
    values (v_id, v_urut, v_nama, v_kanal, v_jumlah, v_nilai, v_biaya, v_nilai - v_biaya);
  end loop;

  return v_id;
end;
$$;

revoke all on function catat_pesanan(jsonb, jsonb) from public, anon;
grant execute on function catat_pesanan(jsonb, jsonb) to authenticated;

notify pgrst, 'reload schema';
