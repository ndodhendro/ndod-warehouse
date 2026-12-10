import { useMutation, useQueryClient } from "@tanstack/react-query"
import { TrendingUp } from "lucide-react"
import { SetupCard } from "../components/SetupCard"
import { Button, Card, ErrorBox, kelasAreaMuat, Loading, PageHeader, cn, useConfirm, useToast } from "../components/ui"
import { catatAlokasiLaba } from "../lib/api"
import { pesanError } from "../lib/errors"
import { formatPersen, formatRupiah, formatWaktu } from "../lib/format"
import { useLaba } from "../lib/queries"
import { supabaseConfigured } from "../lib/supabase"

const pemegang = [
  { nama: "Rosmawati", persen: 50, basis: 5000 },
  { nama: "Hendro", persen: 37.5, basis: 3750 },
  { nama: "Ng So Ngo", persen: 12.5, basis: 1250 },
] as const

function bagiNet(net: number) {
  const bagian = pemegang.map((orang) => Math.trunc((net * orang.basis) / 10000))
  const sisa = net - bagian.reduce((jumlah, nilai) => jumlah + nilai, 0)
  bagian[0] += sisa
  return pemegang.map((orang, indeks) => ({ nama: orang.nama, persen: orang.persen, jumlah: bagian[indeks] ?? 0 }))
}

function kelasNet(nilai: number) {
  return nilai > 0 ? "text-green-400" : "text-red-400"
}

export function HalamanLaba() {
  const siap = supabaseConfigured()
  const query = useLaba()
  const toast = useToast()
  const confirm = useConfirm()
  const qc = useQueryClient()
  const income = query.data?.income ?? 0
  const expense = query.data?.expense ?? 0
  const net = query.data?.net ?? 0
  const riwayat = query.data?.alokasi ?? []
  const sudah = riwayat.reduce((jumlah, item) => jumlah + item.nominal, 0)
  const sisa = net - sudah
  const alokasi = bagiNet(sisa)
  const simpan = useMutation({
    mutationFn: catatAlokasiLaba,
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ["laba"] })
      toast("Alokasi dicatat.")
    },
    onError: (error) => toast(pesanError(error), "err"),
  })

  async function catat() {
    const isi = alokasi.map((orang) => `${orang.nama}, ${formatRupiah(orang.jumlah)}`).join("\n")
    const boleh = await confirm({
      title: "Catat alokasi?",
      body: `${isi}\n\nTotal ${formatRupiah(sisa)}\n\nIni memakai 100% sisa dana.`,
      confirmLabel: "Alokasi",
    })
    if (boleh) simpan.mutate()
  }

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
      ) : (
        <>
          <Card className="divide-y divide-white/5">
            {pemegang.map((orang) => (
              <div key={orang.nama} className="flex items-center justify-between gap-3 px-4 py-3">
                <span className="min-w-0 truncate font-semibold">{orang.nama}</span>
                <span className="shrink-0 tabular-nums text-mist-300">{formatPersen(orang.persen)}</span>
              </div>
            ))}
          </Card>
          <Card className="mt-4 space-y-4 p-5">
            <div>
              <p className="text-sm text-mist-400">Total income</p>
              <p className="mt-1 text-2xl font-semibold tabular-nums text-green-400">{formatRupiah(income)}</p>
            </div>
            <div>
              <p className="text-sm text-mist-400">Total expense</p>
              <p className="mt-1 text-2xl font-semibold tabular-nums text-red-400">{formatRupiah(expense)}</p>
            </div>
            <div>
              <p className="text-sm text-mist-400">Total net income</p>
              <p className={cn("mt-1 text-2xl font-semibold tabular-nums", kelasNet(net))}>{formatRupiah(net)}</p>
            </div>
          </Card>
          <Card className="mt-4 px-4 py-3">
            <div className="flex items-center justify-between gap-3">
              <span className="text-sm text-mist-400">Sisa dana</span>
              <span className={cn("font-semibold tabular-nums", kelasNet(sisa))}>{formatRupiah(sisa)}</span>
            </div>
            <div className="mt-2 divide-y divide-white/5">
              {alokasi.map((orang) => (
                <div key={orang.nama} className="flex items-center justify-between gap-3 py-3">
                  <span className="min-w-0">
                    <span className="block truncate font-semibold">{orang.nama}</span>
                    <span className="block text-sm text-mist-500">{formatPersen(orang.persen)}</span>
                  </span>
                  <span className={cn("shrink-0 font-semibold tabular-nums", kelasNet(orang.jumlah))}>{formatRupiah(orang.jumlah)}</span>
                </div>
              ))}
            </div>
            <Button type="button" className="mt-2 w-full" disabled={sisa === 0 || simpan.isPending} onClick={() => void catat()}>
              {simpan.isPending ? "Menyimpan..." : "Catat alokasi"}
            </Button>
          </Card>
          {riwayat.length > 0 && (
            <div className="mt-4 space-y-2">
              {riwayat.map((item) => (
                <Card key={item.id} className="px-4 py-3">
                  <div className="flex items-start justify-between gap-3">
                    <p className="text-xs font-semibold uppercase tracking-[0.14em] text-mist-400">Alokasi</p>
                    <p className="text-xs text-mist-500">{formatWaktu(item.created_at)}</p>
                  </div>
                  <p className={cn("mt-2 text-base font-semibold tabular-nums", kelasNet(item.nominal))}>{formatRupiah(item.nominal)}</p>
                  <ul className="mt-2 divide-y divide-white/5">
                    {item.bagian.map((orang) => (
                      <li key={orang.nama} className="flex items-center justify-between gap-3 py-2 text-sm">
                        <span className="min-w-0 truncate">{orang.nama}</span>
                        <span className={cn("shrink-0 font-semibold tabular-nums", kelasNet(orang.jumlah))}>{formatRupiah(orang.jumlah)}</span>
                      </li>
                    ))}
                  </ul>
                </Card>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  )
}
