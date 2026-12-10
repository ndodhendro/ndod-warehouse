import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { simpanBiayaEcommerce } from "../lib/api"
import { pesanError } from "../lib/errors"
import { useEcommerce } from "../lib/queries"
import { Button, ErrorBox, Loading, Sheet, useBatalkan, useToast } from "./ui"

function tampilPersen(nilai: number) {
  return new Intl.NumberFormat("id-ID", { maximumFractionDigits: 2 }).format(nilai)
}

function InputPersen({
  nilai,
  onUbah,
  label,
  disabled,
}: {
  nilai: number
  onUbah: (nilai: number) => void
  label: string
  disabled?: boolean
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
    const terbatas = Math.min(100, Math.max(0, Math.round(angka * 100) / 100))
    if (terbatas === nilaiRef.current) return
    nilaiRef.current = terbatas
    onUbah(terbatas)
  }

  function selesai() {
    if (drafRef.current === null) return
    const mentah = drafRef.current
    setDraf(null)
    const angka = Number(mentah)
    terapkan(Number.isFinite(angka) ? angka : 0)
  }

  function ubahTeks(mentah: string) {
    let bersih = mentah.replace(/\s/g, "").replace(",", ".")
    if (bersih.startsWith(".")) bersih = `0${bersih}`
    bersih = bersih.replace(/^0+(?=\d)/, "").replace(/^0+(?=\.)/, "0")
    if (bersih === "") {
      setDraf("")
      terapkan(0)
      return
    }
    if (!/^\d{1,3}(\.\d{0,2})?$/.test(bersih)) return
    const angka = Number(bersih)
    if (!Number.isFinite(angka) || angka > 100) return
    setDraf(bersih)
    if (!bersih.endsWith(".")) terapkan(angka)
  }

  const tampilan = draf === null ? tampilPersen(nilai) : draf.replace(".", ",")

  return (
    <div className="flex h-11 w-[7.25rem] shrink-0 items-center gap-1 rounded-xl border border-white/10 bg-ink-950 px-3">
      <input
        type="text"
        inputMode="decimal"
        autoComplete="off"
        enterKeyHint="done"
        spellCheck={false}
        aria-label={label}
        disabled={disabled}
        value={tampilan}
        onFocus={(event) => {
          if (drafRef.current === null) {
            const angka = Math.round(nilaiRef.current * 100) / 100
            setDraf(angka === 0 ? "" : String(angka))
          }
          const el = event.currentTarget
          requestAnimationFrame(() => el.select())
        }}
        onChange={(event) => ubahTeks(event.target.value)}
        onBlur={selesai}
        className="w-full bg-transparent text-right font-semibold tabular-nums outline-none disabled:opacity-50"
      />
      <span className="shrink-0 text-mist-500">%</span>
    </div>
  )
}

export function PopupBiayaEcommerce({ onClose }: { onClose: () => void }) {
  const query = useEcommerce()
  const toast = useToast()
  const batalkan = useBatalkan()
  const qc = useQueryClient()
  const [draf, setDraf] = useState<Record<string, number> | null>(null)

  useEffect(() => {
    if (!query.data || draf) return
    setDraf(Object.fromEntries(query.data.map((item) => [item.id, item.persen])))
  }, [query.data, draf])

  const berubah = useMemo(() => {
    if (!query.data || !draf) return []
    return query.data.flatMap((item) => {
      const nilai = draf[item.id]
      if (nilai === undefined) return []
      const persen = Math.round(nilai * 100) / 100
      if (!Number.isFinite(persen) || Math.round(item.persen * 100) === Math.round(persen * 100)) return []
      return [{ id: item.id, persen }]
    })
  }, [query.data, draf])
  const kotor = berubah.length > 0

  const simpan = useMutation({
    mutationFn: () => simpanBiayaEcommerce(berubah),
    onSuccess: async () => {
      await qc.invalidateQueries()
      toast("Biaya diperbarui.")
      onClose()
    },
    onError: (error) => toast(pesanError(error), "err"),
  })

  const tutup = useCallback(() => {
    void batalkan(onClose, kotor)
  }, [batalkan, onClose, kotor])

  const daftar = query.data ?? []

  return (
    <Sheet title="Biaya e-commerce" onClose={tutup}>
      {query.error && !query.data ? (
        <ErrorBox error={query.error} />
      ) : query.isLoading || !query.data ? (
        <Loading letak="baris" />
      ) : daftar.length === 0 ? (
        <p className="text-sm text-mist-300">Belum ada e-commerce. Tambahkan lewat database.</p>
      ) : (
        <form
          className="space-y-4"
          onSubmit={(event) => {
            event.preventDefault()
            if (!kotor || simpan.isPending) return
            simpan.mutate()
          }}
        >
          <p className="text-sm text-mist-400">Persentase dari harga × jumlah pada barang yang memilih e-commerce ini.</p>
          <ul className="space-y-2">
            {daftar.map((item) => (
              <li key={item.id} className="flex items-center gap-3 rounded-2xl border border-white/10 bg-ink-800/80 px-3 py-3">
                <span className="min-w-0 flex-1 truncate font-semibold">{item.nama}</span>
                <InputPersen
                  nilai={draf?.[item.id] ?? item.persen}
                  label={`Biaya ${item.nama}`}
                  disabled={simpan.isPending}
                  onUbah={(persen) => setDraf((sekarang) => ({ ...(sekarang ?? {}), [item.id]: persen }))}
                />
              </li>
            ))}
          </ul>
          <div className="flex gap-2">
            <Button type="button" variant="ghost" className="min-w-0 flex-1" disabled={simpan.isPending} onClick={tutup}>
              Batal
            </Button>
            <Button type="submit" className="min-w-0 flex-1" disabled={simpan.isPending || !kotor}>
              {simpan.isPending ? "Menyimpan..." : "Simpan"}
            </Button>
          </div>
        </form>
      )}
    </Sheet>
  )
}
