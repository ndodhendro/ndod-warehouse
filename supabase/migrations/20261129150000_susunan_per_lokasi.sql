-- Susunan disimpan per lokasi. Kolom lama yang dus-nya satu lokasi ikut pindah.
-- Kolom campuran atau tanpa lokasi dihapus supaya tidak menumpuk lintas ruangan.

alter table susunan_kolom
  add column lokasi text;

update susunan_kolom k
set lokasi = sub.lokasi
from (
  select sd.kolom_id, min(d.lokasi) as lokasi
  from susunan_dus sd
  join dus d on d.id = sd.dus_id
  group by sd.kolom_id
  having count(*) > 0
     and count(*) = count(d.lokasi)
     and count(distinct d.lokasi) = 1
) sub
where k.id = sub.kolom_id;

delete from susunan_dus
where kolom_id in (select id from susunan_kolom where lokasi is null);

delete from susunan_kolom
where lokasi is null;

alter table susunan_kolom
  alter column lokasi set not null;

alter table susunan_kolom
  add constraint susunan_kolom_lokasi_batas check (char_length(lokasi) between 1 and 120);

alter table susunan_kolom
  drop constraint susunan_kolom_posisi_unik;

alter table susunan_kolom
  add constraint susunan_kolom_posisi_unik unique (lokasi, baris, urutan);

drop function if exists simpan_susunan(jsonb);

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
     and jsonb_typeof((p_kolom->0)->0) <> 'array' then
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
      if jsonb_typeof(v_kolom) <> 'array' then
        raise exception 'Susunan tidak dikenali';
      end if;
      if jsonb_array_length(v_kolom) = 0 then
        continue;
      end if;
      insert into susunan_kolom (lokasi, baris, urutan) values (v_lokasi, v_baris_no, v_kolom_no) returning id into v_kolom_id;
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

  delete from susunan_kolom k
  where not exists (select 1 from susunan_dus sd where sd.kolom_id = k.id);
end;
$$;

revoke all on function simpan_susunan(text, jsonb) from public, anon;
grant execute on function simpan_susunan(text, jsonb) to authenticated;
