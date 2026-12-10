import { useRef, useState } from "react"
import { HARGA_MAKS, formatAngka, formatRupiah } from "../lib/format"
import { cn } from "./ui"

export function LabelHarga({ nilai, className }: { nilai: number; className?: string }) {
  return <span className={cn("text-sm font-semibold tabular-nums text-green-400", className)}>{formatRupiah(nilai)}</span>
}

export function InputHarga({
  nilai,
  onUbah,
  kecil = false,
  rapat = false,
  label = "Harga",
  className,
}: {
  nilai: number
  onUbah: (nilai: number) => void
  kecil?: boolean
  rapat?: boolean
  label?: string
  className?: string
}) {
  const [draf, setDrafState] = useState<string | null>(null)
  const drafRef = useRef<string | null>(null)
  const nilaiRef = useRef(nilai)
  nilaiRef.current = nilai

  function setDraf(berikutnya: string | null) {
    drafRef.current = berikutnya
    setDrafState(berikutnya)
  }

  function terapkan(angka: number) {
    const terbatas = Math.min(HARGA_MAKS, Math.max(0, angka))
    nilaiRef.current = terbatas
    onUbah(terbatas)
  }

  function selesai() {
    if (drafRef.current === null) return
    const mentah = drafRef.current
    setDraf(null)
    if (mentah === "") {
      terapkan(0)
      return
    }
    const angka = Number(mentah)
    terapkan(Number.isInteger(angka) ? angka : nilaiRef.current)
  }

  function ubahTeks(mentah: string) {
    const bersih = mentah.replace(/\D/g, "").replace(/^0+(?=\d)/, "")
    if (bersih === "") {
      setDraf("")
      terapkan(0)
      return
    }
    const angka = Number(bersih)
    if (!Number.isInteger(angka)) return
    if (angka > HARGA_MAKS) {
      setDraf(String(HARGA_MAKS))
      terapkan(HARGA_MAKS)
      return
    }
    setDraf(bersih)
    terapkan(angka)
  }

  const tampilan = draf === null ? formatAngka(nilai) : draf === "" ? "" : formatAngka(Number(draf))

  return (
    <div className={kecil ? cn("flex h-8 w-full min-w-0 items-center gap-1 rounded-lg border border-white/10 bg-ink-950 px-2", !rapat && "md:h-11 md:rounded-xl md:px-3") : "field flex items-center gap-2"}>
      <span className={cn("shrink-0 text-mist-500", className)}>Rp</span>
      <input
        type="text"
        inputMode="numeric"
        autoComplete="off"
        enterKeyHint="done"
        aria-label={label}
        value={tampilan}
        onFocus={(event) => {
          if (drafRef.current === null) setDraf(nilaiRef.current === 0 ? "" : String(nilaiRef.current))
          const el = event.currentTarget
          requestAnimationFrame(() => el.select())
        }}
        onChange={(event) => ubahTeks(event.target.value)}
        onBlur={selesai}
        className={cn("w-full min-w-0 bg-transparent font-semibold tabular-nums outline-none", kecil && "text-right text-sm", kecil && !rapat && "md:text-base", className)}
      />
    </div>
  )
}
