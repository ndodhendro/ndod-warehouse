-- Kanal e-commerce awal. Persentase bisa diubah lagi dari halaman Transaksi.
-- Daftar di aplikasi diurutkan menurut nama.

insert into ecommerce (nama, persen, urutan) values
  ('Shopee', 23, 1),
  ('Tiktok Shop', 25, 2),
  ('WhatsApp', 0, 3)
on conflict ((lower(nama))) do update
set
  nama = excluded.nama,
  persen = excluded.persen,
  urutan = excluded.urutan;
