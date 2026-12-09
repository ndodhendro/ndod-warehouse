import { useEffect, useRef, useState } from "react"

export type BarisPesanan = { barangId: string; jumlah: number; harga?: number; ecommerceId?: string }

const memori = new Map<string, BarisPesanan[]>()

function kunciAkun(akun: string) {
  return `ndod-draf-pesanan:${akun}`
}

function salin(baris: BarisPesanan[]) {
  return baris.map((item) => ({
    barangId: item.barangId,
    jumlah: item.jumlah,
    ...(item.harga === undefined ? {} : { harga: item.harga }),
    ...(item.ecommerceId === undefined ? {} : { ecommerceId: item.ecommerceId }),
  }))
}

function hargaBaris(nilai: unknown) {
  if (typeof nilai !== "number" || !Number.isInteger(nilai) || nilai < 0 || nilai > 1_000_000_000) return undefined
  return nilai
}

function idEcommerce(nilai: unknown) {
  if (typeof nilai !== "string") return undefined
  const id = nilai.trim()
  if (id.length < 1 || id.length > 80) return undefined
  return id
}

function barisSah(nilai: unknown): BarisPesanan[] {
  if (!Array.isArray(nilai)) return []
  const hasil: BarisPesanan[] = []
  for (const item of nilai) {
    if (!item || typeof item !== "object") continue
    const baris = item as Record<string, unknown>
    if (typeof baris.barangId !== "string" || baris.barangId.length === 0) continue
    if (typeof baris.jumlah !== "number" || !Number.isInteger(baris.jumlah) || baris.jumlah < 1) continue
    const harga = hargaBaris(baris.harga)
    const ecommerceId = idEcommerce(baris.ecommerceId)
    hasil.push({
      barangId: baris.barangId,
      jumlah: baris.jumlah,
      ...(harga === undefined ? {} : { harga }),
      ...(ecommerceId === undefined ? {} : { ecommerceId }),
    })
  }
  return hasil
}

function bacaSesi(kunci: string) {
  try {
    const mentah = sessionStorage.getItem(kunci)
    if (!mentah) return []
    return barisSah(JSON.parse(mentah))
  } catch {
    return []
  }
}

function baca(kunci: string) {
  const cache = memori.get(kunci)
  if (cache) return salin(cache)
  const dariSesi = bacaSesi(kunci)
  memori.set(kunci, dariSesi)
  return salin(dariSesi)
}

function tulis(kunci: string, baris: BarisPesanan[]) {
  const salinan = salin(baris)
  memori.set(kunci, salinan)
  try {
    if (salinan.length === 0) sessionStorage.removeItem(kunci)
    else sessionStorage.setItem(kunci, JSON.stringify(salinan))
  } catch {
    // Sesi privat atau kuota penuh: draf tetap di memori selama aplikasi terbuka.
  }
}

export function useDrafPesanan(akun: string) {
  const kunci = kunciAkun(akun)
  const [baris, setBaris] = useState<BarisPesanan[]>(() => baca(kunci))
  const kunciTersimpan = useRef(kunci)

  useEffect(() => {
    if (kunciTersimpan.current !== kunci) {
      kunciTersimpan.current = kunci
      setBaris(baca(kunci))
      return
    }
    tulis(kunci, baris)
  }, [kunci, baris])

  return [baris, setBaris] as const
}

const memoriSelesai = new Map<string, string[]>()

function kunciSelesai(akun: string) {
  return `ndod-selesai-pesanan:${akun}`
}

function idSah(nilai: unknown) {
  if (!Array.isArray(nilai)) return []
  const hasil: string[] = []
  const ada = new Set<string>()
  for (const item of nilai) {
    if (typeof item !== "string" || item.length === 0 || ada.has(item)) continue
    ada.add(item)
    hasil.push(item)
  }
  return hasil
}

function bacaSesiSelesai(kunci: string) {
  try {
    const mentah = sessionStorage.getItem(kunci)
    if (!mentah) return []
    return idSah(JSON.parse(mentah))
  } catch {
    return []
  }
}

function bacaSelesai(kunci: string) {
  const cache = memoriSelesai.get(kunci)
  if (cache) return [...cache]
  const dariSesi = bacaSesiSelesai(kunci)
  memoriSelesai.set(kunci, dariSesi)
  return [...dariSesi]
}

function tulisSelesai(kunci: string, daftar: string[]) {
  const salinan = [...daftar]
  memoriSelesai.set(kunci, salinan)
  try {
    if (salinan.length === 0) sessionStorage.removeItem(kunci)
    else sessionStorage.setItem(kunci, JSON.stringify(salinan))
  } catch {
    // Sesi privat atau kuota penuh: tanda tetap di memori selama aplikasi terbuka.
  }
}

export function useTandaSelesai(akun: string) {
  const kunci = kunciSelesai(akun)
  const [selesai, setSelesai] = useState<string[]>(() => bacaSelesai(kunci))
  const kunciTersimpan = useRef(kunci)

  useEffect(() => {
    if (kunciTersimpan.current !== kunci) {
      kunciTersimpan.current = kunci
      setSelesai(bacaSelesai(kunci))
      return
    }
    tulisSelesai(kunci, selesai)
  }, [kunci, selesai])

  return [selesai, setSelesai] as const
}
