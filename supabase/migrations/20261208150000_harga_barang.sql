-- Harga satuan per barang, dalam rupiah. 0 berarti belum diisi.

alter table barang
  add column harga integer not null default 0,
  add constraint barang_harga_batas check (harga >= 0 and harga <= 1000000000);

comment on column barang.harga is
  'Harga satuan dalam rupiah.';

create or replace view v_barang_ringkas
with (security_invoker = true) as
select
  b.id,
  b.kode,
  b.jenis,
  b.model,
  b.warna,
  b.catatan,
  b.foto_path,
  b.created_at,
  b.updated_at,
  count(i.id)::integer as jumlah_dus,
  coalesce(sum(i.jumlah), 0)::integer as total_pcs,
  b.harga
from barang b
left join isi_dus i on i.barang_id = b.id
group by b.id;

grant select on table v_barang_ringkas to authenticated;

notify pgrst, 'reload schema';
