import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { Link } from "react-router-dom"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { ChevronDown, ClipboardList, Percent, Trash2 } from "lucide-react"
import { BalokRencana, type BarisIsi } from "../components/BalokRencana"
import { PopupBiayaEcommerce } from "../components/BiayaEcommerce"
import { FotoBarang } from "../components/FotoBarang"
import { LabelWarna } from "../components/LabelWarna"
import { PengaturJumlah } from "../components/PengaturJumlah"
import { InputHarga } from "../components/Harga"
import { PilihBarang } from "../components/PilihBarang"
import { SetupCard } from "../components/SetupCard"
import { Badge, Button, Card, ErrorBox, GulirTengah, Loading, PageHeader, cn, useBatalkan, useConfirm, useToast } from "../components/ui"
import { keluarkanPesanan } from "../lib/api"
import { useDrafPesanan, useTandaSelesai } from "../lib/drafPesanan"
import { pesanError } from "../lib/errors"
import { bandingKode, dusDitumpuk, formatAngka, formatPersen, formatRupiah, hitungBiaya, labelJenis } from "../lib/format"
import { kelasTeksJenis } from "../lib/warna"
import { useBarangList, useDusList, useEcommerce, useStokDus, useSusunan } from "../lib/queries"
import { rencanaAmbil, type LetakDus } from "../lib/rencanaAmbil"
import { useSesi } from "../lib/sesi"
import { supabaseConfigured } from "../lib/supabase"

function jarakRoda(event: WheelEvent) {
  if (event.deltaMode === 1) return event.deltaY * 16
  if (event.deltaMode === 2) return event.deltaY * window.innerHeight
  return event.deltaY
}

function gulirNenek(asal: HTMLElement, jarak: number) {
  let node = asal.parentElement
  while (node) {
    const gaya = getComputedStyle(node)
    if (/(auto|scroll)/.test(gaya.overflowY) && node.scrollHeight > node.clientHeight + 1) {
      const sebelum = node.scrollTop
      node.scrollTop += jarak
      return node.scrollTop - sebelum
    }
    node = node.parentElement
  }
  const sebelum = window.scrollY
  window.scrollBy(0, jarak)
  return window.scrollY - sebelum
}

function sambungRoda(event: WheelEvent) {
  if (event.ctrlKey || event.deltaY === 0) return
  const el = event.currentTarget
  if (!(el instanceof HTMLElement)) return
  const jarak = jarakRoda(event)
  const max = Math.max(0, el.scrollHeight - el.clientHeight)
  const sebelum = el.scrollTop
  const berikut = Math.min(max, Math.max(0, sebelum + jarak))
  const terpakai = berikut - sebelum
  if (terpakai !== 0) el.scrollTop = berikut
  const sisa = jarak - terpakai
  const pindahHalaman = sisa === 0 ? 0 : gulirNenek(el, sisa)
  if (terpakai !== 0 || pindahHalaman !== 0) event.preventDefault()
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

export function Pesanan() {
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
  const [baris, setBaris] = useDrafPesanan(sesi.email ?? "")
  const [selesai, setSelesai] = useTandaSelesai(sesi.email ?? "")
  const pengamatDaftar = useRef<ResizeObserver | null>(null)
  const simpulDaftar = useRef<HTMLDivElement | null>(null)
  const [maksTinggiDaftar, setMaksTinggiDaftar] = useState<number>()

  const pasangDaftar = useCallback((node: HTMLDivElement | null) => {
    simpulDaftar.current?.removeEventListener("wheel", sambungRoda)
    pengamatDaftar.current?.disconnect()
    pengamatDaftar.current = null
    simpulDaftar.current = node
    if (!node) return
    node.addEventListener("wheel", sambungRoda, { passive: false })

    const ukur = () => {
      const anak = [...node.children] as HTMLElement[]
      for (const el of anak) pengamat.observe(el)
      if (anak.length <= 5) {
        setMaksTinggiDaftar(undefined)
        return
      }
      const tinggi = Math.round(anak[5].getBoundingClientRect().top - anak[0].getBoundingClientRect().top)
      if (tinggi <= 0) return
      setMaksTinggiDaftar((sekarang) => (sekarang != null && Math.abs(sekarang - tinggi) <= 1 ? sekarang : tinggi))
    }

    const pengamat = new ResizeObserver(ukur)
    pengamat.observe(node)
    pengamatDaftar.current = pengamat
    ukur()
  }, [baris])

  const petaBarang = useMemo(() => new Map((barang.data ?? []).map((item) => [item.id, item])), [barang.data])
  const petaEcommerce = useMemo(() => new Map((ecommerce.data ?? []).map((item) => [item.id, item])), [ecommerce.data])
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
    return { totalPcs, totalHarga, totalBiaya, adaBiaya }
  }, [baris, petaBarang, petaEcommerce])

  const simpan = useMutation({
    mutationFn: () => keluarkanPesanan(rencana.baris.map((item) => ({ dusId: item.dusId, barangId: item.barangId, jumlah: item.jumlah }))),
    onSuccess: async () => {
      await qc.invalidateQueries()
      setBaris([])
      toast("Stok dikurangi.")
    },
    onError: (error) => toast(pesanError(error), "err"),
  })

  function tambah(id: string | null) {
    if (!id) return
    setBaris((sekarang) => {
      const ada = sekarang.find((barisItem) => barisItem.barangId === id)
      if (!ada) return [...sekarang, { barangId: id, jumlah: 1 }]
      return sekarang.map((barisItem) => (barisItem.barangId === id ? { ...barisItem, jumlah: barisItem.jumlah + 1 } : barisItem))
    })
  }

  async function hapusBaris(barangId: string, nama: string) {
    const boleh = await confirm({
      title: "Hapus dari pesanan?",
      body: `${nama} akan dikeluarkan dari daftar pesanan.`,
      confirmLabel: "Hapus",
      danger: true,
    })
    if (boleh) setBaris((sekarang) => sekarang.filter((barisItem) => barisItem.barangId !== barangId))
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
    const boleh = await confirm({ title: "Kurangi stok?", body: `${isi}\n\nTotal ${formatAngka(totalAmbil)} pcs`, confirmLabel: "Kurangi stok" })
    if (boleh) simpan.mutate()
  }

  const memuat = siap && (barang.isLoading || dus.isLoading || stok.isLoading || susunan.isLoading || (ecommerce.isLoading && !ecommerce.isFetched))
  const galat = barang.error ?? dus.error ?? stok.error ?? susunan.error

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
        }
      })
    })
  }, [ecommerce.data, setBaris])

  function ubahSelesai(id: string) {
    if (!idKanvas.has(id)) return
    setSelesai((sekarang) => (sekarang.includes(id) ? sekarang.filter((item) => item !== id) : [...sekarang, id]))
  }
  const tanpaTingkat = rencana.baris.some((item) => {
    const posisi = letak.find((barisLetak) => barisLetak.dusId === item.dusId)
    return Boolean(posisi && posisi.baris === null && dusDitumpuk(posisi.kode))
  })

  return (
    <div className="min-w-0">
      <PageHeader
        icon={ClipboardList}
        title="Pesanan"
        subtitle=""
        action={
          siap ? (
            <Button type="button" className="shrink-0 px-3" aria-haspopup="dialog" onClick={() => setBukaBiaya(true)}>
              <Percent size={18} />
              Biaya
            </Button>
          ) : undefined
        }
      />
      {!siap ? (
        <SetupCard />
      ) : memuat ? (
        <Loading letak="baris" />
      ) : galat ? (
        <ErrorBox error={galat} />
      ) : (
        <>
          <PilihBarang katalog={barang.data ?? []} memuat={barang.isLoading} dipilih={null} onPilih={tambah} maksTampil={5} />
          {baris.length > 0 && (
            <Card className="mt-4">
              <header className="border-b border-white/5 px-4 py-3">
                <h2 className="font-semibold">Daftar pesanan</h2>
              </header>
              <div
                ref={pasangDaftar}
                className={maksTinggiDaftar ? "divide-y divide-white/5 overflow-y-auto overscroll-y-auto" : "divide-y divide-white/5"}
                style={maksTinggiDaftar ? { maxHeight: maksTinggiDaftar } : undefined}
              >
                {baris.map((item) => {
                  const data = petaBarang.get(item.barangId)
                  if (!data) return null
                  const harga = item.harga ?? data.harga
                  const subtotal = harga * item.jumlah
                  const ecommerceId = item.ecommerceId && petaEcommerce.has(item.ecommerceId) ? item.ecommerceId : ""
                  const toko = ecommerceId ? petaEcommerce.get(ecommerceId) : undefined
                  const biaya = toko ? hitungBiaya(harga, item.jumlah, toko.persen) : 0
                  return (
                    <div key={item.barangId} className="px-2 py-2 md:px-4 md:py-3">
                      <div className="flex items-center gap-1 md:gap-3">
                        <FotoBarang kecil={data.foto_kecil_url} penuh={data.foto_url} nama={data.model} jenis={data.jenis} />
                        <span className="min-w-0 flex-1">
                          <Badge tone={data.jenis}>{labelJenis(data.jenis)}</Badge>
                          <span className="mt-1 block truncate font-semibold">{data.model}</span>
                          <LabelWarna nama={data.warna} className="block truncate text-sm text-mist-500" />
                        </span>
                        <PengaturJumlah kecil nilai={item.jumlah} min={1} max={100000} onUbah={(jumlah) => setBaris((sekarang) => sekarang.map((barisItem) => (barisItem.barangId === item.barangId ? { ...barisItem, jumlah } : barisItem)))} label={data.model} />
                        <button type="button" className="grid h-8 w-8 shrink-0 place-items-center text-amber-400 md:h-11 md:w-11" aria-label={`Hapus ${data.model}`} onClick={() => void hapusBaris(item.barangId, `${data.model} ${data.warna}`)}>
                          <Trash2 className="size-4 md:size-[18px]" />
                        </button>
                      </div>
                      <div className="mt-2 grid grid-cols-2 gap-2">
                        <label className="block min-w-0">
                          <span className="mb-1 block text-xs text-mist-500">Harga satuan</span>
                          <InputHarga
                            kecil
                            nilai={harga}
                            label={`Harga satuan ${data.model}`}
                            className="text-green-400"
                            onUbah={(berikutnya) => setBaris((sekarang) => sekarang.map((barisItem) => (barisItem.barangId === item.barangId ? { ...barisItem, harga: berikutnya } : barisItem)))}
                          />
                        </label>
                        <div className="flex min-w-0 flex-col justify-end text-right">
                          <span className="mb-1 block text-xs text-mist-500">Harga × {formatAngka(item.jumlah)}</span>
                          <span className="flex h-8 items-center justify-end truncate text-sm font-semibold tabular-nums text-green-400 md:h-11 md:text-base">{formatRupiah(subtotal)}</span>
                        </div>
                        <label className="block min-w-0">
                          <span className="mb-1 block text-xs text-mist-500">E-commerce</span>
                          <div className="relative">
                            <select
                              aria-label={`E-commerce ${data.model}`}
                              value={ecommerceId}
                              onChange={(event) => {
                                const berikut = event.target.value
                                setBaris((sekarang) =>
                                  sekarang.map((barisItem) =>
                                    barisItem.barangId === item.barangId ? { ...barisItem, ecommerceId: berikut || undefined } : barisItem,
                                  ),
                                )
                              }}
                              className={cn(
                                "h-8 w-full min-w-0 appearance-none truncate rounded-lg border border-white/10 bg-ink-950 pl-2 pr-7 text-sm outline-none ring-amber-400 focus:ring-2 md:h-11 md:rounded-xl md:pl-3 md:pr-8 md:text-base",
                                ecommerceId ? "text-mist-100" : "text-mist-400",
                              )}
                            >
                              <option value="">Tanpa biaya</option>
                              {(ecommerce.data ?? []).map((kanal) => (
                                <option key={kanal.id} value={kanal.id}>
                                  {kanal.nama} · {formatPersen(kanal.persen)}
                                </option>
                              ))}
                            </select>
                            <ChevronDown className="pointer-events-none absolute right-2 top-1/2 size-4 -translate-y-1/2 text-mist-500" />
                          </div>
                        </label>
                        <div className="flex min-w-0 flex-col justify-end text-right">
                          <span className="mb-1 block text-xs text-mist-500">{toko ? `Biaya ${formatPersen(toko.persen)}` : "Biaya"}</span>
                          <span className={cn("flex h-8 items-center justify-end truncate text-sm font-semibold tabular-nums md:h-11 md:text-base", toko ? "text-amber-300" : "text-mist-500")}>
                            {toko ? formatRupiah(biaya) : "—"}
                          </span>
                        </div>
                      </div>
                    </div>
                  )
                })}
              </div>
              <div className="space-y-1 border-t border-white/5 px-2 py-2 text-sm md:px-4 md:py-3">
                <div className="flex items-center justify-between">
                  <span className="text-mist-500">Total</span>
                  <span className="font-semibold">{formatAngka(ringkas.totalPcs)} pcs</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-mist-500">Total harga</span>
                  <span className="text-base font-semibold tabular-nums text-green-400">{formatRupiah(ringkas.totalHarga)}</span>
                </div>
                {ringkas.adaBiaya && (
                  <>
                    <div className="flex items-center justify-between">
                      <span className="text-mist-500">Biaya e-commerce</span>
                      <span className="font-semibold tabular-nums text-amber-300">{formatRupiah(ringkas.totalBiaya)}</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-mist-500">Setelah biaya</span>
                      <span className="text-base font-semibold tabular-nums text-green-400">{formatRupiah(ringkas.totalHarga - ringkas.totalBiaya)}</span>
                    </div>
                  </>
                )}
              </div>
            </Card>
          )}
          {tanpaTingkat && baris.length > 0 && (
            <p className="mt-4 text-sm text-mist-500">
              Susunan belum diisi. Dus D dan BTL dihitung tanpa tingkat tumpukan.{" "}
              <Link to="/dus/susunan" className="text-amber-300">Isi susunan</Link>
            </p>
          )}
          {kanvas.map((item) => (
            <div key={item.lokasi} className="mt-4 max-w-full overflow-hidden rounded-2xl border border-white/10 bg-ink-900/80">
              <header className="border-b border-white/10 px-4 py-3">
                <h2 className="font-semibold">Lokasi stok di {item.lokasi}</h2>
              </header>
              <GulirTengah className="overflow-x-auto py-4">
                <div className="flex w-max min-w-full justify-center px-3">
                  <BalokRencana grid={item.grid} kode={kodeDus} tampak={`Tampak depan ${item.lokasi}`} sorot={item.sorot} isi={item.isi} selesai={idSelesai} onSelesai={ubahSelesai} />
                </div>
              </GulirTengah>
            </div>
          ))}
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
          <div className="mt-6 flex gap-2">
            <Button type="button" variant="ghost" className="min-w-0 flex-1" disabled={baris.length === 0 || simpan.isPending} onClick={() => void batalkan(() => setBaris([]), baris.length > 0)}>
              Batal
            </Button>
            <Button type="button" className="min-w-0 flex-1 whitespace-normal px-3 text-center leading-tight" disabled={rencana.baris.length === 0 || simpan.isPending} onClick={() => void kurangi()}>
              <span className="min-w-0">{simpan.isPending ? "Mengurangi..." : "Kurangi stok"}</span>
            </Button>
          </div>
        </>
      )}
      {bukaBiaya && <PopupBiayaEcommerce onClose={() => setBukaBiaya(false)} />}
    </div>
  )
}
