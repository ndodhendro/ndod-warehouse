-- Kanal e-commerce dan biaya berupa persentase dari harga × jumlah.
-- Nama kanal ditambah lewat database. Persentase diubah dari halaman Pesanan.
--
-- contoh:
--   insert into ecommerce (nama, persen, urutan) values
--     ('Shopee', 5, 1),
--     ('Tokopedia', 2.5, 2);

create table ecommerce (
  id uuid primary key default gen_random_uuid(),
  nama text not null,
  persen numeric(5, 2) not null default 0,
  urutan integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint ecommerce_nama_isi check (char_length(nama) between 1 and 80),
  constraint ecommerce_persen_batas check (persen >= 0 and persen <= 100),
  constraint ecommerce_urutan_batas check (urutan >= 0 and urutan <= 10000)
);

create unique index ecommerce_nama_unique on ecommerce (lower(nama));

comment on table ecommerce is
  'Kanal penjualan daring. Nama ditambah lewat database. Kolom persen adalah biaya dari harga × jumlah.';

comment on column ecommerce.persen is
  'Persentase biaya. 5.5 berarti 5,5% dari harga × jumlah.';

create or replace function siapkan_ecommerce()
returns trigger
language plpgsql
as $$
begin
  new.nama := regexp_replace(trim(new.nama), '\s+', ' ', 'g');
  if tg_op = 'UPDATE' then
    new.updated_at := now();
  end if;
  return new;
end;
$$;

create trigger ecommerce_siapkan
before insert or update on ecommerce
for each row execute function siapkan_ecommerce();

alter table ecommerce enable row level security;

revoke all on table ecommerce from public, anon, authenticated;

create policy ecommerce_baca on ecommerce
  for select to authenticated
  using ((select boleh_masuk()));

create policy ecommerce_ubah on ecommerce
  for update to authenticated
  using ((select boleh_masuk()))
  with check ((select boleh_masuk()));

grant select, update on table ecommerce to authenticated;

notify pgrst, 'reload schema';
