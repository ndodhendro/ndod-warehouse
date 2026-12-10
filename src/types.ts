export type JenisBarang = "tas" | "botol" | "kotak"
export type JenisRiwayat = "masuk" | "keluar" | "pindah" | "koreksi"

export interface Dus {
  id: string
  kode: string
  lokasi: string | null
  catatan: string | null
  created_at: string
  updated_at: string
  jumlah_jenis: number
  total_pcs: number
}

export interface Barang {
  id: string
  kode: string
  jenis: JenisBarang
  model: string
  warna: string
  harga: number
  catatan: string | null
  foto_path: string | null
  foto_kecil_url: string | null
  foto_url: string | null
  created_at: string
  updated_at: string
  jumlah_dus: number
  total_pcs: number
}

export interface IsiBarang {
  id: string
  kode: string
  jenis: JenisBarang
  model: string
  warna: string
  harga: number
  foto_kecil_url: string | null
  foto_url: string | null
}

export interface IsiDus {
  id: string
  dus_id: string
  barang_id: string
  jumlah: number
  barang: IsiBarang
}

export interface SebaranDus {
  id: string
  jumlah: number
  dus: {
    id: string
    kode: string
    lokasi: string | null
  }
}

export interface RiwayatItem {
  id: string
  jenis: JenisRiwayat
  jumlah: number
  keterangan: string | null
  created_at: string
  barang_kode: string | null
  barang_label: string | null
  dus_asal_kode: string | null
  dus_tujuan_kode: string | null
  barang: IsiBarang | null
  asal: { id: string; kode: string } | null
  tujuan: { id: string; kode: string } | null
  pengguna_email: string | null
  pengguna_nama: string | null
}

export interface DusInput {
  kode: string
  lokasi: string
  catatan: string
}

export interface BarangInput {
  kode: string
  jenis: JenisBarang
  model: string
  warna: string
  harga: number
  catatan: string
}

export interface FotoUnggah {
  berkas: File | null
  hapus: boolean
}

export interface ItemPindah {
  barang_id: string
  jumlah: number
}

export interface Ecommerce {
  id: string
  nama: string
  persen: number
  urutan: number
}

export interface BarisPengeluaran {
  id: string
  nama: string
  nominal: number
}

export interface KoreksiTransaksi {
  id: string
  nominal: number
  created_at: string
}

export interface TransaksiPengeluaran {
  id: string
  created_at: string
  baris: BarisPengeluaran[]
  total: number
  koreksi: KoreksiTransaksi[]
}

export interface BarisTransaksiPesanan {
  id: string
  nama: string
  kanal: string
  jumlah: number
  bersih: number
}

export interface TransaksiPesanan {
  id: string
  created_at: string
  baris: BarisTransaksiPesanan[]
  nilai: number
  biaya: number
  bersih: number
  koreksi: KoreksiTransaksi[]
}

export interface BarisEkspor {
  dus_kode: string
  dus_lokasi: string
  barang_kode: string
  jenis: string
  model: string
  warna: string
  jumlah: number
}
