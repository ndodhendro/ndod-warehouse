import { useEffect, useRef, useState } from "react"
import type { BarisPengeluaran } from "../types"
import { HARGA_MAKS } from "./format"

const BARIS_MAKS = 100

const memori = new Map<string, BarisPengeluaran[]>()

function kunciAkun(akun: string) {
  return `ndod-draf-pengeluaran:${akun}`
}

function salin(baris: BarisPengeluaran[]) {
  return baris.map((item) => ({ id: item.id, nama: item.nama, nominal: item.nominal }))
}

function barisSah(nilai: unknown): BarisPengeluaran[] {
  if (!Array.isArray(nilai)) return []
  const hasil: BarisPengeluaran[] = []
  const ada = new Set<string>()
  for (const item of nilai) {
    if (hasil.length >= BARIS_MAKS) break
    if (!item || typeof item !== "object") continue
    const baris = item as Record<string, unknown>
    if (typeof baris.id !== "string" || baris.id.length < 1 || baris.id.length > 80 || ada.has(baris.id)) continue
    if (typeof baris.nama !== "string" || baris.nama.length < 1 || baris.nama.length > 80) continue
    if (typeof baris.nominal !== "number" || !Number.isInteger(baris.nominal) || baris.nominal < 1 || baris.nominal > HARGA_MAKS) continue
    ada.add(baris.id)
    hasil.push({ id: baris.id, nama: baris.nama, nominal: baris.nominal })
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

function tulis(kunci: string, baris: BarisPengeluaran[]) {
  const salinan = salin(baris)
  memori.set(kunci, salinan)
  try {
    if (salinan.length === 0) sessionStorage.removeItem(kunci)
    else sessionStorage.setItem(kunci, JSON.stringify(salinan))
  } catch {
    // Sesi privat atau kuota penuh: draf tetap di memori selama aplikasi terbuka.
  }
}

export function useDrafPengeluaran(akun: string) {
  const kunci = kunciAkun(akun)
  const [baris, setBaris] = useState<BarisPengeluaran[]>(() => baca(kunci))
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
