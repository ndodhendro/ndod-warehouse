import { useQuery } from "@tanstack/react-query"
import { getBarang, getDus, listBarang, listDus, listEcommerce, listIsiDus, listRiwayat, listSebaran, listStokDus, listSusunan, listTransaksiPengeluaran, listTransaksiPesanan, ringkasLaba } from "./api"
import { supabaseConfigured } from "./supabase"

const siap = supabaseConfigured()

export function useDusList() {
  return useQuery({ queryKey: ["dus"], queryFn: listDus, enabled: siap })
}

export function useDus(id: string | undefined) {
  return useQuery({
    queryKey: ["dus", id],
    queryFn: () => getDus(id!),
    enabled: siap && Boolean(id),
  })
}

export function useIsiDus(id: string | undefined) {
  return useQuery({
    queryKey: ["dus", id, "isi"],
    queryFn: () => listIsiDus(id!),
    enabled: siap && Boolean(id),
    refetchOnWindowFocus: false,
  })
}

export function useBarangList() {
  return useQuery({ queryKey: ["barang"], queryFn: listBarang, enabled: siap })
}

export function useBarang(id: string | undefined) {
  return useQuery({
    queryKey: ["barang", id],
    queryFn: () => getBarang(id!),
    enabled: siap && Boolean(id),
  })
}

export function useSebaran(id: string | undefined) {
  return useQuery({
    queryKey: ["barang", id, "sebaran"],
    queryFn: () => listSebaran(id!),
    enabled: siap && Boolean(id),
  })
}

export function useRiwayat() {
  return useQuery({ queryKey: ["riwayat"], queryFn: listRiwayat, enabled: siap })
}

export function useLaba() {
  return useQuery({ queryKey: ["laba"], queryFn: ringkasLaba, enabled: siap })
}

export function useSusunan() {
  return useQuery({ queryKey: ["susunan"], queryFn: listSusunan, enabled: siap })
}

export function useStokDus() {
  return useQuery({ queryKey: ["stok-dus"], queryFn: listStokDus, enabled: siap })
}

export function useEcommerce() {
  return useQuery({ queryKey: ["ecommerce"], queryFn: listEcommerce, enabled: siap })
}

export function useRiwayatPengeluaran() {
  return useQuery({ queryKey: ["riwayat-pengeluaran"], queryFn: listTransaksiPengeluaran, enabled: siap })
}

export function useTransaksiPesanan() {
  return useQuery({ queryKey: ["transaksi-pesanan"], queryFn: listTransaksiPesanan, enabled: siap })
}
