import { useEffect, useMemo, useRef, useState } from "react"
import { useNavigate, useSearchParams } from "react-router-dom"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { ChevronDown, Layers } from "lucide-react"
import { BalokSusunan } from "../components/BalokSusunan"
import { SetupCard } from "../components/SetupCard"
import { ErrorBox, FormActions, GulirTengah, Loading, PageHeader, Sheet, Stat, cn, useToast } from "../components/ui"
import { simpanSusunan, type KolomSusunan } from "../lib/api"
import { pesanError } from "../lib/errors"
import { bandingKode } from "../lib/format"
import { useDusList, useSusunan } from "../lib/queries"
import { supabaseConfigured } from "../lib/supabase"

function sampel(kode: string) {
  return kode.trim().toUpperCase().startsWith("S")
}

function keGrid(data: KolomSusunan[]) {
  if (data.length === 0) return []
  const panjang = Math.max(...data.map((item) => item.baris))
  const formatBaru = data.some((item) => item.lubang || item.dusId.length === 0)
  if (!formatBaru) {
    const lebar = Math.max(...data.map((item) => item.urutan))
    const grid = Array.from({ length: panjang }, () => Array.from({ length: lebar }, () => [] as string[]))
    for (const item of data) {
      const baris = grid[item.baris - 1]
      if (baris) baris[item.urutan - 1] = [...item.dusId]
    }
    return grid
  }
  const grid: string[][][] = Array.from({ length: panjang }, () => [])
  for (const item of data) {
    if (item.lubang) continue
    const baris = grid[item.baris - 1]
    if (baris) baris[item.urutan - 1] = [...item.dusId]
  }
  return grid
}

function salin(grid: string[][][]) {
  return grid.map((baris) => {
    const berikut: string[][] = []
    baris.forEach((kolom, indeks) => {
      if (kolom) berikut[indeks] = [...kolom]
    })
    return berikut
  })
}

function perluas(grid: string[][][], baris: number, kolom: number) {
  let g = salin(grid)
  let b = baris
  let k = kolom
  if (b < 0) {
    g = [[], ...g]
    b = 0
  }
  if (k < 0) {
    g = g.map((row) => {
      const berikut: string[][] = []
      row.forEach((cell, indeks) => {
        if (cell) berikut[indeks + 1] = cell
      })
      return berikut
    })
    k = 0
  }
  while (g.length <= b) g.push([])
  if (!g[b][k]) g[b][k] = []
  return { grid: g, baris: b, kolom: k }
}

function rapatkan(grid: string[][][]) {
  const lebar = grid.reduce((maks, baris) => Math.max(maks, baris.length), 0)
  return grid.map((baris) => Array.from({ length: lebar }, (_, indeks) => (baris[indeks] ? [...baris[indeks]] : null)))
}

function adaDus(grid: string[][][]) {
  return grid.some((baris) => baris.some((kolom) => (kolom?.length ?? 0) > 0))
}

function barisParkir(baris: string[][]) {
  let kosong = false
  for (const kolom of baris) {
    if (!kolom) continue
    if (kolom.length > 0) return false
    kosong = true
  }
  return kosong
}

function ukuran(grid: string[][][]) {
  const lebar = grid.reduce((maks, baris) => Math.max(maks, baris.length), 0)
  let parkirLebar = 0
  for (let indeks = 0; indeks < lebar; indeks += 1) {
    let kosong = false
    let berisi = false
    for (const baris of grid) {
      const kolom = baris[indeks]
      if (!kolom) continue
      if (kolom.length > 0) berisi = true
      else kosong = true
    }
    if (kosong && !berisi) parkirLebar += 1
  }
  return {
    panjang: grid.length,
    lebar,
    tinggi: grid.reduce((maks, baris) => baris.reduce((nilai, kolom) => Math.max(nilai, kolom?.length ?? 0), maks), 0),
    parkirPanjang: grid.filter(barisParkir).length,
    parkirLebar,
  }
}

type Posisi = { baris: number; kolom: number; tingkat: number }
type Petak = { baris: number; kolom: number }
type Sasaran = Petak & { atas: boolean }
type OpsiDus = { nilai: string; label: string }

function DaftarDus({
  bebas,
  bolehParkir,
  onPilih,
}: {
  bebas: { id: string; kode: string }[]
  bolehParkir: boolean
  onPilih: (nilai: string) => void
}) {
  const [buka, setBuka] = useState(false)
  const [sorot, setSorot] = useState(0)
  const kotak = useRef<HTMLDivElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  const opsi = useMemo<OpsiDus[]>(
    () => [...(bolehParkir ? [{ nilai: "parkir", label: "Parkir" }] : []), ...bebas.map((item) => ({ nilai: item.id, label: item.kode }))],
    [bebas, bolehParkir],
  )
  const indeks = opsi.length === 0 ? 0 : Math.min(sorot, opsi.length - 1)

  useEffect(() => {
    if (!buka) return
    const el = panel.current?.querySelector<HTMLElement>(`[data-indeks="${indeks}"]`)
    const batas = panel.current
    if (!el || !batas) return
    const kotakDaftar = batas.getBoundingClientRect()
    const item = el.getBoundingClientRect()
    if (item.top < kotakDaftar.top) batas.scrollTop -= kotakDaftar.top - item.top
    else if (item.bottom > kotakDaftar.bottom) batas.scrollTop += item.bottom - kotakDaftar.bottom
  }, [buka, indeks])

  useEffect(() => {
    if (!buka) return
    function diLuar(event: PointerEvent) {
      if (!kotak.current?.contains(event.target as Node)) setBuka(false)
    }
    document.addEventListener("pointerdown", diLuar, true)
    return () => document.removeEventListener("pointerdown", diLuar, true)
  }, [buka])

  function pilih(nilai: string) {
    onPilih(nilai)
    setBuka(false)
  }

  return (
    <div ref={kotak}>
      <button
        type="button"
        className="field flex items-center justify-between gap-3 text-left"
        aria-haspopup="listbox"
        aria-expanded={buka}
        aria-label="Pilih dus"
        onClick={() => setBuka((nilai) => !nilai)}
        onKeyDown={(event) => {
          if (event.key === "ArrowDown") {
            event.preventDefault()
            if (!buka) setBuka(true)
            else setSorot(indeks + 1)
          } else if (event.key === "ArrowUp") {
            event.preventDefault()
            if (buka) setSorot(Math.max(0, indeks - 1))
          } else if (event.key === "Enter" && buka) {
            event.preventDefault()
            const item = opsi[indeks]
            if (item) pilih(item.nilai)
          } else if (event.key === "Escape" && buka) {
            event.preventDefault()
            setBuka(false)
          }
        }}
      >
        <span className="text-mist-500">Pilih dus</span>
        <ChevronDown size={18} className={cn("shrink-0 text-mist-400", buka && "rotate-180")} />
      </button>
      {buka && (
        <div
          ref={panel}
          role="listbox"
          aria-label="Pilih dus"
          className="mt-1 overflow-y-auto rounded-xl border border-white/10 bg-ink-950"
          style={{ maxHeight: "calc(5 * 2.5rem + 2px)" }}
        >
          {opsi.map((item, i) => (
            <button
              key={item.nilai}
              type="button"
              role="option"
              data-indeks={i}
              aria-selected={i === indeks}
              className={cn("flex h-10 w-full items-center px-3 text-left", i === indeks ? "bg-white/10" : "hover:bg-white/5")}
              onMouseEnter={() => setSorot(i)}
              onClick={() => pilih(item.nilai)}
            >
              {item.label}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

export function Susunan() {
  const siap = supabaseConfigured()
  const [params] = useSearchParams()
  const lokasi = params.get("lokasi") ?? ""
  const dus = useDusList()
  const susunan = useSusunan()
  const toast = useToast()
  const navigate = useNavigate()
  const qc = useQueryClient()
  const [grid, setGrid] = useState<string[][][] | null>(null)
  const [dasar, setDasar] = useState<string | null>(null)
  const [aktif, setAktif] = useState<Posisi | null>(null)
  const [parkirAktif, setParkirAktif] = useState<Petak | null>(null)
  const [sasaran, setSasaran] = useState<Sasaran | null>(null)
  const [lokasiAktif, setLokasiAktif] = useState(lokasi)

  if (lokasi !== lokasiAktif) {
    setLokasiAktif(lokasi)
    setGrid(null)
    setDasar(null)
    setAktif(null)
    setParkirAktif(null)
    setSasaran(null)
  }

  useEffect(() => {
    if (!susunan.data || grid) return
    const awalGrid = keGrid(susunan.data.filter((item) => item.lokasi === lokasi))
    setGrid(awalGrid)
    setDasar(JSON.stringify(awalGrid))
  }, [susunan.data, grid, lokasi])

  const kode = useMemo(() => new Map((dus.data ?? []).map((item) => [item.id, item.kode])), [dus.data])
  const terpakai = useMemo(() => new Set((grid ?? []).flat(2)), [grid])
  const bebas = useMemo(
    () => (dus.data ?? []).filter((item) => item.lokasi === lokasi && !sampel(item.kode) && !terpakai.has(item.id)).sort((a, b) => bandingKode(a.kode, b.kode)),
    [dus.data, lokasi, terpakai],
  )
  const dikenal = (dus.data ?? []).some((item) => item.lokasi === lokasi && !sampel(item.kode))
  const bentuk = ukuran(grid ?? [])
  const sudahParkir = Boolean(sasaran && !sasaran.atas && sasaran.baris >= 0 && sasaran.kolom >= 0 && grid?.[sasaran.baris]?.[sasaran.kolom]?.length === 0)
  const bolehParkir = Boolean(sasaran && !sasaran.atas && !sudahParkir)

  const simpan = useMutation({
    mutationFn: () => {
      const cuplikan = JSON.stringify(grid ?? [])
      return simpanSusunan(lokasi, rapatkan(grid ?? [])).then(() => cuplikan)
    },
    onSuccess: async (cuplikan) => {
      setDasar(cuplikan)
      await qc.invalidateQueries({ queryKey: ["susunan"] })
      toast("Susunan disimpan.")
    },
    onError: (error) => toast(pesanError(error), "err"),
  })

  function pasang(id: string) {
    if (!sasaran || !grid) return
    const luas = perluas(grid, sasaran.baris, sasaran.kolom)
    const tingkat = luas.grid[luas.baris][luas.kolom].length
    luas.grid[luas.baris][luas.kolom] = [...luas.grid[luas.baris][luas.kolom], id]
    setGrid(luas.grid)
    setAktif({ baris: luas.baris, kolom: luas.kolom, tingkat })
    setSasaran(null)
  }

  function parkir() {
    if (!sasaran || !grid || sasaran.atas) return
    const luas = perluas(grid, sasaran.baris, sasaran.kolom)
    setGrid(luas.grid)
    setSasaran(null)
    setAktif(null)
  }

  function pilihParkir(baris: number, kolom: number) {
    setAktif(null)
    setSasaran(null)
    setParkirAktif((sekarang) => (sekarang?.baris === baris && sekarang.kolom === kolom ? null : { baris, kolom }))
  }

  function hapusParkir(posisi: Petak) {
    setGrid((sekarang) => {
      if (!sekarang) return sekarang
      const asal = sekarang[posisi.baris]?.[posisi.kolom]
      if (!asal || asal.length > 0) return sekarang
      const berikut = sekarang
        .map((baris, i) => {
          if (i !== posisi.baris) return baris
          const hasil: string[][] = []
          baris.forEach((kolom, j) => {
            if (!kolom || j === posisi.kolom) return
            hasil[j] = [...kolom]
          })
          return hasil
        })
        .filter((baris) => baris.some((kolom) => kolom))
      return berikut
    })
    setParkirAktif(null)
  }

  function hapus(posisi: Posisi) {
    setGrid((sekarang) => {
      if (!sekarang) return sekarang
      const berikut = sekarang.map((baris, i) => (i === posisi.baris ? baris.map((kolom, j) => (j === posisi.kolom ? kolom.filter((_, tingkat) => tingkat !== posisi.tingkat) : kolom)) : baris))
      return adaDus(berikut) ? berikut : []
    })
    setAktif(null)
  }

  function urutkan(baris: number, kolom: number, ids: string[]) {
    setGrid((sekarang) => sekarang?.map((row, i) => (i === baris ? row.map((cell, j) => (j === kolom ? ids : cell)) : row)) ?? sekarang)
  }

  function pindah(asal: Posisi, baris: number, kolom: number) {
    if (!grid) return
    const id = grid[asal.baris]?.[asal.kolom]?.[asal.tingkat]
    if (!id) return
    const tanpa = grid.map((row, i) => (i === asal.baris ? row.map((cell, j) => (j === asal.kolom ? cell.filter((_, tingkat) => tingkat !== asal.tingkat) : [...cell])) : row.map((cell) => [...cell])))
    const luas = perluas(tanpa, baris, kolom)
    luas.grid[luas.baris][luas.kolom] = [...luas.grid[luas.baris][luas.kolom], id]
    setGrid(adaDus(luas.grid) ? luas.grid : [])
    setAktif({ baris: luas.baris, kolom: luas.kolom, tingkat: luas.grid[luas.baris][luas.kolom].length - 1 })
  }

  const memuat = siap && (dus.isLoading || susunan.isLoading)
  const galat = dus.error ?? susunan.error

  return (
    <div className="min-w-0">
      <PageHeader icon={Layers} title="Susunan" subtitle="" back="/dus/susunan" />
      {!siap ? (
        <SetupCard />
      ) : memuat ? (
        <Loading letak="baris" />
      ) : galat ? (
        <ErrorBox error={galat} />
      ) : !dikenal ? (
        <p className="text-sm text-mist-500">Lokasi tidak ditemukan.</p>
      ) : grid === null ? (
        <Loading letak="baris" />
      ) : (
        <>
          <div className="grid grid-cols-3 gap-2">
            <Stat label="Panjang" value={String(bentuk.panjang)} hint="ke belakang" extra={`${bentuk.parkirPanjang} parkir`} />
            <Stat label="Lebar" value={String(bentuk.lebar)} hint="ke samping" extra={`${bentuk.parkirLebar} parkir`} />
            <Stat label="Tinggi" value={String(bentuk.tinggi)} hint="ke atas" />
          </div>
          <div className="mt-3 max-w-full rounded-2xl border border-white/10 bg-ink-900/80 py-4">
            <GulirTengah className="overflow-x-auto">
              <div className="flex w-max min-w-full justify-center px-3">
                <BalokSusunan
                  grid={grid}
                  kode={kode}
                  tampak={`Tampak depan ${lokasi}`}
                  aktif={aktif}
                  onPilihDus={(posisi) => {
                    setParkirAktif(null)
                    setAktif(posisi)
                  }}
                  onKosong={(baris, kolom, atas) => {
                    setParkirAktif(null)
                    setSasaran({ baris, kolom, atas })
                  }}
                  onHapus={hapus}
                  parkirAktif={parkirAktif}
                  onPilihParkir={pilihParkir}
                  onHapusParkir={hapusParkir}
                  onUrut={urutkan}
                  onPindah={pindah}
                  onLepasPilih={() => {
                    setAktif(null)
                    setParkirAktif(null)
                  }}
                />
              </div>
            </GulirTengah>
            <p className="px-3 text-center text-xs text-mist-500">Geser untuk memutar. Ketuk petak kosong untuk dus atau parkir. Ketuk parkir untuk menghapus. Tahan dus setengah detik untuk mengubah urutan.</p>
          </div>
          <div className="mt-6">
            <FormActions onCancel={() => navigate("/dus/susunan")} pending={simpan.isPending} submitLabel="Simpan susunan" submitType="button" onSubmit={() => simpan.mutate()} dirty={dasar !== JSON.stringify(grid)} />
          </div>
          {sasaran && (
            <Sheet title={sasaran.atas ? "Tambah di atas" : "Pilih dus"} onClose={() => setSasaran(null)}>
              {bebas.length === 0 && !bolehParkir ? (
                <p className="text-sm text-mist-500">Semua dus sudah disusun.</p>
              ) : (
                <DaftarDus
                  bebas={bebas}
                  bolehParkir={bolehParkir}
                  onPilih={(nilai) => {
                    if (nilai === "parkir") parkir()
                    else pasang(nilai)
                  }}
                />
              )}
            </Sheet>
          )}
        </>
      )}
    </div>
  )
}
