-- Satu cut off mengalokasikan 100% sisa dana.
-- Sisa = net income saat ini dikurangi seluruh cut off sebelumnya.
-- Bagian dihitung 50%, 37,5%, dan 12,5%. Sisa rupiah masuk ke Rosmawati.

create table alokasi_laba (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  nominal bigint not null,
  bagian jsonb not null,
  constraint alokasi_laba_nominal check (
    nominal <> 0 and nominal between -1000000000000000 and 1000000000000000
  ),
  constraint alokasi_laba_bagian check (jsonb_typeof(bagian) = 'array')
);

comment on table alokasi_laba is
  'Cut off pembagian net income. Nominal adalah 100% sisa dana pada saat dicatat.';

create index alokasi_laba_waktu_idx on alokasi_laba (created_at desc);

alter table alokasi_laba enable row level security;

revoke all on table alokasi_laba from public, anon, authenticated;

create policy alokasi_laba_baca on alokasi_laba
  for select to authenticated
  using ((select boleh_masuk()));

grant select on table alokasi_laba to authenticated;

create or replace function catat_alokasi_laba()
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid;
  v_net bigint;
  v_sudah bigint;
  v_sisa bigint;
  v_ros bigint;
  v_hen bigint;
  v_ng bigint;
begin
  perform wajib_masuk();
  perform pg_advisory_xact_lock(874221);

  v_net :=
    coalesce((select sum(bersih) from baris_pesanan), 0)
    + coalesce((select sum(nominal) from koreksi_transaksi where jenis = 'pendapatan'), 0)
    - coalesce((select sum(nominal) from pengeluaran), 0)
    - coalesce((select sum(nominal) from koreksi_transaksi where jenis = 'beban'), 0);
  v_sudah := coalesce((select sum(nominal) from alokasi_laba), 0);
  v_sisa := v_net - v_sudah;
  if v_sisa = 0 then
    raise exception 'Tidak ada dana untuk dialokasikan';
  end if;

  v_ros := v_sisa * 5000 / 10000;
  v_hen := v_sisa * 3750 / 10000;
  v_ng := v_sisa * 1250 / 10000;
  v_ros := v_ros + (v_sisa - v_ros - v_hen - v_ng);

  insert into alokasi_laba (nominal, bagian)
  values (
    v_sisa,
    jsonb_build_array(
      jsonb_build_object('nama', 'Rosmawati', 'persen', 50, 'jumlah', v_ros),
      jsonb_build_object('nama', 'Hendro', 'persen', 37.5, 'jumlah', v_hen),
      jsonb_build_object('nama', 'Ng So Ngo', 'persen', 12.5, 'jumlah', v_ng)
    )
  )
  returning id into v_id;

  return v_id;
end;
$$;

revoke all on function catat_alokasi_laba() from public, anon;
grant execute on function catat_alokasi_laba() to authenticated;

notify pgrst, 'reload schema';
