-- Petak parkir disimpan sebagai kolom kosong. Lubang (null) ikut tercatat
-- supaya menghapus satu parkir tidak kembali menjadi parkir setelah disimpan.

alter table susunan_kolom
  add column lubang boolean not null default false;

create or replace function simpan_susunan(p_lokasi text, p_kolom jsonb)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_lokasi text := nullif(regexp_replace(trim(coalesce(p_lokasi, '')), '\s+', ' ', 'g'), '');
  v_data jsonb := p_kolom;
  v_baris jsonb;
  v_kolom jsonb;
  v_dus jsonb;
  v_baris_no integer := 0;
  v_kolom_no integer;
  v_tingkat integer;
  v_kolom_id uuid;
  v_dus_id uuid;
begin
  perform wajib_masuk();
  if v_lokasi is null then
    raise exception 'Lokasi belum diisi';
  end if;
  if char_length(v_lokasi) > 120 then
    raise exception 'Lokasi terlalu panjang';
  end if;
  if p_kolom is null or jsonb_typeof(p_kolom) <> 'array' then
    raise exception 'Susunan tidak dikenali';
  end if;

  if jsonb_array_length(p_kolom) > 0
     and jsonb_typeof(p_kolom->0) = 'array'
     and jsonb_array_length(p_kolom->0) > 0
     and jsonb_typeof((p_kolom->0)->0) = 'string' then
    v_data := jsonb_build_array(p_kolom);
  end if;

  delete from susunan_dus
  where kolom_id in (select id from susunan_kolom where lokasi = v_lokasi);
  delete from susunan_kolom where lokasi = v_lokasi;

  for v_baris in select value from jsonb_array_elements(v_data)
  loop
    if jsonb_typeof(v_baris) <> 'array' then
      raise exception 'Susunan tidak dikenali';
    end if;
    v_baris_no := v_baris_no + 1;
    v_kolom_no := 0;
    for v_kolom in select value from jsonb_array_elements(v_baris)
    loop
      v_kolom_no := v_kolom_no + 1;
      if jsonb_typeof(v_kolom) = 'null' then
        insert into susunan_kolom (lokasi, baris, urutan, lubang)
        values (v_lokasi, v_baris_no, v_kolom_no, true);
        continue;
      end if;
      if jsonb_typeof(v_kolom) <> 'array' then
        raise exception 'Susunan tidak dikenali';
      end if;
      insert into susunan_kolom (lokasi, baris, urutan, lubang)
      values (v_lokasi, v_baris_no, v_kolom_no, false)
      returning id into v_kolom_id;
      if jsonb_array_length(v_kolom) = 0 then
        continue;
      end if;
      v_tingkat := 0;
      for v_dus in select value from jsonb_array_elements(v_kolom)
      loop
        v_tingkat := v_tingkat + 1;
        v_dus_id := trim(both '"' from v_dus::text)::uuid;
        if exists (select 1 from dus where id = v_dus_id and upper(left(btrim(kode), 1)) = 'S') then
          raise exception 'Dus sampel tidak disusun';
        end if;
        if not exists (select 1 from dus where id = v_dus_id and lokasi = v_lokasi) then
          raise exception 'Dus tidak ada di lokasi ini';
        end if;
        delete from susunan_dus where dus_id = v_dus_id;
        insert into susunan_dus (dus_id, kolom_id, tingkat) values (v_dus_id, v_kolom_id, v_tingkat);
      end loop;
    end loop;
  end loop;
end;
$$;

insert into susunan_kolom (lokasi, baris, urutan, lubang)
select l.lokasi, b.n, u.n, false
from (
  select lokasi, max(baris) as panjang, max(urutan) as lebar
  from susunan_kolom
  group by lokasi
) l
cross join lateral generate_series(1, l.panjang) as b(n)
cross join lateral generate_series(1, l.lebar) as u(n)
where not exists (
  select 1 from susunan_kolom k
  where k.lokasi = l.lokasi and k.baris = b.n and k.urutan = u.n
);

revoke all on function simpan_susunan(text, jsonb) from public, anon;
grant execute on function simpan_susunan(text, jsonb) to authenticated;
