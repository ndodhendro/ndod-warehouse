-- Satu kali Submit di halaman Pengeluaran menjadi satu transaksi,
-- berisi beberapa baris. Catatan lama, yang dulu langsung tersimpan per baris,
-- masing-masing menjadi satu transaksi supaya tetap muncul di riwayat.

create table transaksi_pengeluaran (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now()
);

comment on table transaksi_pengeluaran is
  'Satu submit pengeluaran operasional. Barisnya ada di tabel pengeluaran.';

insert into transaksi_pengeluaran (id, created_at)
select id, created_at from pengeluaran;

alter table pengeluaran
  add column transaksi_id uuid,
  add column urutan integer not null default 0,
  add constraint pengeluaran_urutan_batas check (urutan >= 0);

update pengeluaran set transaksi_id = id where transaksi_id is null;

alter table pengeluaran
  alter column transaksi_id set not null;

alter table pengeluaran
  add constraint pengeluaran_transaksi_id_fkey
  foreign key (transaksi_id) references transaksi_pengeluaran (id) on delete cascade;

create index pengeluaran_transaksi_idx on pengeluaran (transaksi_id, urutan);
create index transaksi_pengeluaran_waktu_idx on transaksi_pengeluaran (created_at desc);

alter table transaksi_pengeluaran enable row level security;

revoke all on table transaksi_pengeluaran from public, anon, authenticated;

create policy transaksi_pengeluaran_baca on transaksi_pengeluaran
  for select to authenticated
  using ((select boleh_masuk()));

grant select on table transaksi_pengeluaran to authenticated;

drop policy pengeluaran_tambah on pengeluaran;
drop policy pengeluaran_hapus on pengeluaran;

revoke insert, delete on table pengeluaran from authenticated;

create or replace function catat_pengeluaran(p_item jsonb)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid;
  v_baris jsonb;
  v_nama text;
  v_nominal bigint;
  v_urut integer := 0;
begin
  perform wajib_masuk();
  if p_item is null or jsonb_typeof(p_item) <> 'array' or jsonb_array_length(p_item) = 0 then
    raise exception 'Tidak ada pengeluaran';
  end if;
  if jsonb_array_length(p_item) > 100 then
    raise exception 'Terlalu banyak baris pengeluaran';
  end if;

  insert into transaksi_pengeluaran default values returning id into v_id;

  for v_baris in select value from jsonb_array_elements(p_item)
  loop
    v_nama := regexp_replace(trim(coalesce(v_baris->>'nama', '')), '\s+', ' ', 'g');
    if (v_baris->>'nominal') !~ '^[0-9]{1,10}$' then
      raise exception 'Nominal tidak wajar';
    end if;
    v_nominal := (v_baris->>'nominal')::bigint;
    if char_length(v_nama) < 1 or char_length(v_nama) > 80 or v_nominal < 1 or v_nominal > 1000000000 then
      raise exception 'Nama atau nominal pengeluaran tidak wajar';
    end if;
    v_urut := v_urut + 1;
    insert into pengeluaran (nama, nominal, transaksi_id, urutan)
    values (v_nama, v_nominal::integer, v_id, v_urut);
  end loop;

  return v_id;
end;
$$;

revoke all on function catat_pengeluaran(jsonb) from public, anon;
grant execute on function catat_pengeluaran(jsonb) to authenticated;

notify pgrst, 'reload schema';
