import { useMemo } from "react"
import { Link } from "react-router-dom"
import { TrendingUp } from "lucide-react"
import { SetupCard } from "../components/SetupCard"
import { Card, EmptyState, ErrorBox, kelasAreaMuat, Loading, PageHeader } from "../components/ui"
import type { JejakLaba } from "../lib/api"
import { formatAngka, formatRupiah, labelJenis } from "../lib/format"
import { useLaba } from "../lib/queries"
import { supabaseConfigured } from "../lib/supabase"
import { kelasTeksJenis } from "../lib/warna"

type BarisLaba = {
  kunci: string
  barangId: string | null
  label: string
  jenis: JejakLaba["jenis"]
  jumlah: number
  nilai: number
}

function kelompokkan(jejak: JejakLaba[]) {
  const peta = new Map<string, BarisLaba>()
  for (const item of jejak) {
    const kunci = item.barangId ?? item.label
    const ada = peta.get(kunci)
    const nilai = item.jumlah * item.harga
    if (ada) {
      ada.jumlah += item.jumlah
      ada.nilai += nilai
      continue
    }
    peta.set(kunci, {
      kunci,
      barangId: item.barangId,
      label: item.label,
      jenis: item.jenis,
      jumlah: item.jumlah,
      nilai,
    })
  }
  return [...peta.values()].sort((a, b) => b.nilai - a.nilai || a.label.localeCompare(b.label, "id"))
}

export function HalamanLaba() {
  const siap = supabaseConfigured()
  const query = useLaba()
  const jejak = query.data ?? []
  const baris = useMemo(() => kelompokkan(jejak), [jejak])
  const total = baris.reduce((jumlah, item) => jumlah + item.nilai, 0)
  const pcs = baris.reduce((jumlah, item) => jumlah + item.jumlah, 0)

  return (
    <div className={siap && query.isLoading ? `relative ${kelasAreaMuat}` : undefined}>
      <PageHeader icon={TrendingUp} title="Laba" subtitle="" />
      {!siap ? (
        <SetupCard />
      ) : query.isLoading ? (
        <div className="absolute inset-0 flex items-center justify-center">
          <Loading letak="baris" />
        </div>
      ) : query.error ? (
        <ErrorBox error={query.error} />
      ) : jejak.length === 0 ? (
        <EmptyState title="Belum ada laba" body="Nilai pesanan yang sudah keluar akan tampil di sini." />
      ) : (
        <>
          <Card className="mb-4 p-5">
            <p className="text-sm text-mist-400">Total pesanan</p>
            <p className="mt-1 text-2xl font-semibold tabular-nums text-green-400">{formatRupiah(total)}</p>
            <p className="mt-1 text-sm text-mist-500">{formatAngka(pcs)} pcs</p>
          </Card>
          <div className="space-y-2">
            {baris.map((item) => (
              <Card key={item.kunci} className="px-4 py-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    {item.jenis && <p className={`text-xs uppercase tracking-[0.14em] ${kelasTeksJenis[item.jenis]}`}>{labelJenis(item.jenis)}</p>}
                    <p className="mt-1 truncate font-semibold">
                      {item.barangId ? <Link to={`/barang/${item.barangId}`}>{item.label}</Link> : item.label}
                    </p>
                    <p className="mt-1 text-sm text-mist-500">{formatAngka(item.jumlah)} pcs</p>
                  </div>
                  <p className="font-semibold tabular-nums text-green-400">{formatRupiah(item.nilai)}</p>
                </div>
              </Card>
            ))}
          </div>
        </>
      )}
    </div>
  )
}
