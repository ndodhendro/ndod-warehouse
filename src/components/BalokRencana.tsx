import { useEffect, useRef, useState, type PointerEvent as AcaraPenunjuk } from "react"
import { labelJenis } from "../lib/format"
import { warnaJenis, warnaTeks } from "../lib/warna"
import type { JenisBarang } from "../types"

const LEBAR = 34
const DALAM = 17
const TINGGI = 24
const PINGGIR = 48
const SKALA_X = LEBAR * Math.SQRT2
const SKALA_Z = DALAM * Math.SQRT2
const SUDUT_AWAL = Math.PI / 4

type Titik = { x: number; y: number }
type Petak = { baris: number; kolom: number }

const KAYU = [
  { nama: "depan", a: 0, b: 1, nu: 0, nv: -1, isi: "#8d6a3f" },
  { nama: "kanan", a: 1, b: 2, nu: 1, nv: 0, isi: "#c49a62" },
  { nama: "belakang", a: 2, b: 3, nu: 0, nv: 1, isi: "#6f5432" },
  { nama: "kiri", a: 3, b: 0, nu: -1, nv: 0, isi: "#a07c48" },
] as const

const ORANYE = [
  { nama: "depan", a: 0, b: 1, nu: 0, nv: -1, isi: "#e07a1a" },
  { nama: "kanan", a: 1, b: 2, nu: 1, nv: 0, isi: "#ff9f3d" },
  { nama: "belakang", a: 2, b: 3, nu: 0, nv: 1, isi: "#b85a0c" },
  { nama: "kiri", a: 3, b: 0, nu: -1, nv: 0, isi: "#f08a28" },
] as const

const ORANYE_TUA = [
  { nama: "depan", a: 0, b: 1, nu: 0, nv: -1, isi: "#b8470c" },
  { nama: "kanan", a: 1, b: 2, nu: 1, nv: 0, isi: "#d4651a" },
  { nama: "belakang", a: 2, b: 3, nu: 0, nv: 1, isi: "#8a3208" },
  { nama: "kiri", a: 3, b: 0, nu: -1, nv: 0, isi: "#c25210" },
] as const

const HIJAU = [
  { nama: "depan", a: 0, b: 1, nu: 0, nv: -1, isi: "#22a34a" },
  { nama: "kanan", a: 1, b: 2, nu: 1, nv: 0, isi: "#3dcc68" },
  { nama: "belakang", a: 2, b: 3, nu: 0, nv: 1, isi: "#157a34" },
  { nama: "kiri", a: 3, b: 0, nu: -1, nv: 0, isi: "#2eaf56" },
] as const

const HIJAU_TUA = [
  { nama: "depan", a: 0, b: 1, nu: 0, nv: -1, isi: "#178038" },
  { nama: "kanan", a: 1, b: 2, nu: 1, nv: 0, isi: "#22a34a" },
  { nama: "belakang", a: 2, b: 3, nu: 0, nv: 1, isi: "#0f5c26" },
  { nama: "kiri", a: 3, b: 0, nu: -1, nv: 0, isi: "#1c8f42" },
] as const

const UKURAN_ISI = 12
const TINGGI_BARIS_ISI = 16
const PAD_X_ISI = 10
const PAD_Y_ISI = 8
const CELAH_ISI = 14
const TINGGI_TOMBOL = 28
const CELAH_TOMBOL = 8
const LABEL_SELESAI = "Selesai"
const LABEL_CABUT = "Cabut tanda"

type Kotak = { minX: number; minY: number; maxX: number; maxY: number }
type Panel = { x: number; y: number; lebar: number; tinggi: number }
type WarnaDus = "kayu" | "oranye" | "tua" | "hijau" | "hijauTua"

export type BarisIsi = { jenis: JenisBarang; model: string; warna: string; jumlah: string }

function teksBaris(baris: BarisIsi) {
  return `${labelJenis(baris.jenis)} . ${baris.model} . ${baris.warna} . ${baris.jumlah}`
}

const CAT_DUS = {
  kayu: { sisi: KAYU, atap: "#f0d7b4", garis: "#3a2a1c", tebal: 1 },
  oranye: { sisi: ORANYE, atap: "#ffd7a8", garis: "#9a3412", tebal: 1.5 },
  tua: { sisi: ORANYE_TUA, atap: "#e39a4a", garis: "#7c2d12", tebal: 2 },
  hijau: { sisi: HIJAU, atap: "#c6f0d0", garis: "#14532d", tebal: 1.5 },
  hijauTua: { sisi: HIJAU_TUA, atap: "#8ed4a4", garis: "#052e16", tebal: 2 },
} as const

function keLayar(u: number, v: number, tingkat: number, sudut: number) {
  const cos = Math.cos(sudut)
  const sin = Math.sin(sudut)
  const ax = u * cos + v * sin
  const az = u * sin - v * cos
  return { x: ax * SKALA_X, y: az * SKALA_Z - tingkat * TINGGI, az }
}

function menghadap(nu: number, nv: number, sudut: number) {
  return nu * Math.sin(sudut) - nv * Math.cos(sudut) > 0.05
}

function rangkaian(titik: Titik[]) {
  return titik.map((item) => `${item.x},${item.y}`).join(" ")
}

function pojok(kolom: number, baris: number, tingkat: number, sudut: number) {
  return [
    keLayar(kolom - 0.5, baris - 0.5, tingkat, sudut),
    keLayar(kolom + 0.5, baris - 0.5, tingkat, sudut),
    keLayar(kolom + 0.5, baris + 0.5, tingkat, sudut),
    keLayar(kolom - 0.5, baris + 0.5, tingkat, sudut),
  ]
}

type SelPoros = { kolom: number; baris: number; puncak: number }
type TandaPoros = { u: number; v: number; padX: number; padY: number }
type PanelPoros = { kolom: number; baris: number; tingkat: number; lebar: number; tinggi: number; celah: number }

function bingkaiPoros(sel: SelPoros[], tanda: TandaPoros, panel?: PanelPoros | null) {
  let minU = Infinity
  let maxU = -Infinity
  let minV = Infinity
  let maxV = -Infinity
  let puncak = -1
  for (const item of sel) {
    minU = Math.min(minU, item.kolom)
    maxU = Math.max(maxU, item.kolom)
    minV = Math.min(minV, item.baris)
    maxV = Math.max(maxV, item.baris)
    puncak = Math.max(puncak, item.puncak)
  }
  const u = (minU + maxU) / 2
  const v = (minV + maxV) / 2
  const yPoros = puncak >= 0 ? (-puncak * TINGGI + TINGGI) / 2 : TINGGI
  let setengahX = 0
  let setengahY = 0
  const liput = (du: number, dv: number, y: number, padX = 0, padY = 0) => {
    const jari = Math.hypot(du, dv)
    setengahX = Math.max(setengahX, jari * SKALA_X + padX)
    setengahY = Math.max(setengahY, jari * SKALA_Z + Math.abs(y - yPoros) + padY)
  }
  for (const item of sel) {
    for (const eu of [-0.5, 0.5]) {
      for (const ev of [-0.5, 0.5]) {
        const du = item.kolom + eu - u
        const dv = item.baris + ev - v
        liput(du, dv, -item.puncak * TINGGI)
        liput(du, dv, TINGGI)
      }
    }
  }
  liput(tanda.u - u, tanda.v - v, 0, tanda.padX, tanda.padY)
  if (panel) {
    const du = panel.kolom - u
    const dv = panel.baris - v
    let jari = Math.hypot(du, dv)
    for (const eu of [-0.5, 0.5]) {
      for (const ev of [-0.5, 0.5]) jari = Math.max(jari, Math.hypot(du + eu, dv + ev))
    }
    setengahX = Math.max(setengahX, Math.hypot(du, dv) * SKALA_X + panel.lebar / 2)
    const yAtap = -panel.tingkat * TINGGI
    setengahY = Math.max(setengahY, yPoros - yAtap + jari * SKALA_Z + panel.celah + panel.tinggi)
  }
  return { u, v, yPoros, setengahX: setengahX + PINGGIR, setengahY: setengahY + PINGGIR }
}

function letakTulisan(titik: Titik[], sudut: number) {
  const sin = Math.sin(sudut)
  const cos = Math.cos(sudut)
  let arah = -Infinity
  let a = titik[0]
  let b = titik[1]
  for (const sisi of KAYU) {
    const hadap = sisi.nu * sin - sisi.nv * cos
    if (hadap <= arah) continue
    arah = hadap
    a = titik[sisi.a]
    b = titik[sisi.b]
  }
  return {
    x: (a.x + b.x) / 2,
    y: (a.y + b.y) / 2 + TINGGI / 2,
    muka: [a, b, { x: b.x, y: b.y + TINGGI }, { x: a.x, y: a.y + TINGGI }],
  }
}

function diDalam(titik: Titik, sudut: Titik[]) {
  let dalam = false
  for (let i = 0, j = sudut.length - 1; i < sudut.length; j = i, i += 1) {
    const a = sudut[i]
    const b = sudut[j]
    if ((a.y > titik.y) !== (b.y > titik.y) && titik.x < ((b.x - a.x) * (titik.y - a.y)) / (b.y - a.y) + a.x) dalam = !dalam
  }
  return dalam
}

function mukaDus(titik: Titik[], sudut: number) {
  const muka = KAYU.filter((sisi) => menghadap(sisi.nu, sisi.nv, sudut)).map((sisi) => [
    titik[sisi.a],
    titik[sisi.b],
    { x: titik[sisi.b].x, y: titik[sisi.b].y + TINGGI },
    { x: titik[sisi.a].x, y: titik[sisi.a].y + TINGGI },
  ])
  muka.push(titik)
  return muka
}

function batasKotak(titik: Titik[]): Kotak {
  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  for (const item of titik) {
    minX = Math.min(minX, item.x)
    minY = Math.min(minY, item.y)
    maxX = Math.max(maxX, item.x)
    maxY = Math.max(maxY, item.y + TINGGI)
  }
  return { minX, minY, maxX, maxY }
}

let pengukurTeks: CanvasRenderingContext2D | null | undefined

function lebarTeks(teks: string) {
  if (pengukurTeks === undefined) pengukurTeks = typeof document === "undefined" ? null : document.createElement("canvas").getContext("2d")
  if (!pengukurTeks) return Math.ceil(teks.length * 7.5)
  pengukurTeks.font = `600 ${UKURAN_ISI}px Manrope, sans-serif`
  return Math.ceil(pengukurTeks.measureText(teks).width * 1.2 + 4)
}

function letakPanel(kotak: Kotak, lebar: number, tinggi: number): Panel {
  const tengahX = (kotak.minX + kotak.maxX) / 2
  return { x: tengahX - lebar / 2, y: kotak.minY - CELAH_ISI - tinggi, lebar, tinggi }
}

function BadanDus({ titik, sudut, warna }: { titik: Titik[]; sudut: number; warna: WarnaDus }) {
  const cat = CAT_DUS[warna]
  return (
    <>
      {cat.sisi.filter((sisi) => menghadap(sisi.nu, sisi.nv, sudut)).map((sisi) => (
        <polygon
          key={sisi.nama}
          points={rangkaian([
            titik[sisi.a],
            titik[sisi.b],
            { x: titik[sisi.b].x, y: titik[sisi.b].y + TINGGI },
            { x: titik[sisi.a].x, y: titik[sisi.a].y + TINGGI },
          ])}
          fill={sisi.isi}
          stroke={cat.garis}
          strokeWidth={cat.tebal}
        />
      ))}
      <polygon points={rangkaian(titik)} fill={cat.atap} stroke={cat.garis} strokeWidth={cat.tebal} />
    </>
  )
}

function TulisanDus({ x, y, nama, muka, id }: { x: number; y: number; nama: string; muka: Titik[]; id: string }) {
  const kunci = `rencana-${id}`
  return (
    <>
      <clipPath id={kunci}>
        <polygon points={rangkaian(muka)} />
      </clipPath>
      <text x={x} y={y} textAnchor="middle" dominantBaseline="middle" fill="#f4efe6" fontSize={11} fontWeight={700} fontFamily="Manrope, sans-serif" stroke="#101412" strokeWidth={2} paintOrder="stroke" pointerEvents="none" clipPath={`url(#${kunci})`}>
        {nama}
      </text>
    </>
  )
}

function tinggiPanel(jumlahBaris: number) {
  return jumlahBaris * TINGGI_BARIS_ISI + (jumlahBaris > 0 ? CELAH_TOMBOL : 0) + TINGGI_TOMBOL + PAD_Y_ISI * 2
}

function PanelIsi({ panel, baris, selesai, onSelesai, id }: { panel: Panel; baris: BarisIsi[]; selesai: boolean; onSelesai: () => void; id: string }) {
  const kunci = `rencana-isi-${id}`
  const yTombol = panel.y + PAD_Y_ISI + baris.length * TINGGI_BARIS_ISI + (baris.length > 0 ? CELAH_TOMBOL : 0)
  const label = selesai ? LABEL_CABUT : LABEL_SELESAI

  function selesaiAksi(event: { preventDefault: () => void; stopPropagation: () => void }) {
    event.preventDefault()
    event.stopPropagation()
    onSelesai()
  }

  return (
    <g>
      <clipPath id={kunci}>
        <rect x={panel.x} y={panel.y} width={panel.lebar} height={panel.tinggi} rx={8} />
      </clipPath>
      <rect x={panel.x} y={panel.y} width={panel.lebar} height={panel.tinggi} rx={8} fill="#161b19" stroke="rgba(255,255,255,0.16)" />
      <g clipPath={`url(#${kunci})`}>
        {baris.map((item, indeks) => (
          <text
            key={`${indeks}-${teksBaris(item)}`}
            x={panel.x + PAD_X_ISI}
            y={panel.y + PAD_Y_ISI + TINGGI_BARIS_ISI / 2 + indeks * TINGGI_BARIS_ISI}
            fill="#f4efe6"
            fontSize={UKURAN_ISI}
            fontWeight={600}
            fontFamily="Manrope, sans-serif"
            dominantBaseline="middle"
          >
            <tspan fill={warnaJenis[item.jenis]}>{labelJenis(item.jenis)}</tspan>
            {` . ${item.model} . `}
            <tspan fill={warnaTeks(item.warna) ?? "#f4efe6"}>{item.warna}</tspan>
            {` . ${item.jumlah}`}
          </text>
        ))}
        <g
          role="button"
          tabIndex={0}
          aria-label={selesai ? "Cabut tanda selesai" : "Tandai seluruh barang sudah dikeluarkan"}
          className="cursor-pointer outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400"
          onPointerDown={(event) => event.stopPropagation()}
          onClick={selesaiAksi}
          onKeyDown={(event) => {
            if (event.key === "Enter" || event.key === " ") selesaiAksi(event)
          }}
        >
          <rect x={panel.x + PAD_X_ISI} y={yTombol} width={panel.lebar - PAD_X_ISI * 2} height={TINGGI_TOMBOL} rx={6} fill={selesai ? "#3f4f48" : "#15803d"} />
          <text x={panel.x + panel.lebar / 2} y={yTombol + TINGGI_TOMBOL / 2} textAnchor="middle" dominantBaseline="middle" fill="#f4efe6" fontSize={12} fontWeight={700} fontFamily="Manrope, sans-serif" pointerEvents="none">
            {label}
          </text>
        </g>
      </g>
    </g>
  )
}

function keKoordinat(svg: SVGSVGElement, x: number, y: number) {
  const titik = svg.createSVGPoint()
  titik.x = x
  titik.y = y
  const matriks = svg.getScreenCTM()
  if (!matriks) return { x, y }
  const lokal = titik.matrixTransform(matriks.inverse())
  return { x: lokal.x, y: lokal.y }
}

type Gestur = {
  id: number
  x: number
  y: number
  sudut: number
  putar: boolean
  batal: boolean
  sentuh: boolean
  tegak: boolean
  terakhirY: number
  kecepatan: number
  waktu: number
  induk: HTMLElement | null
}

let hentikanLontar: (() => void) | null = null

function indukGulir(asal: Element) {
  let node = asal.parentElement
  let terbaik: HTMLElement | null = null
  let jangkauan = 1
  while (node) {
    const gaya = getComputedStyle(node)
    const ruang = node.scrollHeight - node.clientHeight
    if (/(auto|scroll)/.test(gaya.overflowY) && ruang > jangkauan) {
      terbaik = node
      jangkauan = ruang
    }
    node = node.parentElement
  }
  return terbaik
}

function lontarkan(node: HTMLElement, kecepatan: number) {
  hentikanLontar?.()
  let v = kecepatan
  let waktu = performance.now()
  let hidup = true
  const batal = () => {
    hidup = false
  }
  const langkah = (sekarang: number) => {
    if (!hidup) return
    const dt = Math.min(32, sekarang - waktu)
    waktu = sekarang
    const sebelum = node.scrollTop
    node.scrollTop = sebelum + v * dt
    if (node.scrollTop === sebelum || Math.abs(v) < 0.04) {
      hidup = false
      if (hentikanLontar === batal) hentikanLontar = null
      return
    }
    v *= Math.exp(-dt / 240)
    requestAnimationFrame(langkah)
  }
  hentikanLontar = batal
  requestAnimationFrame(langkah)
  return batal
}

export function BalokRencana({ grid, kode, tampak, sorot, isi, selesai, onSelesai }: { grid: string[][][]; kode: Map<string, string>; tampak: string; sorot: Set<string>; isi: Map<string, BarisIsi[]>; selesai: Set<string>; onSelesai: (id: string) => void }) {
  const [sudut, setSudut] = useState(SUDUT_AWAL)
  const [fokus, setFokus] = useState(false)
  const [pilih, setPilih] = useState<string | null>(null)
  const gestur = useRef<Gestur | null>(null)
  const gambar = useRef<SVGSVGElement>(null)
  const lontarSendiri = useRef<(() => void) | null>(null)
  const dipilih = pilih && sorot.has(pilih) ? pilih : null

  useEffect(() => {
    if (!dipilih) return
    function tutup(event: PointerEvent) {
      const simpul = gambar.current
      if (simpul && event.target instanceof Node && simpul.contains(event.target)) return
      setPilih(null)
    }
    document.addEventListener("pointerdown", tutup)
    return () => document.removeEventListener("pointerdown", tutup)
  }, [dipilih])

  useEffect(() => () => lontarSendiri.current?.(), [])

  const daftar: Petak[] = []
  grid.forEach((baris, indeksBaris) => {
    baris.forEach((tumpukan, indeksKolom) => {
      if (tumpukan.length > 0) daftar.push({ baris: indeksBaris, kolom: indeksKolom })
    })
  })
  if (daftar.length === 0) return null

  const urutan = daftar
    .map((item) => ({ ...item, az: keLayar(item.kolom, item.baris, 0, sudut).az }))
    .sort((a, b) => a.az - b.az || a.baris - b.baris || a.kolom - b.kolom)

  const kotakLayar: { id: string; batas: Kotak }[] = []
  for (const item of daftar) {
    const tumpukan = grid[item.baris]?.[item.kolom] ?? []
    tumpukan.forEach((id, tingkat) => {
      kotakLayar.push({ id, batas: batasKotak(pojok(item.kolom, item.baris, tingkat, sudut)) })
    })
  }
  const minKolom = Math.min(...daftar.map((item) => item.kolom))
  const maxKolom = Math.max(...daftar.map((item) => item.kolom))
  const minBaris = Math.min(...daftar.map((item) => item.baris))
  const uTengah = (minKolom + maxKolom) / 2
  const pinggirTanda = Math.max(58, Math.ceil(tampak.length * 4))
  const barisIsi = dipilih ? isi.get(dipilih) ?? [] : []
  const dusSelesai = Boolean(dipilih && selesai.has(dipilih))
  const lebarPanel = Math.max(barisIsi.reduce((maks, item) => Math.max(maks, lebarTeks(teksBaris(item))), 0), lebarTeks(LABEL_CABUT)) + PAD_X_ISI * 2
  const tinggiPanelIsi = tinggiPanel(barisIsi.length)
  let panelPoros: PanelPoros | null = null
  if (dipilih) {
    for (const item of daftar) {
      const tingkat = (grid[item.baris]?.[item.kolom] ?? []).indexOf(dipilih)
      if (tingkat < 0) continue
      panelPoros = { kolom: item.kolom, baris: item.baris, tingkat, lebar: lebarPanel, tinggi: tinggiPanelIsi, celah: CELAH_ISI }
      break
    }
  }
  const bingkai = bingkaiPoros(
    daftar.map((item) => ({ kolom: item.kolom, baris: item.baris, puncak: (grid[item.baris]?.[item.kolom]?.length ?? 1) - 1 })),
    { u: uTengah, v: minBaris - 2.2, padX: pinggirTanda, padY: 12 },
    panelPoros,
  )
  const titikPoros = keLayar(bingkai.u, bingkai.v, 0, sudut)
  const lebar = bingkai.setengahX * 2
  const tinggiGambar = bingkai.setengahY * 2
  const tanda = keLayar(uTengah, minBaris - 2.2, 0, sudut)
  const sasaran = kotakLayar.find((item) => item.id === dipilih)
  const panel = sasaran ? letakPanel(sasaran.batas, lebarPanel, tinggiPanelIsi) : null
  const indeksDepan = urutan.findIndex((item) => item.az > tanda.az)
  const tulisanDepan = (
    <text x={tanda.x} y={tanda.y} textAnchor="middle" dominantBaseline="middle" fill="#c5cec6" fontSize={12} fontWeight={700} fontFamily="Manrope, sans-serif" pointerEvents="none">
      {tampak}
    </text>
  )
  const penghalang = daftar.flatMap((item) => {
    const tumpukan = grid[item.baris]?.[item.kolom] ?? []
    const az = keLayar(item.kolom, item.baris, 0, sudut).az
    return tumpukan.flatMap((id, tingkat) => {
      if (fokus && !sorot.has(id)) return []
      return [{ az, muka: mukaDus(pojok(item.kolom, item.baris, tingkat, sudut), sudut) }]
    })
  })

  function gulirSentuh(event: AcaraPenunjuk<SVGSVGElement>, g: Gestur) {
    const sekarang = event.timeStamp
    const dt = sekarang - g.waktu
    const langkah = g.terakhirY - event.clientY
    if (dt > 0 && dt < 50) g.kecepatan = Math.max(-2.5, Math.min(2.5, langkah / dt))
    else if (dt >= 50) g.kecepatan = 0
    g.terakhirY = event.clientY
    g.waktu = sekarang
    if (g.induk) g.induk.scrollTop += langkah
  }

  function tekan(event: AcaraPenunjuk<SVGSVGElement>) {
    if (event.button !== 0 || gestur.current) return
    hentikanLontar?.()
    const sentuh = event.pointerType !== "mouse"
    gestur.current = {
      id: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      sudut,
      putar: false,
      batal: false,
      sentuh,
      tegak: false,
      terakhirY: event.clientY,
      kecepatan: 0,
      waktu: event.timeStamp,
      induk: null,
    }
    if (sentuh) return
    try {
      event.currentTarget.setPointerCapture(event.pointerId)
    } catch {
      // Penunjuk sintetis tidak bisa ditangkap.
    }
  }

  function gerak(event: AcaraPenunjuk<SVGSVGElement>) {
    const g = gestur.current
    if (!g || event.pointerId !== g.id) return
    if (g.tegak) {
      gulirSentuh(event, g)
      return
    }
    const dx = event.clientX - g.x
    const dy = event.clientY - g.y
    if (!g.putar && Math.hypot(dx, dy) > 10) g.batal = true
    if (!g.putar && g.sentuh && Math.abs(dy) >= 8 && Math.abs(dy) >= Math.abs(dx)) {
      g.tegak = true
      g.batal = true
      g.induk = indukGulir(event.currentTarget)
      try {
        event.currentTarget.setPointerCapture(event.pointerId)
      } catch {
        // Penunjuk sintetis tidak bisa ditangkap.
      }
      gulirSentuh(event, g)
      return
    }
    if (!g.putar && Math.abs(dx) >= 8 && Math.abs(dx) > Math.abs(dy)) {
      g.putar = true
      if (g.sentuh) {
        try {
          event.currentTarget.setPointerCapture(event.pointerId)
        } catch {
          // Penunjuk sintetis tidak bisa ditangkap.
        }
      }
    }
    if (!g.putar) return
    event.preventDefault()
    setSudut(g.sudut - (dx * Math.PI) / 180)
  }

  function cariDus(titik: Titik) {
    for (let i = urutan.length - 1; i >= 0; i -= 1) {
      const item = urutan[i]
      const tumpukan = grid[item.baris]?.[item.kolom] ?? []
      for (let tingkat = tumpukan.length - 1; tingkat >= 0; tingkat -= 1) {
        const id = tumpukan[tingkat]
        if (fokus && !sorot.has(id)) continue
        const muka = mukaDus(pojok(item.kolom, item.baris, tingkat, sudut), sudut)
        if (muka.some((sisi) => diDalam(titik, sisi))) return id
      }
    }
    return null
  }

  function lepas(event: AcaraPenunjuk<SVGSVGElement>) {
    const g = gestur.current
    if (!g || event.pointerId !== g.id) return
    gestur.current = null
    if (g.tegak) {
      const langkah = g.terakhirY - event.clientY
      if (g.induk && langkah !== 0) g.induk.scrollTop += langkah
      const diam = event.timeStamp - g.waktu > 50
      if (g.induk && !diam && Math.abs(g.kecepatan) > 0.35) lontarSendiri.current = lontarkan(g.induk, g.kecepatan)
      return
    }
    if (g.putar) return
    if (dipilih) {
      setPilih(null)
      return
    }
    if (g.batal) return
    const id = cariDus(keKoordinat(event.currentTarget, event.clientX, event.clientY))
    if (id && sorot.has(id)) {
      setPilih(id)
      return
    }
    setFokus((nilai) => !nilai)
  }

  function batal(event: AcaraPenunjuk<SVGSVGElement>) {
    const g = gestur.current
    if (!g || event.pointerId !== g.id) return
    gestur.current = null
  }

  function putar(langkah: number) {
    setSudut((nilai) => nilai + langkah)
  }

  return (
    <svg
      ref={gambar}
      width={lebar}
      height={tinggiGambar}
      viewBox={`${titikPoros.x - bingkai.setengahX} ${titikPoros.y + bingkai.yPoros - bingkai.setengahY} ${lebar} ${tinggiGambar}`}
      role="group"
      tabIndex={0}
      aria-label={dipilih ? `Dus ${kode.get(dipilih) ?? ""} dipilih. ${dusSelesai ? "Sudah ditandai selesai." : "Belum selesai."} ${barisIsi.map(teksBaris).join(", ")}. ${dusSelesai ? "Ketuk Cabut tanda untuk mengembalikan." : "Ketuk Selesai setelah seluruh barang dikeluarkan."} Ketuk di mana saja untuk menutup. Geser mendatar untuk memutar. Geser tegak untuk menggulir halaman.` : fokus ? "Susunan dus, fokus pada dus yang dibuka. Hijau berarti seluruh barang sudah dikeluarkan. Ketuk dus oranye atau hijau untuk melihat barang. Ketuk area kosong untuk melihat semua. Geser mendatar untuk memutar. Geser tegak untuk menggulir halaman." : "Susunan dus. Oranye adalah dus yang dibuka. Hijau berarti seluruh barang sudah dikeluarkan. Ketuk dus oranye atau hijau untuk melihat barang. Geser mendatar untuk memutar. Geser tegak untuk menggulir halaman. Ketuk area kosong untuk fokus."}
      className="block shrink-0 touch-none select-none outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-amber-400"
      onContextMenu={(event) => event.preventDefault()}
      onPointerDown={tekan}
      onPointerMove={gerak}
      onPointerUp={lepas}
      onPointerCancel={batal}
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault()
          setFokus((nilai) => !nilai)
        } else if (event.key === "ArrowLeft") {
          event.preventDefault()
          putar(Math.PI / 12)
        } else if (event.key === "ArrowRight") {
          event.preventDefault()
          putar(-Math.PI / 12)
        }
      }}
    >
      {urutan.map((item, indeks) => {
        const tumpukan = grid[item.baris]?.[item.kolom] ?? []
        return (
          <g key={`${item.baris}-${item.kolom}`}>
            {indeks === indeksDepan ? tulisanDepan : null}
            {tumpukan.map((id, tingkat) => {
              const titik = pojok(item.kolom, item.baris, tingkat, sudut)
              const dibuka = sorot.has(id)
              const sudah = dibuka && selesai.has(id)
              const pudar = fokus && !dibuka
              const tulisan = letakTulisan(titik, sudut)
              const azKotak = keLayar(item.kolom, item.baris, 0, sudut).az
              const terhalang = penghalang.some((lain) => lain.az > azKotak + 0.02 && lain.muka.some((sudutMuka) => diDalam(tulisan, sudutMuka)))
              const warna = sudah ? (id === dipilih ? "hijauTua" : "hijau") : dibuka ? (id === dipilih ? "tua" : "oranye") : "kayu"
              return (
                <g key={id} opacity={pudar ? 0.22 : 1}>
                  <BadanDus titik={titik} sudut={sudut} warna={warna} />
                  {!pudar && !terhalang && <TulisanDus x={tulisan.x} y={tulisan.y} nama={kode.get(id) ?? ""} muka={tulisan.muka} id={id} />}
                </g>
              )
            })}
          </g>
        )
      })}
      {indeksDepan === -1 ? tulisanDepan : null}
      {panel && dipilih ? <PanelIsi panel={panel} baris={barisIsi} selesai={dusSelesai} onSelesai={() => { onSelesai(dipilih); setPilih(null) }} id={dipilih} /> : null}
    </svg>
  )
}
