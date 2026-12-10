import { useEffect, useState } from "react"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { ScrollText } from "lucide-react"
import { Link } from "react-router-dom"
import { InputHarga } from "../components/Harga"
import { LabelWarna } from "../components/LabelWarna"
import { SetupCard } from "../components/SetupCard"
import { Badge, Button, Card, EmptyState, ErrorBox, Loading, PageHeader, Sheet, cn, useToast } from "../components/ui"
import { koreksiBeban, koreksiPendapatan } from "../lib/api"
import { pesanError } from "../lib/errors"
import { formatAngka, formatRupiah, formatWaktu, labelJenis } from "../lib/format"
import { warnaTeks } from "../lib/warna"
import { useRiwayat, useRiwayatPengeluaran, useTransaksiPesanan } from "../lib/queries"
import { supabaseConfigured } from "../lib/supabase"
import type { JenisBarang, JenisRiwayat, KoreksiTransaksi, RiwayatItem, TransaksiPengeluaran, TransaksiPesanan } from "../types"

const label: Record<JenisRiwayat, string> = {
  masuk: "Masuk",
  keluar: "Keluar",
  pindah: "Pindah",
  koreksi: "Koreksi",
}

const warna: Record<JenisRiwayat, string> = {
  masuk: "text-teal-300",
  keluar: "text-amber-300",
  pindah: "text-lilac-300",
  koreksi: "text-blue-300",
}

function kelasSaring(id: "semua" | JenisRiwayat, aktif: boolean) {
  const dasar = "shrink-0 rounded-full px-3 py-1.5 text-sm"
  if (id === "semua") {
    return aktif ? `${dasar} bg-amber-500 font-semibold text-ink-950` : `${dasar} bg-white/5 text-mist-300`
  }
  return aktif ? `${dasar} bg-white/10 font-semibold ${warna[id]}` : `${dasar} bg-white/5 ${warna[id]}`
}

const saringan: Array<{ id: "semua" | JenisRiwayat; label: string }> = [
  { id: "semua", label: "Semua" },
  { id: "pindah", label: "Pindah" },
  { id: "masuk", label: "Masuk" },
  { id: "keluar", label: "Keluar" },
  { id: "koreksi", label: "Koreksi" },
]

function bacaBagian() {
  try {
    return sessionStorage.getItem("ndod-riwayat-bagian") === "transaksi" ? "transaksi" : "stok"
  } catch {
    return "stok"
  }
}

export function RiwayatPage() {
  const siap = supabaseConfigured()
  const [bagian, setBagian] = useState<"stok" | "transaksi">(bacaBagian)

  useEffect(() => {
    try {
      sessionStorage.setItem("ndod-riwayat-bagian", bagian)
    } catch {
      // Sesi privat: pilihan tetap di memori selama aplikasi terbuka.
    }
  }, [bagian])

  return (
    <div>
      <PageHeader icon={ScrollText} title="Riwayat" subtitle="" />
      {!siap ? (
        <SetupCard />
      ) : (
        <>
          <div className="mb-4 grid grid-cols-2 gap-1 rounded-2xl border border-white/10 bg-ink-900/80 p-1" role="tablist" aria-label="Jenis riwayat">
            {(["stok", "transaksi"] as const).map((item) => {
              const aktif = bagian === item
              return (
                <button
                  key={item}
                  type="button"
                  role="tab"
                  aria-selected={aktif}
                  className={cn("h-11 rounded-xl text-sm font-semibold", aktif ? "bg-amber-500 text-ink-950" : "text-mist-300 hover:bg-white/5")}
                  onClick={() => setBagian(item)}
                >
                  {item === "stok" ? "Riwayat stok" : "Riwayat transaksi"}
                </button>
              )
            })}
          </div>
          {bagian === "stok" ? <RiwayatStok /> : <RiwayatTransaksi />}
        </>
      )}
    </div>
  )
}

function RiwayatStok() {
  const query = useRiwayat()
  const [saring, setSaring] = useState<(typeof saringan)[number]["id"]>("semua")
  const daftar = (query.data ?? []).filter((item) => saring === "semua" || item.jenis === saring)

  if (query.isLoading && !query.data) return <Loading letak="baris" />
  if (query.error && !query.data) return <ErrorBox error={query.error} />
  if ((query.data ?? []).length === 0) {
    return <EmptyState title="Belum ada riwayat" body="Setiap perubahan stok di dus tercatat di sini." />
  }

  return (
    <>
      <div className="mb-4 flex gap-2 overflow-auto">
        {saringan.map((item) => (
          <button key={item.id} type="button" onClick={() => setSaring(item.id)} className={kelasSaring(item.id, saring === item.id)}>
            {item.label}
          </button>
        ))}
      </div>
      {daftar.length === 0 ? (
        <p className="text-sm text-mist-500">Tidak ada riwayat untuk saringan ini.</p>
      ) : (
        <div className="space-y-2">
          {daftar.map((item) => (
            <KartuRiwayat key={item.id} item={item} />
          ))}
        </div>
      )}
    </>
  )
}

type SasaranKoreksi = {
  jenis: "pendapatan" | "beban"
  transaksiId: string
  tercatat: number
}

type BarisDaftar =
  | { kunci: string; waktu: string; jenis: "pesanan"; item: TransaksiPesanan }
  | { kunci: string; waktu: string; jenis: "pengeluaran"; item: TransaksiPengeluaran }
  | { kunci: string; waktu: string; jenis: "pendapatan"; koreksi: KoreksiTransaksi; asal: string }
  | { kunci: string; waktu: string; jenis: "beban"; koreksi: KoreksiTransaksi; asal: string }

function jumlahKoreksi(daftar: KoreksiTransaksi[]) {
  return daftar.reduce((jumlah, item) => jumlah + item.nominal, 0)
}

function formatSelisih(nilai: number) {
  const teks = formatRupiah(Math.abs(nilai))
  if (nilai < 0) return `−${teks}`
  if (nilai > 0) return `+${teks}`
  return teks
}

function RiwayatTransaksi() {
  const pesanan = useTransaksiPesanan()
  const pengeluaran = useRiwayatPengeluaran()
  const [sasaran, setSasaran] = useState<SasaranKoreksi | null>(null)
  const memuat = (pesanan.isLoading && !pesanan.data) || (pengeluaran.isLoading && !pengeluaran.data)
  const galat = pesanan.error ?? pengeluaran.error
  if (memuat) return <Loading letak="baris" />
  if (galat && (!pesanan.data || !pengeluaran.data)) return <ErrorBox error={galat} />

  const daftar: BarisDaftar[] = []
  for (const item of pesanan.data ?? []) {
    daftar.push({ kunci: `pesanan-${item.id}`, waktu: item.created_at, jenis: "pesanan", item })
    for (const koreksi of item.koreksi) {
      daftar.push({ kunci: `koreksi-${koreksi.id}`, waktu: koreksi.created_at, jenis: "pendapatan", koreksi, asal: item.created_at })
    }
  }
  for (const item of pengeluaran.data ?? []) {
    daftar.push({ kunci: `pengeluaran-${item.id}`, waktu: item.created_at, jenis: "pengeluaran", item })
    for (const koreksi of item.koreksi) {
      daftar.push({ kunci: `koreksi-${koreksi.id}`, waktu: koreksi.created_at, jenis: "beban", koreksi, asal: item.created_at })
    }
  }
  daftar.sort((a, b) => b.waktu.localeCompare(a.waktu))

  if (daftar.length === 0) {
    return <EmptyState title="Belum ada transaksi" body="Pesanan dan pengeluaran yang sudah disubmit tercatat di sini." />
  }

  return (
    <>
      <div className="space-y-2">
        {daftar.map((entri) => {
          if (entri.jenis === "pesanan") {
            return (
              <KartuPesanan
                key={entri.kunci}
                item={entri.item}
                onKoreksi={() => setSasaran({ jenis: "pendapatan", transaksiId: entri.item.id, tercatat: entri.item.bersih + jumlahKoreksi(entri.item.koreksi) })}
              />
            )
          }
          if (entri.jenis === "pengeluaran") {
            return (
              <KartuPengeluaran
                key={entri.kunci}
                item={entri.item}
                onKoreksi={() => setSasaran({ jenis: "beban", transaksiId: entri.item.id, tercatat: entri.item.total + jumlahKoreksi(entri.item.koreksi) })}
              />
            )
          }
          return <KartuKoreksi key={entri.kunci} jenis={entri.jenis} nominal={entri.koreksi.nominal} waktu={entri.koreksi.created_at} asal={entri.asal} />
        })}
      </div>
      {sasaran && <SheetKoreksi sasaran={sasaran} onClose={() => setSasaran(null)} />}
    </>
  )
}

function KartuPesanan({ item, onKoreksi }: { item: TransaksiPesanan; onKoreksi: () => void }) {
  const sekarang = item.bersih + jumlahKoreksi(item.koreksi)
  return (
    <Card className="px-4 py-3">
      <div className="flex items-start justify-between gap-3">
        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-green-400">Pesanan</p>
        <p className="text-xs text-mist-500">{formatWaktu(item.created_at)}</p>
      </div>
      <ul className="mt-1 divide-y divide-white/5">
        {item.baris.map((baris) => (
          <li key={baris.id} className="flex items-start justify-between gap-3 py-2">
            <span className="min-w-0">
              {baris.kanal ? <span className="block truncate text-xs text-mist-500">{baris.kanal}</span> : null}
              <span className="block truncate font-medium">{baris.nama}</span>
              <span className="block text-sm text-mist-500">{formatAngka(baris.jumlah)} pcs</span>
            </span>
            <span className="shrink-0 text-sm font-semibold tabular-nums text-green-400">{formatRupiah(baris.bersih)}</span>
          </li>
        ))}
      </ul>
      <div className="space-y-1 border-t border-white/5 pt-2 text-sm">
        {item.biaya > 0 && (
          <>
            <div className="flex items-center justify-between">
              <span className="text-mist-500">Nilai penjualan</span>
              <span className="font-semibold tabular-nums text-green-400">{formatRupiah(item.nilai)}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-mist-500">Biaya e-commerce</span>
              <span className="font-semibold tabular-nums text-amber-300">{formatRupiah(item.biaya)}</span>
            </div>
          </>
        )}
        <div className="flex items-center justify-between">
          <span className="text-mist-500">Hasil bersih</span>
          <span className={cn("font-semibold tabular-nums", item.bersih > 0 ? "text-green-400" : "text-red-400")}>{formatRupiah(item.bersih)}</span>
        </div>
        {item.koreksi.map((koreksi) => (
          <div key={koreksi.id} className="flex items-center justify-between">
            <span className="text-mist-500">Koreksi pendapatan</span>
            <span className={cn("font-semibold tabular-nums", koreksi.nominal < 0 ? "text-red-400" : "text-green-400")}>{formatSelisih(koreksi.nominal)}</span>
          </div>
        ))}
        {item.koreksi.length > 0 && (
          <div className="flex items-center justify-between">
            <span className="text-mist-500">Hasil bersih sekarang</span>
            <span className={cn("font-semibold tabular-nums", sekarang > 0 ? "text-green-400" : "text-red-400")}>{formatRupiah(sekarang)}</span>
          </div>
        )}
      </div>
      <button type="button" className="mt-3 h-11 w-full rounded-xl text-sm font-semibold text-amber-300 hover:bg-white/5" onClick={onKoreksi}>
        Koreksi
      </button>
    </Card>
  )
}

function KartuPengeluaran({ item, onKoreksi }: { item: TransaksiPengeluaran; onKoreksi: () => void }) {
  const sekarang = item.total + jumlahKoreksi(item.koreksi)
  return (
    <Card className="px-4 py-3">
      <div className="flex items-start justify-between gap-3">
        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-red-300">Pengeluaran</p>
        <p className="text-xs text-mist-500">{formatWaktu(item.created_at)}</p>
      </div>
      <ul className="mt-1 divide-y divide-white/5">
        {item.baris.map((baris) => (
          <li key={baris.id} className="flex items-center justify-between gap-3 py-2">
            <span className="min-w-0 truncate font-medium">{baris.nama}</span>
            <span className="shrink-0 text-sm font-semibold tabular-nums text-red-400">{formatRupiah(baris.nominal)}</span>
          </li>
        ))}
      </ul>
      <div className="space-y-1 border-t border-white/5 pt-2 text-sm">
        <div className="flex items-center justify-between">
          <span className="text-mist-500">Total</span>
          <span className="font-semibold tabular-nums text-red-400">{formatRupiah(item.total)}</span>
        </div>
        {item.koreksi.map((koreksi) => (
          <div key={koreksi.id} className="flex items-center justify-between">
            <span className="text-mist-500">Koreksi beban</span>
            <span className={cn("font-semibold tabular-nums", koreksi.nominal > 0 ? "text-red-400" : "text-green-400")}>{formatSelisih(koreksi.nominal)}</span>
          </div>
        ))}
        {item.koreksi.length > 0 && (
          <div className="flex items-center justify-between">
            <span className="text-mist-500">Total sekarang</span>
            <span className="font-semibold tabular-nums text-red-400">{formatRupiah(sekarang)}</span>
          </div>
        )}
      </div>
      <button type="button" className="mt-3 h-11 w-full rounded-xl text-sm font-semibold text-amber-300 hover:bg-white/5" onClick={onKoreksi}>
        Koreksi
      </button>
    </Card>
  )
}

function KartuKoreksi({ jenis, nominal, waktu, asal }: { jenis: "pendapatan" | "beban"; nominal: number; waktu: string; asal: string }) {
  const pendapatan = jenis === "pendapatan"
  return (
    <Card className="px-4 py-3">
      <div className="flex items-start justify-between gap-3">
        <p className={cn("text-xs font-semibold uppercase tracking-[0.14em]", pendapatan ? "text-green-400" : "text-red-300")}>
          {pendapatan ? "Koreksi pendapatan" : "Koreksi beban"}
        </p>
        <p className="text-xs text-mist-500">{formatWaktu(waktu)}</p>
      </div>
      <p className="mt-2 text-sm text-mist-500">Terhadap {pendapatan ? "pesanan" : "pengeluaran"} {formatWaktu(asal)}</p>
      <p className={cn("mt-1 text-base font-semibold tabular-nums", (pendapatan ? nominal < 0 : nominal > 0) ? "text-red-400" : "text-green-400")}>{formatSelisih(nominal)}</p>
    </Card>
  )
}

function SheetKoreksi({ sasaran, onClose }: { sasaran: SasaranKoreksi; onClose: () => void }) {
  const toast = useToast()
  const qc = useQueryClient()
  const [benar, setBenar] = useState(sasaran.tercatat)
  const selisih = benar - sasaran.tercatat
  const pendapatan = sasaran.jenis === "pendapatan"
  const simpan = useMutation({
    mutationFn: (nilai: number) => (pendapatan ? koreksiPendapatan(sasaran.transaksiId, nilai) : koreksiBeban(sasaran.transaksiId, nilai)),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: [pendapatan ? "transaksi-pesanan" : "riwayat-pengeluaran"] })
      toast("Koreksi dicatat.")
      onClose()
    },
    onError: (error) => toast(pesanError(error), "err"),
  })

  return (
    <Sheet title={pendapatan ? "Koreksi pendapatan" : "Koreksi beban"} onClose={onClose}>
      <div className="flex items-center justify-between text-sm">
        <span className="text-mist-500">{pendapatan ? "Hasil bersih sekarang" : "Total sekarang"}</span>
        <span className="font-semibold tabular-nums">{formatRupiah(sasaran.tercatat)}</span>
      </div>
      <label className="mt-4 block text-sm text-mist-300">
        {pendapatan ? "Hasil bersih yang benar" : "Total yang benar"}
        <div className="mt-1.5">
          <InputHarga nilai={benar} label={pendapatan ? "Hasil bersih yang benar" : "Total yang benar"} onUbah={setBenar} />
        </div>
      </label>
      <div className="mt-3 flex items-center justify-between text-sm">
        <span className="text-mist-500">Selisih</span>
        <span className={cn("font-semibold tabular-nums", selisih < 0 ? "text-red-400" : selisih > 0 ? "text-green-400" : "text-mist-300")}>{formatSelisih(selisih)}</span>
      </div>
      <div className="mt-5 flex gap-2">
        <Button type="button" variant="ghost" className="min-w-0 flex-1" disabled={simpan.isPending} onClick={onClose}>
          Batal
        </Button>
        <Button type="button" className="min-w-0 flex-1" disabled={selisih === 0 || simpan.isPending} onClick={() => simpan.mutate(benar)}>
          {simpan.isPending ? "Menyimpan..." : "Catat koreksi"}
        </Button>
      </div>
    </Sheet>
  )
}

export function KartuRiwayat({ item }: { item: RiwayatItem }) {
  const asal = item.asal?.kode ?? item.dus_asal_kode
  const tujuan = item.tujuan?.kode ?? item.dus_tujuan_kode
  const jumlah = item.jenis === "koreksi" ? `${item.jumlah > 0 ? "+" : ""}${formatAngka(item.jumlah)} pcs` : `${formatAngka(item.jumlah)} pcs`

  return (
    <Card className="px-4 py-3">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className={`text-xs font-semibold uppercase tracking-[0.14em] ${warna[item.jenis]}`}>{label[item.jenis]}</p>
          <p className="mt-1 truncate font-semibold">
            <NamaRiwayat item={item} />
          </p>
          <p className="mt-1 text-sm text-mist-300">{kalimatLokasi(item.jenis, asal, tujuan)}</p>
          {item.keterangan && <p className="mt-1 text-sm text-mist-500">{item.keterangan}</p>}
        </div>
        <div className="text-right">
          <p className="font-semibold tabular-nums">{jumlah}</p>
          <p className="mt-1 text-xs text-mist-500">{formatWaktu(item.created_at)}</p>
          <p className="mt-0.5 max-w-[9rem] truncate text-xs text-mist-500" title={item.pengguna_email ?? undefined}>
            {item.pengguna_nama || item.pengguna_email || "Sebelum login"}
          </p>
        </div>
      </div>
      {(item.asal || item.tujuan || item.barang) && (
        <div className="mt-2 flex flex-wrap gap-3 text-xs font-semibold text-amber-300">
          {item.barang && <Link to={`/barang/${item.barang.id}`}>Lihat barang</Link>}
          {item.asal && (
            <Link to={`/dus/${item.asal.id}`}>{item.tujuan && item.tujuan.id !== item.asal.id ? "Lihat dus asal" : "Lihat dus"}</Link>
          )}
          {item.tujuan && item.tujuan.id !== item.asal?.id && (
            <Link to={`/dus/${item.tujuan.id}`}>{item.asal ? "Lihat dus tujuan" : "Lihat dus"}</Link>
          )}
        </div>
      )}
    </Card>
  )
}

const awalanJenis: Array<{ label: string; jenis: JenisBarang }> = [
  { label: "Kotak makan", jenis: "kotak" },
  { label: "Botol minum", jenis: "botol" },
  { label: "Tas", jenis: "tas" },
]

function NamaRiwayat({ item }: { item: RiwayatItem }) {
  if (item.barang) {
    return (
      <>
        <Badge tone={item.barang.jenis}>{labelJenis(item.barang.jenis)}</Badge>
        {" · "}
        {item.barang.model}
        {" · "}
        <LabelWarna nama={item.barang.warna} />
      </>
    )
  }
  const teks = item.barang_label || item.barang_kode || "Barang"
  const cocok = awalanJenis.find((awal) => teks.startsWith(`${awal.label} · `))
  const sisa = cocok ? teks.slice(cocok.label.length + 3) : teks
  const potong = sisa.lastIndexOf(" · ")
  const nama = potong === -1 ? "" : sisa.slice(potong + 3)
  const punyaWarna = Boolean(nama && warnaTeks(nama))
  return (
    <>
      {cocok && (
        <>
          <Badge tone={cocok.jenis}>{labelJenis(cocok.jenis)}</Badge>
          {" · "}
        </>
      )}
      {punyaWarna ? (
        <>
          {sisa.slice(0, potong + 3)}
          <LabelWarna nama={nama} />
        </>
      ) : (
        sisa
      )}
    </>
  )
}

function kalimatLokasi(jenis: JenisRiwayat, asal: string | null, tujuan: string | null) {
  if (jenis === "pindah") return `${asal ?? "Dus asal"} → ${tujuan ?? "Dus tujuan"}`
  if (jenis === "masuk") return `Masuk ke ${tujuan ?? "dus"}`
  if (jenis === "keluar") return `Keluar dari ${asal ?? "dus"}`
  return `Di ${tujuan ?? asal ?? "dus"}`
}
