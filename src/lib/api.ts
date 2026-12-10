import type {
  Barang,
  BarangInput,
  BarisEkspor,
  Dus,
  DusInput,
  Ecommerce,
  FotoUnggah,
  KoreksiTransaksi,
  TransaksiPengeluaran,
  TransaksiPesanan,
  IsiBarang,
  IsiDus,
  ItemPindah,
  JenisBarang,
  JenisRiwayat,
  RiwayatItem,
  SebaranDus,
} from "../types"
import { hapusBerkasFoto, pathKecil, tautanFoto, unggahFoto } from "./foto"
import { HARGA_MAKS, bandingDus, bandingKode, kosongJadiNull, labelJenis, normKode, normTeks } from "./format"
import { db } from "./supabase"

type Row = Record<string, unknown>

function angka(nilai: unknown) {
  const hasil = Number(nilai)
  return Number.isFinite(hasil) ? hasil : 0
}

function teks(nilai: unknown) {
  return typeof nilai === "string" ? nilai : null
}

function objek<T>(nilai: unknown): T | null {
  if (Array.isArray(nilai)) return (nilai[0] as T | undefined) ?? null
  if (nilai && typeof nilai === "object") return nilai as T
  return null
}

function jenisBarang(nilai: unknown): JenisBarang {
  if (nilai === "tas" || nilai === "botol" || nilai === "kotak") return nilai
  throw new Error("Jenis barang tidak dikenali.")
}

function jenisRiwayat(nilai: unknown): JenisRiwayat {
  if (nilai === "masuk" || nilai === "keluar" || nilai === "pindah" || nilai === "koreksi") return nilai
  throw new Error("Jenis riwayat tidak dikenali.")
}

function urlFoto(row: Row, tautan: ReadonlyMap<string, string>) {
  const foto_path = teks(row.foto_path)
  const kecil = foto_path ? pathKecil(foto_path) : null
  return {
    foto_path,
    foto_kecil_url: (kecil ? tautan.get(kecil) : undefined) ?? (foto_path ? tautan.get(foto_path) : undefined) ?? null,
    foto_url: (foto_path ? tautan.get(foto_path) : undefined) ?? null,
  }
}

function mapBarangRingkas(row: Row, tautan: ReadonlyMap<string, string> = new Map()): IsiBarang {
  const foto = urlFoto(row, tautan)
  return {
    id: String(row.id),
    kode: String(row.kode),
    jenis: jenisBarang(row.jenis),
    model: String(row.model),
    warna: String(row.warna),
    harga: angka(row.harga),
    foto_kecil_url: foto.foto_kecil_url,
    foto_url: foto.foto_url,
  }
}

function mapDus(row: Row): Dus {
  return {
    id: String(row.id),
    kode: String(row.kode),
    lokasi: teks(row.lokasi),
    catatan: teks(row.catatan),
    created_at: String(row.created_at),
    updated_at: String(row.updated_at),
    jumlah_jenis: angka(row.jumlah_jenis),
    total_pcs: angka(row.total_pcs),
  }
}

function mapBarang(row: Row, tautan: ReadonlyMap<string, string>): Barang {
  const foto = urlFoto(row, tautan)
  return {
    ...mapBarangRingkas(row, tautan),
    catatan: teks(row.catatan),
    foto_path: foto.foto_path,
    created_at: String(row.created_at),
    updated_at: String(row.updated_at),
    jumlah_dus: angka(row.jumlah_dus),
    total_pcs: angka(row.total_pcs),
  }
}

async function denganFoto(rows: Row[]) {
  const paths: string[] = []
  for (const row of rows) {
    const penuh = teks(row.foto_path)
    if (!penuh) continue
    paths.push(penuh, pathKecil(penuh))
  }
  const tautan = await tautanFoto(paths)
  return rows.map((row) => mapBarang(row, tautan))
}

async function bacaFotoPath(id: string) {
  const { data, error } = await db().from("barang").select("foto_path").eq("id", id).maybeSingle()
  if (error) throw error
  return teks((data as Row | null)?.foto_path)
}

export async function listDus() {
  const { data, error } = await db().from("v_dus_ringkas").select("*")
  if (error) throw error
  return ((data ?? []) as Row[]).map(mapDus).sort((a, b) => bandingDus(a, b))
}

export async function getDus(id: string) {
  const { data, error } = await db().from("v_dus_ringkas").select("*").eq("id", id).maybeSingle()
  if (error) throw error
  return data ? mapDus(data as Row) : null
}

function pilihKolomIsi(harga: boolean, foto: boolean) {
  const kolom = ["id", "kode", "jenis", "model", "warna", harga ? "harga" : "", foto ? "foto_path" : ""].filter(Boolean).join(", ")
  return `id, dus_id, barang_id, jumlah, barang:barang_id(${kolom})`
}

export async function listIsiDus(dusId: string) {
  const urutan: Array<[boolean, boolean]> = [
    [true, true],
    [false, true],
    [true, false],
    [false, false],
  ]
  let data: unknown = null
  let terakhir: { message: string; details?: string } | null = null
  for (const [harga, foto] of urutan) {
    const hasil = await db().from("isi_dus").select(pilihKolomIsi(harga, foto)).eq("dus_id", dusId)
    if (!hasil.error) {
      data = hasil.data
      terakhir = null
      break
    }
    terakhir = hasil.error
    const pesan = `${hasil.error.message} ${hasil.error.details ?? ""}`
    const kolomHilang = (harga && /harga/i.test(pesan)) || (foto && /foto_path/i.test(pesan))
    if (!kolomHilang && !/schema cache|does not exist/i.test(pesan)) throw hasil.error
  }
  if (terakhir) throw terakhir
  const rows = ((data ?? []) as Row[])
  const paths: string[] = []
  for (const row of rows) {
    const barang = objek<Row>(row.barang)
    const penuh = barang ? teks(barang.foto_path) : null
    if (!penuh) continue
    paths.push(penuh, pathKecil(penuh))
  }
  const tautan = await tautanFoto(paths)
  return rows
    .map((row) => {
      const barang = objek<Row>(row.barang)
      if (!barang) throw new Error("Data barang di dalam dus tidak lengkap.")
      return {
        id: String(row.id),
        dus_id: String(row.dus_id),
        barang_id: String(row.barang_id),
        jumlah: angka(row.jumlah),
        barang: mapBarangRingkas(barang, tautan),
      } satisfies IsiDus
    })
    .sort((a, b) => bandingKode(a.barang.kode, b.barang.kode))
}

export async function simpanDus(id: string | null, input: DusInput) {
  const payload = {
    kode: normKode(input.kode),
    lokasi: kosongJadiNull(input.lokasi),
    catatan: kosongJadiNull(input.catatan),
  }
  if (!payload.kode) throw new Error("Kode dus wajib diisi.")
  if (id) {
    const { error } = await db().from("dus").update(payload).eq("id", id)
    if (error) throw error
    return id
  }
  const { data, error } = await db().from("dus").insert(payload).select("id").single()
  if (error) throw error
  return String((data as Row).id)
}

export async function hapusDus(id: string) {
  const { error } = await db().from("dus").delete().eq("id", id)
  if (error) throw error
}

export async function listBarang() {
  const { data, error } = await db().from("v_barang_ringkas").select("*")
  if (error) throw error
  const barang = await denganFoto((data ?? []) as Row[])
  return barang.sort((a, b) => {
    const jenis = labelUrut(a.jenis).localeCompare(labelUrut(b.jenis), "id")
    if (jenis !== 0) return jenis
    const model = a.model.localeCompare(b.model, "id", { sensitivity: "base" })
    if (model !== 0) return model
    return a.warna.localeCompare(b.warna, "id", { sensitivity: "base" })
  })
}

function labelUrut(jenis: JenisBarang) {
  if (jenis === "tas") return "0"
  if (jenis === "botol") return "1"
  return "2"
}

export async function getBarang(id: string) {
  const { data, error } = await db().from("v_barang_ringkas").select("*").eq("id", id).maybeSingle()
  if (error) throw error
  if (!data) return null
  const [barang] = await denganFoto([data as Row])
  return barang ?? null
}

export async function listSebaran(barangId: string) {
  const { data, error } = await db()
    .from("isi_dus")
    .select("id, jumlah, dus:dus_id(id, kode, lokasi)")
    .eq("barang_id", barangId)
  if (error) throw error
  return ((data ?? []) as Row[])
    .map((row) => {
      const dus = objek<Row>(row.dus)
      if (!dus) throw new Error("Data dus untuk barang ini tidak lengkap.")
      return {
        id: String(row.id),
        jumlah: angka(row.jumlah),
        dus: {
          id: String(dus.id),
          kode: String(dus.kode),
          lokasi: teks(dus.lokasi),
        },
      } satisfies SebaranDus
    })
    .sort((a, b) => bandingDus(a.dus, b.dus))
}

export async function simpanBarang(id: string | null, input: BarangInput, foto: FotoUnggah = { berkas: null, hapus: false }) {
  const model = normTeks(input.model)
  const payload: Record<string, unknown> = {
    kode: normKode(model),
    jenis: input.jenis,
    model,
    warna: normTeks(input.warna),
    harga: input.harga,
    catatan: kosongJadiNull(input.catatan),
  }
  if (!payload.model) throw new Error("Model wajib diisi.")
  if (!payload.warna) throw new Error("Warna wajib diisi.")
  if (!Number.isInteger(input.harga) || input.harga < 0 || input.harga > HARGA_MAKS) throw new Error("Harga tidak wajar.")
  if (payload.jenis !== "tas" && payload.jenis !== "botol" && payload.jenis !== "kotak") throw new Error("Pilih jenis barang.")

  if (!id) {
    const baru = crypto.randomUUID()
    let path: string | null = null
    if (foto.berkas) {
      path = await unggahFoto(baru, foto.berkas)
      payload.foto_path = path
    }
    const { data, error } = await db().from("barang").insert({ ...payload, id: baru }).select("id").single()
    if (error) {
      if (path) await hapusBerkasFoto(path).catch(() => undefined)
      throw error
    }
    return String((data as Row).id)
  }

  const lama = foto.berkas || foto.hapus ? await bacaFotoPath(id) : null
  if (foto.berkas) payload.foto_path = await unggahFoto(id, foto.berkas)
  else if (foto.hapus) payload.foto_path = null

  const { error } = await db().from("barang").update(payload).eq("id", id)
  if (error) {
    if (typeof payload.foto_path === "string") await hapusBerkasFoto(payload.foto_path).catch(() => undefined)
    throw error
  }
  if (lama && lama !== payload.foto_path) await hapusBerkasFoto(lama).catch(() => undefined)
  return id
}

export async function hapusBarang(id: string) {
  const baca = await db().from("barang").select("foto_path").eq("id", id).maybeSingle()
  if (baca.error && !/foto_path|schema cache|does not exist/i.test(`${baca.error.message} ${baca.error.details ?? ""}`)) throw baca.error
  const path = baca.error ? null : teks((baca.data as Row | null)?.foto_path)
  const { error } = await db().from("barang").delete().eq("id", id)
  if (error) throw error
  if (path) await hapusBerkasFoto(path).catch(() => undefined)
}

export async function tambahIsi(dusId: string, barangId: string, jumlah: number, keterangan?: string) {
  const { error } = await db().rpc("tambah_isi", {
    p_dus_id: dusId,
    p_barang_id: barangId,
    p_jumlah: jumlah,
    p_keterangan: keterangan?.trim() || null,
  })
  if (error) throw error
}

export async function setJumlahIsi(dusId: string, barangId: string, jumlah: number, keterangan?: string) {
  const { error } = await db().rpc("set_jumlah_isi", {
    p_dus_id: dusId,
    p_barang_id: barangId,
    p_jumlah: jumlah,
    p_keterangan: keterangan?.trim() || null,
  })
  if (error) throw error
}

export async function pindahSebagian(asal: string, tujuan: string, item: ItemPindah[], keterangan?: string) {
  const { error } = await db().rpc("pindah_sebagian", {
    p_dus_asal: asal,
    p_dus_tujuan: tujuan,
    p_item: item,
    p_keterangan: keterangan?.trim() || null,
  })
  if (error) throw error
}

export async function pindahSemua(asal: string, tujuan: string, keterangan?: string) {
  const { error } = await db().rpc("pindah_semua_isi", {
    p_dus_asal: asal,
    p_dus_tujuan: tujuan,
    p_keterangan: keterangan?.trim() || null,
  })
  if (error) throw error
}

export async function listRiwayat() {
  const { data, error } = await db()
    .from("riwayat")
    .select(
      "id, jenis, jumlah, keterangan, created_at, barang_kode, barang_label, dus_asal_kode, dus_tujuan_kode, pengguna_email, pengguna_nama, barang:barang_id(id, kode, jenis, model, warna), asal:dus!riwayat_dus_asal_id_fkey(id, kode), tujuan:dus!riwayat_dus_tujuan_id_fkey(id, kode)",
    )
    .order("created_at", { ascending: false })
    .limit(200)
  if (error) throw error
  return ((data ?? []) as Row[]).map((row) => {
    const barang = objek<Row>(row.barang)
    const asal = objek<Row>(row.asal)
    const tujuan = objek<Row>(row.tujuan)
    return {
      id: String(row.id),
      jenis: jenisRiwayat(row.jenis),
      jumlah: angka(row.jumlah),
      keterangan: teks(row.keterangan),
      created_at: String(row.created_at),
      barang_kode: teks(row.barang_kode),
      barang_label: teks(row.barang_label),
      dus_asal_kode: teks(row.dus_asal_kode),
      dus_tujuan_kode: teks(row.dus_tujuan_kode),
      barang: barang ? mapBarangRingkas(barang) : null,
      asal: asal ? { id: String(asal.id), kode: String(asal.kode) } : null,
      tujuan: tujuan ? { id: String(tujuan.id), kode: String(tujuan.kode) } : null,
      pengguna_email: teks(row.pengguna_email),
      pengguna_nama: teks(row.pengguna_nama),
    } satisfies RiwayatItem
  })
}

export type JejakLaba = {
  id: string
  barangId: string | null
  label: string
  jenis: JenisBarang | null
  model: string
  warna: string
  jumlah: number
  harga: number
}

async function jumlahKolom(tabel: string, kolom: string) {
  const ukuran = 1000
  let total = 0
  for (let dari = 0; ; dari += ukuran) {
    const { data, error } = await db().from(tabel).select(kolom).order("id", { ascending: true }).range(dari, dari + ukuran - 1)
    if (error) throw error
    const baris = (data ?? []) as unknown as Row[]
    for (const row of baris) total += angka(row[kolom])
    if (baris.length < ukuran) break
  }
  return total
}

export type BagianAlokasi = {
  nama: string
  persen: number
  jumlah: number
}

export type AlokasiLaba = {
  id: string
  created_at: string
  nominal: number
  bagian: BagianAlokasi[]
}

export type RingkasLaba = {
  income: number
  expense: number
  net: number
  alokasi: AlokasiLaba[]
}

export async function ringkasLaba(): Promise<RingkasLaba> {
  const ukuran = 1000
  let income = 0
  let expense = 0
  const [bersih, beban] = await Promise.all([jumlahKolom("baris_pesanan", "bersih"), jumlahKolom("pengeluaran", "nominal")])
  income += bersih
  expense += beban
  for (let dari = 0; ; dari += ukuran) {
    const { data, error } = await db()
      .from("koreksi_transaksi")
      .select("jenis, nominal")
      .order("id", { ascending: true })
      .range(dari, dari + ukuran - 1)
    if (error) throw error
    const baris = (data ?? []) as Row[]
    for (const row of baris) {
      const nominal = angka(row.nominal)
      if (row.jenis === "pendapatan") income += nominal
      else if (row.jenis === "beban") expense += nominal
    }
    if (baris.length < ukuran) break
  }
  const alokasi = await listAlokasiLaba()
  return { income, expense, net: income - expense, alokasi }
}

function mapBagianAlokasi(nilai: unknown): BagianAlokasi[] {
  if (!Array.isArray(nilai)) return []
  const hasil: BagianAlokasi[] = []
  for (const item of nilai) {
    if (!item || typeof item !== "object") continue
    const row = item as Row
    const nama = String(row.nama ?? "")
    if (!nama) continue
    hasil.push({ nama, persen: angka(row.persen), jumlah: angka(row.jumlah) })
  }
  return hasil
}

async function listAlokasiLaba() {
  const ukuran = 1000
  const hasil: AlokasiLaba[] = []
  for (let dari = 0; ; dari += ukuran) {
    const { data, error } = await db()
      .from("alokasi_laba")
      .select("id, created_at, nominal, bagian")
      .order("created_at", { ascending: false })
      .order("id", { ascending: false })
      .range(dari, dari + ukuran - 1)
    if (error) throw error
    const baris = (data ?? []) as unknown as Row[]
    for (const row of baris) {
      hasil.push({
        id: String(row.id),
        created_at: String(row.created_at),
        nominal: angka(row.nominal),
        bagian: mapBagianAlokasi(row.bagian),
      })
    }
    if (baris.length < ukuran) break
  }
  return hasil
}

export async function catatAlokasiLaba() {
  const { error } = await db().rpc("catat_alokasi_laba")
  if (error) throw error
}

export async function listJejakLaba() {
  const { data, error } = await db()
    .from("riwayat")
    .select("id, jumlah, keterangan, barang_label, barang:barang_id(id, jenis, model, warna, harga)")
    .eq("jenis", "keluar")
    .eq("keterangan", "Pesanan")
    .order("created_at", { ascending: false })
    .limit(1000)
  if (error) throw error
  return ((data ?? []) as Row[]).map((row) => {
    const barang = objek<Row>(row.barang)
    const jenis = barang?.jenis
    const model = barang ? String(barang.model) : ""
    const warna = barang ? String(barang.warna) : ""
    const label = [model, warna].filter(Boolean).join(" ") || teks(row.barang_label) || "Barang"
    return {
      id: String(row.id),
      barangId: barang ? String(barang.id) : null,
      label,
      jenis: jenis === "tas" || jenis === "botol" || jenis === "kotak" ? jenis : null,
      model,
      warna,
      jumlah: angka(row.jumlah),
      harga: angka(barang?.harga),
    } satisfies JejakLaba
  })
}

export async function ambilSebaranEkspor() {
  const { data, error } = await db()
    .from("isi_dus")
    .select("jumlah, dus:dus_id(kode, lokasi), barang:barang_id(kode, jenis, model, warna)")
  if (error) throw error
  return ((data ?? []) as Row[])
    .map((row) => {
      const dus = objek<Row>(row.dus)
      const barang = objek<Row>(row.barang)
      if (!dus || !barang) return null
      return {
        dus_kode: String(dus.kode),
        dus_lokasi: teks(dus.lokasi) ?? "",
        barang_kode: String(barang.kode),
        jenis: labelJenis(jenisBarang(barang.jenis)),
        model: String(barang.model),
        warna: String(barang.warna),
        jumlah: angka(row.jumlah),
      } satisfies BarisEkspor
    })
    .filter((baris): baris is BarisEkspor => baris !== null)
    .sort((a, b) => bandingDus({ kode: a.dus_kode }, { kode: b.dus_kode }) || bandingKode(a.barang_kode, b.barang_kode))
}

export type KolomSusunan = {
  id: string
  lokasi: string
  baris: number
  urutan: number
  dusId: string[]
  lubang: boolean
}

export type StokDusBaris = {
  dusId: string
  kode: string
  barangId: string
  jumlah: number
}

function mapKolomSusunan(row: Row, punyaLubang: boolean): KolomSusunan | null {
  const lokasi = teks(row.lokasi)
  if (!lokasi) return null
  const isi = ((row.susunan_dus ?? []) as Row[])
    .map((item) => ({ dusId: String(item.dus_id), tingkat: angka(item.tingkat) }))
    .sort((a, b) => a.tingkat - b.tingkat)
  return {
    id: String(row.id),
    lokasi,
    baris: angka(row.baris) || 1,
    urutan: angka(row.urutan),
    dusId: isi.map((item) => item.dusId),
    lubang: punyaLubang && row.lubang === true,
  }
}

export async function listSusunan() {
  const urut = db().from("susunan_kolom").select("id, lokasi, baris, urutan, lubang, susunan_dus(dus_id, tingkat)").order("lokasi").order("baris").order("urutan")
  const pertama = await urut
  let data: unknown = pertama.data
  let punyaLubang = true
  if (pertama.error) {
    if (!/lubang|schema cache|does not exist/i.test(`${pertama.error.message} ${pertama.error.details ?? ""}`)) throw pertama.error
    const kedua = await db().from("susunan_kolom").select("id, lokasi, baris, urutan, susunan_dus(dus_id, tingkat)").order("lokasi").order("baris").order("urutan")
    if (kedua.error) throw kedua.error
    data = kedua.data
    punyaLubang = false
  }
  return ((data ?? []) as Row[]).flatMap((row) => {
    const kolom = mapKolomSusunan(row, punyaLubang)
    return kolom ? [kolom] : []
  })
}

export async function simpanSusunan(lokasi: string, susunan: (string[] | null)[][]) {
  const { error } = await db().rpc("simpan_susunan", { p_lokasi: lokasi, p_kolom: susunan })
  if (error) throw error
}

export async function listStokDus() {
  const { data, error } = await db().from("isi_dus").select("dus_id, barang_id, jumlah, dus:dus_id(kode)")
  if (error) throw error
  return ((data ?? []) as Row[])
    .map((row) => {
      const dus = objek<Row>(row.dus)
      if (!dus) return null
      return {
        dusId: String(row.dus_id),
        kode: String(dus.kode),
        barangId: String(row.barang_id),
        jumlah: angka(row.jumlah),
      } satisfies StokDusBaris
    })
    .filter((baris): baris is StokDusBaris => baris !== null && baris.jumlah > 0)
}

function mapEcommerce(row: Row): Ecommerce {
  return {
    id: String(row.id),
    nama: String(row.nama),
    persen: angka(row.persen),
    urutan: angka(row.urutan),
  }
}

export async function listEcommerce() {
  const { data, error } = await db().from("ecommerce").select("id, nama, persen, urutan").order("nama")
  if (error) throw error
  return ((data ?? []) as Row[]).map(mapEcommerce)
}

export async function simpanBiayaEcommerce(daftar: { id: string; persen: number }[]) {
  for (const item of daftar) {
    const persen = Math.round(item.persen * 100) / 100
    if (!Number.isFinite(persen) || persen < 0 || persen > 100) throw new Error("Persentase tidak wajar.")
    const { error } = await db().from("ecommerce").update({ persen }).eq("id", item.id)
    if (error) throw error
  }
}

function mapBarisPengeluaran(nilai: unknown) {
  if (!Array.isArray(nilai)) return []
  const hasil: { id: string; nama: string; nominal: number; urutan: number }[] = []
  for (const item of nilai) {
    if (!item || typeof item !== "object") continue
    const row = item as Row
    hasil.push({
      id: String(row.id),
      nama: String(row.nama ?? ""),
      nominal: angka(row.nominal),
      urutan: angka(row.urutan),
    })
  }
  hasil.sort((a, b) => a.urutan - b.urutan)
  return hasil.map((item) => ({ id: item.id, nama: item.nama, nominal: item.nominal }))
}

function mapKoreksi(nilai: unknown): KoreksiTransaksi[] {
  if (!Array.isArray(nilai)) return []
  const hasil: KoreksiTransaksi[] = []
  for (const item of nilai) {
    if (!item || typeof item !== "object") continue
    const row = item as Row
    hasil.push({
      id: String(row.id),
      nominal: angka(row.nominal),
      created_at: String(row.created_at),
    })
  }
  hasil.sort((a, b) => a.created_at.localeCompare(b.created_at))
  return hasil
}

function mapTransaksiPengeluaran(row: Row): TransaksiPengeluaran {
  const baris = mapBarisPengeluaran(row.baris)
  return {
    id: String(row.id),
    created_at: String(row.created_at),
    baris,
    total: baris.reduce((jumlah, item) => jumlah + item.nominal, 0),
    koreksi: mapKoreksi(row.koreksi),
  }
}

export async function listTransaksiPengeluaran() {
  const { data, error } = await db()
    .from("transaksi_pengeluaran")
    .select("id, created_at, baris:pengeluaran(id, nama, nominal, urutan), koreksi:koreksi_transaksi(id, nominal, created_at)")
    .order("created_at", { ascending: false })
    .limit(200)
  if (error) throw error
  return ((data ?? []) as Row[]).map(mapTransaksiPengeluaran)
}

export async function catatPengeluaran(daftar: { nama: string; nominal: number }[]) {
  if (daftar.length < 1) throw new Error("Tidak ada pengeluaran.")
  if (daftar.length > 100) throw new Error("Terlalu banyak baris pengeluaran.")
  const item = daftar.map((baris) => {
    const judul = normTeks(baris.nama)
    if (!judul || judul.length > 80) throw new Error("Nama pengeluaran tidak wajar.")
    if (!Number.isInteger(baris.nominal) || baris.nominal < 1 || baris.nominal > HARGA_MAKS) throw new Error("Nominal tidak wajar.")
    return { nama: judul, nominal: baris.nominal }
  })
  const { error } = await db().rpc("catat_pengeluaran", { p_item: item })
  if (error) throw error
}

function mapBarisPesanan(nilai: unknown) {
  if (!Array.isArray(nilai)) return []
  const hasil: { id: string; nama: string; kanal: string; jumlah: number; nilai: number; biaya: number; bersih: number; urutan: number }[] = []
  for (const item of nilai) {
    if (!item || typeof item !== "object") continue
    const row = item as Row
    hasil.push({
      id: String(row.id),
      nama: String(row.nama ?? ""),
      kanal: String(row.kanal ?? ""),
      jumlah: angka(row.jumlah),
      nilai: angka(row.nilai),
      biaya: angka(row.biaya),
      bersih: angka(row.bersih),
      urutan: angka(row.urutan),
    })
  }
  hasil.sort((a, b) => a.urutan - b.urutan)
  return hasil
}

function mapTransaksiPesanan(row: Row): TransaksiPesanan {
  const sumber = mapBarisPesanan(row.baris)
  return {
    id: String(row.id),
    created_at: String(row.created_at),
    baris: sumber.map((item) => ({ id: item.id, nama: item.nama, kanal: item.kanal, jumlah: item.jumlah, bersih: item.bersih })),
    nilai: sumber.reduce((jumlah, item) => jumlah + item.nilai, 0),
    biaya: sumber.reduce((jumlah, item) => jumlah + item.biaya, 0),
    bersih: sumber.reduce((jumlah, item) => jumlah + item.bersih, 0),
    koreksi: mapKoreksi(row.koreksi),
  }
}

export async function listTransaksiPesanan() {
  const { data, error } = await db()
    .from("transaksi_pesanan")
    .select("id, created_at, baris:baris_pesanan(id, nama, kanal, jumlah, nilai, biaya, bersih, urutan), koreksi:koreksi_transaksi(id, nominal, created_at)")
    .order("created_at", { ascending: false })
    .limit(200)
  if (error) throw error
  return ((data ?? []) as Row[]).map(mapTransaksiPesanan)
}

export async function catatPesanan(
  stok: { dusId: string; barangId: string; jumlah: number }[],
  daftar: { nama: string; kanal: string; jumlah: number; harga: number; biaya: number }[],
) {
  if (stok.length < 1) throw new Error("Tidak ada stok yang dikurangi.")
  if (daftar.length < 1) throw new Error("Tidak ada pesanan.")
  if (daftar.length > 200) throw new Error("Terlalu banyak baris pesanan.")
  const baris = daftar.map((item) => {
    const nama = normTeks(item.nama)
    const kanal = normTeks(item.kanal)
    if (!nama || nama.length > 160) throw new Error("Nama pesanan tidak wajar.")
    if (kanal.length > 80) throw new Error("Kanal pesanan tidak wajar.")
    if (!Number.isInteger(item.jumlah) || item.jumlah < 1 || item.jumlah > 1_000_000) throw new Error("Jumlah tidak wajar.")
    if (!Number.isInteger(item.harga) || item.harga < 0 || item.harga > HARGA_MAKS) throw new Error("Harga tidak wajar.")
    if (!Number.isInteger(item.biaya) || item.biaya < 0) throw new Error("Biaya tidak wajar.")
    return { nama, kanal, jumlah: item.jumlah, harga: item.harga, biaya: item.biaya }
  })
  const { error } = await db().rpc("catat_pesanan", {
    p_stok: stok.map((item) => ({ dus_id: item.dusId, barang_id: item.barangId, jumlah: item.jumlah })),
    p_baris: baris,
  })
  if (error) throw error
}

const NOMINAL_KOREKSI_MAKS = 1_000_000_000_000_000

function periksaNominalKoreksi(benar: number) {
  if (!Number.isInteger(benar) || benar < 0 || benar > NOMINAL_KOREKSI_MAKS) throw new Error("Nominal tidak wajar.")
}

export async function koreksiPendapatan(transaksiId: string, benar: number) {
  periksaNominalKoreksi(benar)
  const { error } = await db().rpc("catat_koreksi_pendapatan", { p_transaksi: transaksiId, p_benar: benar })
  if (error) throw error
}

export async function koreksiBeban(transaksiId: string, benar: number) {
  periksaNominalKoreksi(benar)
  const { error } = await db().rpc("catat_koreksi_beban", { p_transaksi: transaksiId, p_benar: benar })
  if (error) throw error
}
