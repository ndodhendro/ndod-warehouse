-- Belanja peralatan operasional yang tidak menempel pada satu pesanan.
-- Contoh: plastik, bubble wrap, plester, kertas print.

create table pengeluaran (
  id uuid primary key default gen_random_uuid(),
  nama text not null,
  nominal integer not null,
  created_at timestamptz not null default now(),
  constraint pengeluaran_nama_isi check (char_length(nama) between 1 and 80),
  constraint pengeluaran_nominal_batas check (nominal >= 0 and nominal <= 1000000000)
);

comment on table pengeluaran is
  'Uang keluar untuk peralatan operasional, terpisah dari pesanan pelanggan.';

comment on column pengeluaran.nominal is
  'Nominal dalam rupiah, tanpa desimal.';

create or replace function siapkan_pengeluaran()
returns trigger
language plpgsql
as $$
begin
  new.nama := regexp_replace(trim(new.nama), '\s+', ' ', 'g');
  return new;
end;
$$;

create trigger pengeluaran_siapkan
before insert or update on pengeluaran
for each row execute function siapkan_pengeluaran();

alter table pengeluaran enable row level security;

revoke all on table pengeluaran from public, anon, authenticated;

create policy pengeluaran_baca on pengeluaran
  for select to authenticated
  using ((select boleh_masuk()));

create policy pengeluaran_tambah on pengeluaran
  for insert to authenticated
  with check ((select boleh_masuk()));

create policy pengeluaran_hapus on pengeluaran
  for delete to authenticated
  using ((select boleh_masuk()));

grant select, insert, delete on table pengeluaran to authenticated;

notify pgrst, 'reload schema';
