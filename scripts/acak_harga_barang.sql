-- Isi harga satuan di tabel barang secara acak, dibulatkan ke kelipatan Rp1.000.
-- barang.harga: integer rupiah, batas cek 0 s.d. 1.000.000.000.
-- Trigger barang_siapkan mengisi updated_at sendiri saat update.
--
-- Ubah harga_min dan harga_max. Keduanya harus kelipatan 1.000.
-- Rentang di bawah ini: Rp10.000 s.d. Rp250.000.
--
-- Cara pakai di SQL editor:
-- 1. Jalankan bagian PRATINJAU. Cek kolom harga_baru.
-- 2. Jika rentangnya sudah pas, jalankan bagian TERAPKAN di sesi yang sama
--    (tabel sementara harga_acak hilang kalau sesi terputus).
-- 3. Kalau hasil update tidak diinginkan, ganti commit menjadi rollback
--    sebelum transaksi ditutup.

-- ---------------------------------------------------------------------------
-- PRATINJAU
-- ---------------------------------------------------------------------------

drop table if exists harga_acak;

create temp table harga_acak as
select
  id,
  least(
    1000000000,
    greatest(
      0,
      (round((10000 + random() * (250000 - 10000)) / 1000.0) * 1000)::integer
    )
  ) as harga
from barang;

select
  b.kode,
  b.jenis,
  b.model,
  b.warna,
  b.harga as harga_lama,
  h.harga as harga_baru
from barang b
join harga_acak h on h.id = b.id
order by b.kode;

-- ---------------------------------------------------------------------------
-- TERAPKAN
-- Hanya barang yang ikut pratinjau. Hapus tanda komentar pada where
-- bila yang ingin diisi hanya harga yang masih 0.
-- ---------------------------------------------------------------------------

begin;

update barang b
set harga = h.harga
from harga_acak h
where b.id = h.id
  -- and b.harga = 0
;

select kode, jenis, model, warna, harga
from barang
order by kode;

commit;
