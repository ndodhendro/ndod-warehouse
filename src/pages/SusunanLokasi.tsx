import { useMemo } from "react"
import { Layers, MapPin } from "lucide-react"
import { SetupCard } from "../components/SetupCard"
import { Card, EmptyState, ErrorBox, kelasAreaMuat, LinkButton, Loading, PageHeader } from "../components/ui"
import { bandingKode, formatAngka } from "../lib/format"
import { useDusList } from "../lib/queries"
import { supabaseConfigured } from "../lib/supabase"

function sampel(kode: string) {
  return kode.trim().toUpperCase().startsWith("S")
}

function tautanSusunan(lokasi: string) {
  const params = new URLSearchParams({ lokasi })
  return `/dus/susunan/atur?${params.toString()}`
}

export function SusunanLokasi() {
  const siap = supabaseConfigured()
  const query = useDusList()
  const daftar = useMemo(() => {
    const jumlah = new Map<string, number>()
    for (const item of query.data ?? []) {
      if (sampel(item.kode) || !item.lokasi) continue
      jumlah.set(item.lokasi, (jumlah.get(item.lokasi) ?? 0) + 1)
    }
    return [...jumlah.entries()].sort((a, b) => bandingKode(a[0], b[0]))
  }, [query.data])

  return (
    <div className={siap && query.isLoading ? `relative ${kelasAreaMuat}` : undefined}>
      <PageHeader icon={Layers} title="Susunan" subtitle="" back="/dus" />
      {!siap ? (
        <SetupCard />
      ) : query.isLoading ? (
        <div className="absolute inset-0 flex items-center justify-center">
          <Loading letak="baris" />
        </div>
      ) : query.error ? (
        <ErrorBox error={query.error} />
      ) : daftar.length === 0 ? (
        <EmptyState title="Belum ada lokasi" body="Isi lokasi pada dus selain dus S, lalu susun dus di lokasi itu." action={<LinkButton to="/dus">Ke daftar dus</LinkButton>} />
      ) : (
        <Card className="divide-y divide-white/5">
          {daftar.map(([lokasi, jumlah]) => (
            <div key={lokasi} className="flex items-center gap-3 px-4 py-3">
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-1 font-semibold">
                  <MapPin size={14} className="shrink-0 text-amber-300" />
                  <span className="truncate">{lokasi}</span>
                </span>
                <span className="mt-1 block text-sm text-mist-500">{formatAngka(jumlah)} dus</span>
              </span>
              <LinkButton to={tautanSusunan(lokasi)} className="px-3">Susunan</LinkButton>
            </div>
          ))}
        </Card>
      )}
    </div>
  )
}
