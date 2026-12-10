-- Koreksi tidak mengubah transaksi yang sudah disubmit.
-- Nominal adalah selisih: negatif mengurangi, positif menambah.
-- Pendapatan menempel pada pesanan. Beban menempel pada pengeluaran.

create table koreksi_transaksi (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  jenis text not null,
  transaksi_pesanan_id uuid references transaksi_pesanan (id),
  transaksi_pengeluaran_id uuid references transaksi_pengeluaran (id),
  nominal bigint not null,
  constraint koreksi_transaksi_jenis check (jenis in ('pendapatan', 'beban')),
  constraint koreksi_transaksi_nominal check (
    nominal <> 0 and nominal between -1000000000000000 and 1000000000000000
  ),
  constraint koreksi_transaksi_sumber check (
    (jenis = 'pendapatan' and transaksi_pesanan_id is not null and transaksi_pengeluaran_id is null)
    or (jenis = 'beban' and transaksi_pengeluaran_id is not null and transaksi_pesanan_id is null)
  )
);

comment on table koreksi_transaksi is
  'Selisih koreksi atas satu pesanan atau satu pengeluaran. Transaksi asal tidak diubah.';

comment on column koreksi_transaksi.nominal is
  'Selisih dalam rupiah. Negatif mengurangi pendapatan atau beban, positif menambah.';

create index koreksi_transaksi_pesanan_idx on koreksi_transaksi (transaksi_pesanan_id, created_at);
create index koreksi_transaksi_pengeluaran_idx on koreksi_transaksi (transaksi_pengeluaran_id, created_at);

alter table koreksi_transaksi enable row level security;

revoke all on table koreksi_transaksi from public, anon, authenticated;

create policy koreksi_transaksi_baca on koreksi_transaksi
  for select to authenticated
  using ((select boleh_masuk()));

grant select on table koreksi_transaksi to authenticated;

create or replace function catat_koreksi_pendapatan(p_transaksi uuid, p_benar bigint)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid;
  v_asal bigint;
  v_lama bigint;
  v_delta bigint;
begin
  perform wajib_masuk();
  if p_benar is null or p_benar < 0 or p_benar > 1000000000000000 then
    raise exception 'Nominal tidak wajar';
  end if;

  perform 1 from transaksi_pesanan where id = p_transaksi for update;
  if not found then
    raise exception 'Pesanan tidak ditemukan';
  end if;

  select coalesce(sum(bersih), 0)::bigint into v_asal
  from baris_pesanan
  where transaksi_id = p_transaksi;

  select coalesce(sum(nominal), 0)::bigint into v_lama
  from koreksi_transaksi
  where transaksi_pesanan_id = p_transaksi;

  v_delta := p_benar - (v_asal + v_lama);
  if v_delta = 0 then
    raise exception 'Tidak ada selisih';
  end if;

  insert into koreksi_transaksi (jenis, transaksi_pesanan_id, nominal)
  values ('pendapatan', p_transaksi, v_delta)
  returning id into v_id;

  return v_id;
end;
$$;

create or replace function catat_koreksi_beban(p_transaksi uuid, p_benar bigint)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid;
  v_asal bigint;
  v_lama bigint;
  v_delta bigint;
begin
  perform wajib_masuk();
  if p_benar is null or p_benar < 0 or p_benar > 1000000000000000 then
    raise exception 'Nominal tidak wajar';
  end if;

  perform 1 from transaksi_pengeluaran where id = p_transaksi for update;
  if not found then
    raise exception 'Pengeluaran tidak ditemukan';
  end if;

  select coalesce(sum(nominal), 0)::bigint into v_asal
  from pengeluaran
  where transaksi_id = p_transaksi;

  select coalesce(sum(nominal), 0)::bigint into v_lama
  from koreksi_transaksi
  where transaksi_pengeluaran_id = p_transaksi;

  v_delta := p_benar - (v_asal + v_lama);
  if v_delta = 0 then
    raise exception 'Tidak ada selisih';
  end if;

  insert into koreksi_transaksi (jenis, transaksi_pengeluaran_id, nominal)
  values ('beban', p_transaksi, v_delta)
  returning id into v_id;

  return v_id;
end;
$$;

revoke all on function catat_koreksi_pendapatan(uuid, bigint) from public, anon;
revoke all on function catat_koreksi_beban(uuid, bigint) from public, anon;
grant execute on function catat_koreksi_pendapatan(uuid, bigint) to authenticated;
grant execute on function catat_koreksi_beban(uuid, bigint) to authenticated;

notify pgrst, 'reload schema';
