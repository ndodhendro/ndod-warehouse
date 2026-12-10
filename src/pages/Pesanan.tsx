import { useEffect, useMemo, useState } from "react"
import { Link } from "react-router-dom"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { ArrowRightLeft, ChevronDown, Percent, Plus, Receipt, Trash2 } from "lucide-react"
import { BalokRencana, type BarisIsi } from "../components/BalokRencana"
import { PanelPengeluaran } from "../components/PanelPengeluaran"
import { PopupBiayaEcommerce } from "../components/BiayaEcommerce"
import { FotoBarang } from "../components/FotoBarang"
import { LabelWarna } from "../components/LabelWarna"
import { PengaturJumlah } from "../components/PengaturJumlah"
import { InputHarga } from "../components/Harga"
import { PilihBarang } from "../components/PilihBarang"
import { SetupCard } from "../components/SetupCard"
import { Badge, Button, Card, ErrorBox, GulirTengah, Loading, PageHeader, Sheet, cn, useBatalkan, useConfirm, useToast } from "../components/ui"
import { catatPesanan } from "../lib/api"
import { barisSama, kunciKanal, pindahBaris, tambahBaris, useDrafPesanan, useTandaSelesai, type BarisPesanan } from "../lib/drafPesanan"
import { pesanError } from "../lib/errors"
import { bandingKode, dusDitumpuk, formatAngka, formatPersen, formatRupiah, hitungBiaya, labelJenis } from "../lib/format"
import { kelasTeksJenis } from "../lib/warna"
import { useBarangList, useDusList, useEcommerce, useStokDus, useSusunan } from "../lib/queries"
import { rencanaAmbil, type LetakDus } from "../lib/rencanaAmbil"
import { useSesi } from "../lib/sesi"
import { supabaseConfigured } from "../lib/supabase"

function kunciBagian(kanalId: string) {
  return kanalId === "tanpa" ? "tanpa" : `toko:${kanalId}`
}

function bacaBagianDibuka() {
  try {
    const mentah = sessionStorage.getItem("ndod-bagian-pesanan")
    if (!mentah) return []
    const nilai: unknown = JSON.parse(mentah)
    if (!Array.isArray(nilai)) return []
    const hasil: string[] = []
    const ada = new Set<string>()
    for (const item of nilai) {
      if (typeof item !== "string") continue
      const id = item.trim()
      if (id.length < 1 || id.length > 80 || ada.has(id)) continue
      ada.add(id)
      hasil.push(id)
    }
    return hasil
  } catch {
    return []
  }
}

function keGrid(data: { baris: number; urutan: number; dusId: string[] }[]) {
  if (data.length === 0) return []
  const panjang = Math.max(...data.map((item) => item.baris))
  const lebar = Math.max(...data.map((item) => item.urutan))
  const grid = Array.from({ length: panjang }, () => Array.from({ length: lebar }, () => [] as string[]))
  for (const item of data) {
    const baris = grid[item.baris - 1]
    if (baris) baris[item.urutan - 1] = item.dusId
  }
  return grid
}

export function HalamanTransaksi() {
  const siap = supabaseConfigured()
  const barang = useBarangList()
  const dus = useDusList()
  const stok = useStokDus()
  const susunan = useSusunan()
  const toast = useToast()
  const confirm = useConfirm()
  const batalkan = useBatalkan()
  const qc = useQueryClient()
  const sesi = useSesi()
  const ecommerce = useEcommerce()
  const [bukaBiaya, setBukaBiaya] = useState(false)
  const [bagianTertutup, setBagianTertutup] = useState<ReadonlySet<string>>(() => new Set())
  const [gulirKe, setGulirKe] = useState<string | null>(null)
  const [lokasiTertutup, setLokasiTertutup] = useState<ReadonlySet<string>>(() => new Set())
  const [rinciDibuka, setRinciDibuka] = useState<ReadonlySet<string>>(() => new Set())
  const [bagian, setBagian] = useState<"pesanan" | "pengeluaran">(() => {
    try {
      return sessionStorage.getItem("ndod-transaksi-bagian") === "pengeluaran" ? "pengeluaran" : "pesanan"
    } catch {
      return "pesanan"
    }
  })
  const [kanalDipilih, setKanalDipilih] = useState("")
  const [bagianDibuka, setBagianDibuka] = useState<string[]>(bacaBagianDibuka)
  const [sumberPindah, setSumberPindah] = useState<BarisPesanan | null>(null)
  const [baris, setBaris] = useDrafPesanan(sesi.email ?? "")
  const [selesai, setSelesai] = useTandaSelesai(sesi.email ?? "")

  const petaBarang = useMemo(() => new Map((barang.data ?? []).map((item) => [item.id, item])), [barang.data])
  const petaEcommerce = useMemo(() => new Map((ecommerce.data ?? []).map((item) => [item.id, item])), [ecommerce.data])
  const pilihanKanal = useMemo(() => {
    const daftar = (ecommerce.data ?? []).map((item) => ({ id: item.id, label: `${item.nama} · ${formatPersen(item.persen)}` }))
    daftar.push({ id: "tanpa", label: `Other · ${formatPersen(0)}` })
    return daftar
  }, [ecommerce.data])
  const kelompok = useMemo(() => {
    const toko = new Map<string, BarisPesanan[]>()
    const tanpa: BarisPesanan[] = []
    const kosong: BarisPesanan[] = []
    for (const item of baris) {
      if (item.ecommerceId && petaEcommerce.has(item.ecommerceId)) {
        const daftar = toko.get(item.ecommerceId) ?? []
        daftar.push(item)
        toko.set(item.ecommerceId, daftar)
      } else if (item.tanpaBiaya) tanpa.push(item)
      else kosong.push(item)
    }
    const dibuka = new Set(bagianDibuka)
    const hasil: { kunci: string; kanalId: string | null; judul: string; baris: BarisPesanan[] }[] = []
    for (const tokoItem of ecommerce.data ?? []) {
      const daftar = toko.get(tokoItem.id) ?? []
      if (daftar.length === 0 && !dibuka.has(tokoItem.id)) continue
      hasil.push({
        kunci: kunciBagian(tokoItem.id),
        kanalId: tokoItem.id,
        judul: `Daftar pesanan ${tokoItem.nama}`,
        baris: daftar,
      })
    }
    if (tanpa.length > 0 || dibuka.has("tanpa")) {
      hasil.push({ kunci: "tanpa", kanalId: "tanpa", judul: "Daftar pesanan Other", baris: tanpa })
    }
    if (kosong.length > 0) hasil.push({ kunci: "kosong", kanalId: null, judul: "Daftar pesanan belum dipilih", baris: kosong })
    return hasil
  }, [baris, ecommerce.data, petaEcommerce, bagianDibuka])
  const petaDus = useMemo(() => new Map((dus.data ?? []).map((item) => [item.id, item])), [dus.data])
  const kodeDus = useMemo(() => new Map([...petaDus].map(([id, item]) => [id, item.kode])), [petaDus])
  const letak = useMemo<LetakDus[]>(() => {
    const hasil: LetakDus[] = []
    const ada = new Set<string>()
    for (const kolom of susunan.data ?? []) {
      kolom.dusId.forEach((dusId, tingkat) => {
        const data = petaDus.get(dusId)
        hasil.push({ dusId, kode: data?.kode ?? dusId, lokasi: kolom.lokasi, baris: kolom.baris, kolom: kolom.urutan, tingkat: tingkat + 1 })
        ada.add(dusId)
      })
    }
    for (const item of stok.data ?? []) {
      if (ada.has(item.dusId)) continue
      hasil.push({ dusId: item.dusId, kode: item.kode, lokasi: petaDus.get(item.dusId)?.lokasi ?? null, baris: null, kolom: null, tingkat: null })
      ada.add(item.dusId)
    }
    return hasil
  }, [susunan.data, stok.data, petaDus])

  const rencana = useMemo(
    () => rencanaAmbil(baris, letak, stok.data ?? []),
    [baris, letak, stok.data],
  )
  const kanvas = useMemo(() => {
    const peta = new Map(letak.map((item) => [item.dusId, item]))
    const nama = new Set<string>()
    for (const item of rencana.baris) {
      const posisi = peta.get(item.dusId)
      if (posisi?.lokasi && posisi.baris !== null) nama.add(posisi.lokasi)
    }
    return [...nama].sort(bandingKode).flatMap((lokasi) => {
      const grid = keGrid((susunan.data ?? []).filter((kolom) => kolom.lokasi === lokasi))
      const idSusunan = new Set(grid.flat(2))
      const sorot = new Set<string>()
      const isi = new Map<string, BarisIsi[]>()
      for (const item of rencana.baris) {
        if (!idSusunan.has(item.dusId)) continue
        sorot.add(item.dusId)
        const data = petaBarang.get(item.barangId)
        if (!data) continue
        const daftar = isi.get(item.dusId) ?? []
        daftar.push({ jenis: data.jenis, model: data.model, warna: data.warna, jumlah: `${formatAngka(item.jumlah)} pcs` })
        isi.set(item.dusId, daftar)
      }
      if (sorot.size === 0) return []
      return [{ lokasi, grid, sorot, isi }]
    })
  }, [rencana.baris, letak, susunan.data, petaBarang])
  const idKanvas = useMemo(() => {
    const hasil = new Set<string>()
    for (const item of kanvas) item.sorot.forEach((id) => hasil.add(id))
    return hasil
  }, [kanvas])
  const idSelesai = useMemo(() => new Set(selesai), [selesai])
  const diLuar = rencana.baris.filter((item) => !idKanvas.has(item.dusId))

  const kurang = rencana.kurang.flatMap((item) => {
    const data = petaBarang.get(item.barangId)
    return data ? [{ ...item, barang: data }] : []
  })
  const ringkas = useMemo(() => {
    let totalPcs = 0
    let totalHarga = 0
    let totalBiaya = 0
    let adaBiaya = false
    for (const item of baris) {
      const data = petaBarang.get(item.barangId)
      const harga = item.harga ?? data?.harga ?? 0
      const toko = item.ecommerceId ? petaEcommerce.get(item.ecommerceId) : undefined
      totalPcs += item.jumlah
      totalHarga += harga * item.jumlah
      if (toko) {
        adaBiaya = true
        totalBiaya += hitungBiaya(harga, item.jumlah, toko.persen)
      }
    }
    return { totalPcs, totalHarga, totalBiaya, adaBiaya, bersih: totalHarga - totalBiaya }
  }, [baris, petaBarang, petaEcommerce])

  const simpan = useMutation({
    mutationFn: (input: {
      stok: { dusId: string; barangId: string; jumlah: number }[]
      baris: { nama: string; kanal: string; jumlah: number; harga: number; biaya: number }[]
    }) => catatPesanan(input.stok, input.baris),
    onSuccess: async () => {
      await qc.invalidateQueries()
      setBaris([])
      setBagianDibuka([])
      toast("Stok dikurangi.")
    },
    onError: (error) => toast(pesanError(error), "err"),
  })

  function tambah(id: string | null, kanalId: string) {
    if (!id) return
    const kanal = kanalId === "tanpa" ? { tanpaBiaya: true } : { ecommerceId: kanalId }
    setBaris((sekarang) => tambahBaris(sekarang, id, kanal))
    const kunci = kunciBagian(kanalId)
    setBagianTertutup((sekarang) => {
      if (!sekarang.has(kunci)) return sekarang
      const berikut = new Set(sekarang)
      berikut.delete(kunci)
      return berikut
    })
  }

  function tambahBagian() {
    if (!kanalDipilih) {
      toast("Pilih e-commerce dulu.")
      return
    }
    setBagianDibuka((sekarang) => (sekarang.includes(kanalDipilih) ? sekarang : [...sekarang, kanalDipilih]))
    bukaBagian(kunciBagian(kanalDipilih))
    setKanalDipilih("")
  }

  async function hapusBaris(sumber: BarisPesanan, nama: string) {
    const boleh = await confirm({
      title: "Hapus dari pesanan?",
      body: `${nama} akan dikeluarkan dari daftar pesanan.`,
      confirmLabel: "Hapus",
      danger: true,
    })
    if (boleh) setBaris((sekarang) => sekarang.filter((barisItem) => !barisSama(barisItem, sumber)))
  }

  function belumDipilih(item: BarisPesanan) {
    if (item.ecommerceId && petaEcommerce.has(item.ecommerceId)) return false
    if (item.tanpaBiaya) return false
    return true
  }

  async function kurangi() {
    const isi = rencana.baris
      .map((item) => {
        const data = petaBarang.get(item.barangId)
        const nama = data ? `${data.model} ${data.warna}` : "barang"
        return `${item.kode}, ${nama}, ${formatAngka(item.jumlah)} pcs`
      })
      .join("\n")
    const totalAmbil = rencana.baris.reduce((jumlah, item) => jumlah + item.jumlah, 0)
    const catatan = baris.some((item) => belumDipilih(item)) ? "\n\nAda barang yang belum dipilih e-commerce-nya." : ""
    const boleh = await confirm({ title: "Kurangi stok?", body: `${isi}\n\nTotal ${formatAngka(totalAmbil)} pcs${catatan}`, confirmLabel: "Submit" })
    if (!boleh) return
    simpan.mutate({
      stok: rencana.baris.map((item) => ({ dusId: item.dusId, barangId: item.barangId, jumlah: item.jumlah })),
      baris: baris.map((item) => {
        const data = petaBarang.get(item.barangId)
        const harga = item.harga ?? data?.harga ?? 0
        const toko = item.ecommerceId ? petaEcommerce.get(item.ecommerceId) : undefined
        const nama = data ? `${data.model} ${data.warna}`.trim() : "Barang"
        return {
          nama: nama || "Barang",
          kanal: toko ? toko.nama : item.tanpaBiaya ? "Other" : "Belum dipilih",
          jumlah: item.jumlah,
          harga,
          biaya: toko ? hitungBiaya(harga, item.jumlah, toko.persen) : 0,
        }
      }),
    })
  }

  const memuat = siap && (barang.isLoading || dus.isLoading || stok.isLoading || susunan.isLoading || (ecommerce.isLoading && !ecommerce.isFetched))
  const galat = barang.error ?? dus.error ?? stok.error ?? susunan.error

  useEffect(() => {
    try {
      sessionStorage.setItem("ndod-transaksi-bagian", bagian)
    } catch {
      // Sesi privat: pilihan tetap di memori selama aplikasi terbuka.
    }
  }, [bagian])

  useEffect(() => {
    try {
      if (bagianDibuka.length > 0) sessionStorage.setItem("ndod-bagian-pesanan", JSON.stringify(bagianDibuka))
      else sessionStorage.removeItem("ndod-bagian-pesanan")
      sessionStorage.removeItem("ndod-kanal-pesanan")
    } catch {
      // Sesi privat: daftar bagian tetap di memori selama aplikasi terbuka.
    }
  }, [bagianDibuka])

  useEffect(() => {
    if (!gulirKe) return
    document.getElementById(`daftar-${gulirKe}`)?.scrollIntoView({ block: "nearest" })
    setGulirKe(null)
  }, [gulirKe])

  useEffect(() => {
    if (!ecommerce.data) return
    const ada = new Set(ecommerce.data.map((item) => item.id))
    const dariBaris: string[] = []
    const sudah = new Set<string>()
    for (const item of baris) {
      const id = item.ecommerceId && ada.has(item.ecommerceId) ? item.ecommerceId : item.tanpaBiaya ? "tanpa" : null
      if (!id || sudah.has(id)) continue
      sudah.add(id)
      dariBaris.push(id)
    }
    setBagianDibuka((sekarang) => {
      const berikut = sekarang.filter((id) => id === "tanpa" || ada.has(id))
      for (const id of dariBaris) {
        if (!berikut.includes(id)) berikut.push(id)
      }
      if (berikut.length === sekarang.length && berikut.every((id, indeks) => id === sekarang[indeks])) return sekarang
      return berikut
    })
  }, [ecommerce.data, baris])

  useEffect(() => {
    if (!kanalDipilih || kanalDipilih === "tanpa" || !ecommerce.data) return
    if (!ecommerce.data.some((item) => item.id === kanalDipilih)) setKanalDipilih("")
  }, [ecommerce.data, kanalDipilih])

  useEffect(() => {
    if (!siap || memuat) return
    setSelesai((sekarang) => {
      const berikut = sekarang.filter((id) => idKanvas.has(id))
      return berikut.length === sekarang.length ? sekarang : berikut
    })
  }, [siap, memuat, idKanvas, setSelesai])

  useEffect(() => {
    const daftar = ecommerce.data
    if (!daftar) return
    const ada = new Set(daftar.map((item) => item.id))
    setBaris((sekarang) => {
      if (!sekarang.some((item) => item.ecommerceId && !ada.has(item.ecommerceId))) return sekarang
      return sekarang.map((item) => {
        if (!item.ecommerceId || ada.has(item.ecommerceId)) return item
        return {
          barangId: item.barangId,
          jumlah: item.jumlah,
          ...(item.harga === undefined ? {} : { harga: item.harga }),
          ...(item.tanpaBiaya ? { tanpaBiaya: true } : {}),
        }
      })
    })
  }, [ecommerce.data, setBaris])

  function bukaBagian(kunci: string) {
    setBagianTertutup((sekarang) => {
      if (!sekarang.has(kunci)) return sekarang
      const berikut = new Set(sekarang)
      berikut.delete(kunci)
      return berikut
    })
    setGulirKe(kunci)
  }

  function ubahBagian(kunci: string) {
    setBagianTertutup((sekarang) => {
      const berikut = new Set(sekarang)
      if (berikut.has(kunci)) berikut.delete(kunci)
      else berikut.add(kunci)
      return berikut
    })
  }

  function ubahRinci(kunci: string) {
    setRinciDibuka((sekarang) => {
      const berikut = new Set(sekarang)
      if (berikut.has(kunci)) berikut.delete(kunci)
      else berikut.add(kunci)
      return berikut
    })
  }

  function ubahLokasi(lokasi: string) {
    setLokasiTertutup((sekarang) => {
      const berikut = new Set(sekarang)
      if (berikut.has(lokasi)) berikut.delete(lokasi)
      else berikut.add(lokasi)
      return berikut
    })
  }

  function ubahSelesai(id: string) {
    if (!idKanvas.has(id)) return
    setSelesai((sekarang) => (sekarang.includes(id) ? sekarang.filter((item) => item !== id) : [...sekarang, id]))
  }
  const barisPindah = sumberPindah ? baris.find((item) => barisSama(item, sumberPindah)) : undefined
  const tujuanPindah = barisPindah
    ? pilihanKanal.filter((pilihan) => kunciBagian(pilihan.id) !== kunciKanal(barisPindah))
    : []
  const adaBelumKanal = baris.some((item) => belumDipilih(item))
  const tanpaTingkat = rencana.baris.some((item) => {
    const posisi = letak.find((barisLetak) => barisLetak.dusId === item.dusId)
    return Boolean(posisi && posisi.baris === null && dusDitumpuk(posisi.kode))
  })

  return (
    <div className="min-w-0">
      <PageHeader
        icon={Receipt}
        title="Transaksi"
        subtitle=""
        action={
          siap ? (
            <div className="flex min-h-11 shrink-0 items-center">
              {bagian === "pesanan" && (
                <Button type="button" className="shrink-0 px-3" aria-haspopup="dialog" onClick={() => setBukaBiaya(true)}>
                  <Percent size={18} />
                  E-commerce
                </Button>
              )}
            </div>
          ) : undefined
        }
      />
      {!siap ? (
        <SetupCard />
      ) : (
        <>
          <div className="mb-4 grid grid-cols-2 gap-1 rounded-2xl border border-white/10 bg-ink-900/80 p-1" role="tablist" aria-label="Jenis transaksi">
            {(["pesanan", "pengeluaran"] as const).map((item) => {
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
                  {item === "pesanan" ? "Pesanan" : "Pengeluaran"}
                </button>
              )
            })}
          </div>
          {bagian === "pengeluaran" ? (
            <PanelPengeluaran />
          ) : memuat ? (
            <Loading letak="baris" />
          ) : galat ? (
            <ErrorBox error={galat} />
          ) : (
        <>
          <div className="mb-4">
            <label htmlFor="kanal-pesanan" className="mb-1.5 block text-sm text-mist-300">E-commerce</label>
            <div className="flex gap-2">
              <select
                id="kanal-pesanan"
                className="field min-w-0 flex-1"
                value={kanalDipilih}
                onChange={(event) => setKanalDipilih(event.target.value)}
              >
                <option value="">Pilih e-commerce</option>
                {pilihanKanal.map((pilihan) => (
                  <option key={pilihan.id} value={pilihan.id}>
                    {pilihan.label}
                  </option>
                ))}
              </select>
              <Button type="button" className="shrink-0 px-3" disabled={!kanalDipilih} onClick={tambahBagian}>
                <Plus size={18} />
                Tambah
              </Button>
            </div>
            {kelompok.length === 0 && <p className="mt-1.5 text-xs text-mist-500">Pilih e-commerce, lalu tambah daftar pesanan.</p>}
          </div>
          {kelompok.map((grup) => {
            const terbuka = !bagianTertutup.has(grup.kunci)
            const kanalId = grup.kanalId
            let pcs = 0
            let bersih = 0
            for (const item of grup.baris) {
              const data = petaBarang.get(item.barangId)
              const harga = item.harga ?? data?.harga ?? 0
              const toko = item.ecommerceId ? petaEcommerce.get(item.ecommerceId) : undefined
              pcs += item.jumlah
              bersih += harga * item.jumlah - (toko ? hitungBiaya(harga, item.jumlah, toko.persen) : 0)
            }
            const ringkasBagian = grup.baris.length > 0 ? `${formatAngka(pcs)} pcs · ${formatRupiah(bersih)}` : "Belum ada barang"
            const isi = grup.baris.map((item) => {
                      const data = petaBarang.get(item.barangId)
                      if (!data) return null
                      const harga = item.harga ?? data.harga
                      const toko = item.ecommerceId ? petaEcommerce.get(item.ecommerceId) : undefined
                      const biayaKanal = toko ? hitungBiaya(harga, item.jumlah, toko.persen) : 0
                      const selisih = (data.harga - harga) * item.jumlah
                      const bersihItem = harga * item.jumlah - biayaKanal
                      const bisaPindah = pilihanKanal.some((pilihan) => kunciBagian(pilihan.id) !== kunciKanal(item))
                      const kunciBaris = `${item.barangId}:${grup.kunci}`
                      const rinciTerbuka = rinciDibuka.has(kunciBaris)
                      const idRinci = `rinci-${kunciBaris}`.replace(/[^A-Za-z0-9_-]/g, "-")
                      return (
                        <div key={kunciBaris} data-baris className="border-b border-white/5 px-2 py-2 md:px-4 md:py-3">
                          <div className="flex items-center gap-1 md:gap-3">
                            <FotoBarang kecil={data.foto_kecil_url} penuh={data.foto_url} nama={data.model} jenis={data.jenis} />
                            <button
                              type="button"
                              className="min-w-[5.5rem] flex-1 text-left"
                              aria-expanded={rinciTerbuka}
                              aria-controls={idRinci}
                              onClick={() => ubahRinci(kunciBaris)}
                            >
                              <Badge tone={data.jenis}>{labelJenis(data.jenis)}</Badge>
                              <span className="mt-1 block truncate font-semibold">{data.model}</span>
                              <span className="flex items-center gap-1">
                                <LabelWarna nama={data.warna} className="min-w-0 flex-1 truncate text-sm text-mist-500" />
                                <ChevronDown size={16} className={cn("shrink-0 text-mist-400", rinciTerbuka && "rotate-180")} />
                              </span>
                            </button>
                            <div className="grid min-w-0 shrink grid-cols-[minmax(0,auto)_auto] items-center gap-x-0.5 gap-y-1">
                              <div className="col-span-2 min-w-0">
                                <InputHarga
                                  kecil
                                  rapat
                                  nilai={harga}
                                  label={`Harga satuan ${data.model}`}
                                  className="text-green-400"
                                  onUbah={(berikutnya) => setBaris((sekarang) => sekarang.map((barisItem) => (barisSama(barisItem, item) ? { ...barisItem, harga: berikutnya } : barisItem)))}
                                />
                              </div>
                              <PengaturJumlah kecil rapat nilai={item.jumlah} min={1} max={100000} onUbah={(jumlah) => setBaris((sekarang) => sekarang.map((barisItem) => (barisSama(barisItem, item) ? { ...barisItem, jumlah } : barisItem)))} label={data.model} />
                              <div className="flex items-center">
                                {bisaPindah && (
                                  <button type="button" className="grid h-8 w-8 place-items-center text-amber-400" aria-label={`Pindah ${data.model}`} onClick={() => setSumberPindah(item)}>
                                    <ArrowRightLeft className="size-4" />
                                  </button>
                                )}
                                <button type="button" className="grid h-8 w-8 place-items-center text-amber-400" aria-label={`Hapus ${data.model}`} onClick={() => void hapusBaris(item, `${data.model} ${data.warna}`)}>
                                  <Trash2 className="size-4" />
                                </button>
                              </div>
                            </div>
                          </div>
                          {rinciTerbuka && (
                            <div id={idRinci} className="mt-2 grid gap-2 border-t border-white/5 pt-2">
                              <div className="flex items-baseline justify-between gap-2">
                                <span className="text-xs text-mist-500">Harga normal</span>
                                <span className="text-sm font-semibold tabular-nums text-mist-300">{formatRupiah(data.harga)}</span>
                              </div>
                              {selisih > 0 && (
                                <div className="flex items-baseline justify-between gap-2">
                                  <span className="text-xs text-mist-500">Diskon</span>
                                  <span className="text-sm font-semibold tabular-nums text-red-400">{formatRupiah(selisih)}</span>
                                </div>
                              )}
                              {selisih < 0 && (
                                <div className="flex items-baseline justify-between gap-2">
                                  <span className="text-xs text-mist-500">Tuslah</span>
                                  <span className="text-sm font-semibold tabular-nums text-green-400">{formatRupiah(-selisih)}</span>
                                </div>
                              )}
                              <div className="flex items-baseline justify-between gap-2">
                                <span className="text-xs text-mist-500">{toko ? `Biaya ${formatPersen(toko.persen)}` : "Biaya"}</span>
                                <span className={cn("text-sm font-semibold tabular-nums", toko ? "text-amber-300" : "text-mist-500")}>
                                  {toko ? formatRupiah(biayaKanal) : "—"}
                                </span>
                              </div>
                              <div className="flex items-baseline justify-between gap-2">
                                <span className="text-xs text-mist-500">Harga bersih</span>
                                <span className={cn("text-sm font-semibold tabular-nums", bersihItem > 0 ? "text-green-400" : "text-red-400")}>{formatRupiah(bersihItem)}</span>
                              </div>
                            </div>
                          )}
                        </div>
                      )
                    })
            return (
              <Card key={grup.kunci} className="mt-4">
                <header className={terbuka ? "border-b border-white/5" : undefined}>
                  <button
                    type="button"
                    id={`daftar-${grup.kunci}`}
                    className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left"
                    aria-expanded={terbuka}
                    onClick={() => ubahBagian(grup.kunci)}
                  >
                    <span className="min-w-0">
                      <span className={cn("block truncate font-semibold", grup.kunci === "kosong" && "text-amber-300")}>{grup.judul}</span>
                      <span className="mt-0.5 block truncate text-xs text-mist-400">{ringkasBagian}</span>
                    </span>
                    <ChevronDown size={18} className={cn("shrink-0 text-mist-400", terbuka && "rotate-180")} />
                  </button>
                </header>
                {terbuka && (
                  <>
                    {kanalId && (
                      <div className={cn("px-4 py-3", grup.baris.length > 0 && "border-b border-white/5")}>
                        <PilihBarang
                          katalog={barang.data ?? []}
                          memuat={barang.isLoading}
                          dipilih={null}
                          onPilih={(id) => tambah(id, kanalId)}
                          maksTampil={5}
                          lepasFokus
                        />
                      </div>
                    )}
                    {grup.baris.length === 0 ? (
                      <p className="px-4 pb-3 text-sm text-mist-500">Belum ada barang di daftar ini.</p>
                    ) : (
                      isi
                    )}
                  </>
                )}
              </Card>
            )
          })}
          {baris.length > 0 && (
            <Card className="mt-4">
              <div className="space-y-1 px-2 py-2 text-sm md:px-4 md:py-3">
                <div className="flex items-center justify-between">
                  <span className="text-mist-500">Total</span>
                  <span className="font-semibold">{formatAngka(ringkas.totalPcs)} pcs</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-mist-500">Nilai penjualan</span>
                  <span className="text-base font-semibold tabular-nums text-green-400">{formatRupiah(ringkas.totalHarga)}</span>
                </div>
                {adaBelumKanal && <p className="text-amber-300">Ada barang yang belum dipilih e-commerce-nya.</p>}
                {ringkas.adaBiaya && (
                  <div className="flex items-center justify-between">
                    <span className="text-mist-500">Biaya e-commerce</span>
                    <span className="font-semibold tabular-nums text-amber-300">{formatRupiah(ringkas.totalBiaya)}</span>
                  </div>
                )}
                <div className="flex items-center justify-between">
                  <span className="text-mist-500">Hasil bersih</span>
                  <span className={cn("text-base font-semibold tabular-nums", ringkas.bersih > 0 ? "text-green-400" : "text-red-400")}>{formatRupiah(ringkas.bersih)}</span>
                </div>
              </div>
            </Card>
          )}
          {tanpaTingkat && baris.length > 0 && (
            <p className="mt-4 text-sm text-mist-500">
              Susunan belum diisi. Dus D dan BTL dihitung tanpa tingkat tumpukan.{" "}
              <Link to="/dus/susunan" className="text-amber-300">Isi susunan</Link>
            </p>
          )}
          {kanvas.map((item) => {
            const lokasiTerbuka = !lokasiTertutup.has(item.lokasi)
            return (
            <div key={item.lokasi} className="mt-4 max-w-full overflow-hidden rounded-2xl border border-white/10 bg-ink-900/80">
              <header className={lokasiTerbuka ? "border-b border-white/10" : undefined}>
                <button
                  type="button"
                  className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left"
                  aria-expanded={lokasiTerbuka}
                  onClick={() => ubahLokasi(item.lokasi)}
                >
                  <h2 className="font-semibold">Lokasi stok di {item.lokasi}</h2>
                  <ChevronDown size={18} className={cn("shrink-0 text-mist-400", lokasiTerbuka && "rotate-180")} />
                </button>
              </header>
              {lokasiTerbuka && (
              <GulirTengah className="overflow-x-auto py-4">
                <div className="flex w-max min-w-full justify-center px-3">
                  <BalokRencana grid={item.grid} kode={kodeDus} tampak={`Tampak depan ${item.lokasi}`} sorot={item.sorot} isi={item.isi} selesai={idSelesai} onSelesai={ubahSelesai} />
                </div>
              </GulirTengah>
              )}
            </div>
            )
          })}
          {diLuar.length > 0 && (
            <>
              {kanvas.length > 0 && <p className="mt-4 text-sm text-mist-500">Dus ini tidak ada di susunan.</p>}
              <Card className={kanvas.length > 0 ? "mt-2 divide-y divide-white/5" : "mt-4 divide-y divide-white/5"}>
                {diLuar.map((item) => {
                  const data = petaBarang.get(item.barangId)
                  const sumber = baris.find((barisItem) => barisItem.barangId === item.barangId)
                  const harga = sumber?.harga ?? data?.harga ?? 0
                  return (
                    <div key={`${item.dusId}-${item.barangId}`} className="px-4 py-3">
                      <span className="block font-semibold">{item.kode}</span>
                      <span className="text-sm text-mist-500">
                        {petaDus.get(item.dusId)?.lokasi ? <>{petaDus.get(item.dusId)?.lokasi} · </> : null}
                        {data ? (
                          <>
                            <span className={kelasTeksJenis[data.jenis]}>{labelJenis(data.jenis)}</span>
                            {` · ${data.model} · `}
                            <LabelWarna nama={data.warna} />
                            {" · "}
                          </>
                        ) : (
                          <>Barang · </>
                        )}
                        {formatAngka(item.jumlah)} pcs
                        {" · "}
                        <span className="font-semibold text-green-400">{formatRupiah(harga)}</span>
                      </span>
                    </div>
                  )
                })}
              </Card>
            </>
          )}
          {kurang.length > 0 && (
            <div className="mt-4 rounded-2xl border border-amber-400/50 bg-amber-500/15 px-4 py-3">
              {kurang.map((item) => (
                <p key={item.barangId} className="font-semibold text-amber-200">
                  {item.barang.model} {item.barang.warna} kurang {formatAngka(item.jumlah)} pcs
                </p>
              ))}
            </div>
          )}
          {(baris.length > 0 || bagianDibuka.length > 0) && (
          <div className="mt-6 flex gap-2">
            <Button type="button" variant="ghost" className="min-w-0 flex-1" disabled={simpan.isPending} onClick={() => void batalkan(() => {
              setBaris([])
              setBagianDibuka([])
            }, true)}>
              Batal
            </Button>
            <Button type="button" className="min-w-0 flex-1 whitespace-normal px-3 text-center leading-tight" disabled={rencana.baris.length === 0 || simpan.isPending} onClick={() => void kurangi()}>
              <span className="min-w-0">{simpan.isPending ? "Mengurangi..." : "Submit"}</span>
            </Button>
          </div>
          )}
        </>
          )}
        </>
      )}
      {bagian === "pesanan" && bukaBiaya && <PopupBiayaEcommerce onClose={() => setBukaBiaya(false)} />}
      {bagian === "pesanan" && barisPindah && tujuanPindah.length > 0 && (
        <Sheet title="Pindah ke" onClose={() => setSumberPindah(null)}>
          <div className="grid gap-2">
            {tujuanPindah.map((pilihan) => (
              <button
                key={pilihan.id}
                type="button"
                className="flex min-h-11 w-full items-center rounded-xl border border-white/10 bg-white/5 px-4 text-left text-sm font-semibold hover:bg-white/10"
                onClick={() => {
                  const kanal = pilihan.id === "tanpa" ? { tanpaBiaya: true } : { ecommerceId: pilihan.id }
                  setBaris((sekarang) => pindahBaris(sekarang, barisPindah, kanal))
                  bukaBagian(kunciBagian(pilihan.id))
                  setSumberPindah(null)
                }}
              >
                {pilihan.label}
              </button>
            ))}
          </div>
        </Sheet>
      )}
    </div>
  )
}
