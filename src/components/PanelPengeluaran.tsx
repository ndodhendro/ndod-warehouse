import { useRef, useState, type Dispatch, type SetStateAction } from "react"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { Plus, Trash2 } from "lucide-react"
import { catatPengeluaran } from "../lib/api"
import { useDrafPengeluaran } from "../lib/drafPengeluaran"
import { pesanError } from "../lib/errors"
import { formatRupiah, normTeks } from "../lib/format"
import { useSesi } from "../lib/sesi"
import type { BarisPengeluaran } from "../types"
import { InputHarga } from "./Harga"
import { Button, Card, useBatalkan, useConfirm, useToast } from "./ui"

const BARIS_MAKS = 100

export function PanelPengeluaran() {
  const sesi = useSesi()
  const [baris, setBaris] = useDrafPengeluaran(sesi.email ?? "")
  return <CatatPengeluaran baris={baris} setBaris={setBaris} />
}

function CatatPengeluaran({
  baris,
  setBaris,
}: {
  baris: BarisPengeluaran[]
  setBaris: Dispatch<SetStateAction<BarisPengeluaran[]>>
}) {
  const toast = useToast()
  const confirm = useConfirm()
  const batalkan = useBatalkan()
  const qc = useQueryClient()
  const [nama, setNama] = useState("")
  const [nominal, setNominal] = useState(0)
  const [kunciHarga, setKunciHarga] = useState(0)
  const hargaAktif = useRef(0)
  const total = baris.reduce((jumlah, item) => jumlah + item.nominal, 0)

  const simpan = useMutation({
    mutationFn: (daftar: { nama: string; nominal: number }[]) => catatPengeluaran(daftar),
    onSuccess: async () => {
      hargaAktif.current += 1
      setKunciHarga(hargaAktif.current)
      setNama("")
      setNominal(0)
      setBaris([])
      await qc.invalidateQueries({ queryKey: ["riwayat-pengeluaran"] })
      toast("Pengeluaran dicatat.")
    },
    onError: (error) => toast(pesanError(error), "err"),
  })

  function kosongkanForm() {
    hargaAktif.current += 1
    setKunciHarga(hargaAktif.current)
    setNama("")
    setNominal(0)
  }

  function tambahBaris() {
    const judul = normTeks(nama)
    if (!judul || judul.length > 80 || nominal < 1 || simpan.isPending) return
    if (baris.length >= BARIS_MAKS) {
      toast("Terlalu banyak baris pengeluaran.")
      return
    }
    setBaris((sekarang) => [...sekarang, { id: crypto.randomUUID(), nama: judul, nominal }])
    kosongkanForm()
  }

  async function hapusBaris(id: string, judul: string) {
    const boleh = await confirm({
      title: "Hapus dari pengeluaran?",
      body: `${judul} akan dikeluarkan dari daftar pengeluaran.`,
      confirmLabel: "Hapus",
      danger: true,
    })
    if (boleh) setBaris((sekarang) => sekarang.filter((item) => item.id !== id))
  }

  async function kirim() {
    const isi = baris.map((item) => `${item.nama}, ${formatRupiah(item.nominal)}`).join("\n")
    const boleh = await confirm({
      title: "Catat pengeluaran?",
      body: `${isi}\n\nTotal ${formatRupiah(total)}`,
      confirmLabel: "Submit",
    })
    if (boleh) simpan.mutate(baris.map((item) => ({ nama: item.nama, nominal: item.nominal })))
  }

  const judul = normTeks(nama)
  const siapTambah = Boolean(judul) && judul.length <= 80 && nominal >= 1 && !simpan.isPending && baris.length < BARIS_MAKS

  return (
    <div>
      <form
        className="flex flex-col gap-2 md:flex-row md:items-center"
        onSubmit={(event) => {
          event.preventDefault()
          tambahBaris()
        }}
      >
        <input
          value={nama}
          onChange={(event) => setNama(event.target.value)}
          placeholder="Nama pengeluaran"
          maxLength={80}
          aria-label="Nama pengeluaran"
          disabled={simpan.isPending}
          className="field min-w-0 flex-1 disabled:opacity-50"
        />
        <div className="min-w-0 md:w-44">
          <InputHarga
            key={kunciHarga}
            nilai={nominal}
            label="Nominal pengeluaran"
            className="text-red-400"
            onUbah={(nilai) => {
              if (hargaAktif.current !== kunciHarga) return
              setNominal(nilai)
            }}
          />
        </div>
        <Button type="submit" variant="ghost" className="shrink-0 px-3" disabled={!siapTambah}>
          <Plus size={18} />
          Tambah
        </Button>
      </form>
      {baris.length === 0 ? (
        <p className="px-4 py-6 text-center text-sm text-mist-400">Belum ada pengeluaran. Catat belanja peralatan operasional yang tidak menempel pada pesanan.</p>
      ) : (
        <>
          <Card className="mt-4">
            <ul className="divide-y divide-white/5">
              {baris.map((item) => (
                <li key={item.id} className="flex items-center gap-2 px-2 py-3 md:px-4">
                  <span className="min-w-0 flex-1 truncate font-medium">{item.nama}</span>
                  <span className="shrink-0 text-sm font-semibold tabular-nums text-red-400 md:text-base">{formatRupiah(item.nominal)}</span>
                  <button
                    type="button"
                    className="grid h-8 w-8 shrink-0 place-items-center text-amber-400 disabled:opacity-40 md:h-11 md:w-11"
                    aria-label={`Hapus ${item.nama}`}
                    disabled={simpan.isPending}
                    onClick={() => void hapusBaris(item.id, item.nama)}
                  >
                    <Trash2 className="size-4 md:size-[18px]" />
                  </button>
                </li>
              ))}
            </ul>
            <div className="flex items-center justify-between border-t border-white/5 px-2 py-3 text-sm md:px-4">
              <span className="text-mist-500">Total pengeluaran</span>
              <span className="text-base font-semibold tabular-nums text-red-400">{formatRupiah(total)}</span>
            </div>
          </Card>
          <div className="mt-6 flex gap-2">
            <Button
              type="button"
              variant="ghost"
              className="min-w-0 flex-1"
              disabled={simpan.isPending}
              onClick={() =>
                void batalkan(() => {
                  setBaris([])
                  kosongkanForm()
                }, true)
              }
            >
              Batal
            </Button>
            <Button type="button" className="min-w-0 flex-1 whitespace-normal px-3 text-center leading-tight" disabled={simpan.isPending} onClick={() => void kirim()}>
              <span className="min-w-0">{simpan.isPending ? "Menyimpan..." : "Submit"}</span>
            </Button>
          </div>
        </>
      )}
    </div>
  )
}
