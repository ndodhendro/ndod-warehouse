import { useEffect, useRef, type RefObject } from "react"

// Fokus saat jari masih menekan membuat keyboard ponsel muncul lalu langsung tertutup.
// Fokus ditunda sampai jari diangkat.
const jarakGulir = 8

export function useFokusSetelahJariLepas(
  input: RefObject<HTMLInputElement | null>,
  aksi?: {
    saatMulai?: () => void
    saatSudahFokus?: () => void
    saatGulir?: () => void
  },
) {
  const sedangMenekan = useRef(false)
  const saatMulai = useRef(aksi?.saatMulai)
  const saatSudahFokus = useRef(aksi?.saatSudahFokus)
  const saatGulir = useRef(aksi?.saatGulir)
  saatMulai.current = aksi?.saatMulai
  saatSudahFokus.current = aksi?.saatSudahFokus
  saatGulir.current = aksi?.saatGulir

  useEffect(() => {
    const dariRef = input.current
    if (!dariRef) return
    const bidang: HTMLInputElement = dariRef

    function diDalam(x: number, y: number) {
      const batas = bidang.getBoundingClientRect()
      return x >= batas.left && x <= batas.right && y >= batas.top && y <= batas.bottom
    }

    function tandaiBelumFokus() {
      if (document.activeElement === bidang) return false
      sedangMenekan.current = true
      return true
    }

    function tekanPointer(event: PointerEvent) {
      if (event.pointerType === "mouse") return
      saatMulai.current?.()
      if (!tandaiBelumFokus()) return
      event.preventDefault()
    }

    function tekanSentuh(event: TouchEvent) {
      saatMulai.current?.()
      if (!tandaiBelumFokus()) return
      event.preventDefault()
    }

    function selesai(x: number, y: number) {
      if (!sedangMenekan.current) return
      sedangMenekan.current = false
      if (!diDalam(x, y)) return
      if (document.activeElement !== bidang) bidang.focus({ preventScroll: true })
      saatSudahFokus.current?.()
    }

    function lepas(event: TouchEvent) {
      const titik = event.changedTouches[0]
      if (!titik) {
        sedangMenekan.current = false
        return
      }
      selesai(titik.clientX, titik.clientY)
    }

    function lepasPointer(event: PointerEvent) {
      if (event.pointerType === "mouse" || event.pointerType === "touch") return
      selesai(event.clientX, event.clientY)
    }

    function batal() {
      sedangMenekan.current = false
    }

    let melacak = false
    let awalX = 0
    let awalY = 0

    function tutupKarenaGulir() {
      if (document.activeElement !== bidang) return
      saatGulir.current?.()
      bidang.blur()
    }

    function mulaiJejak(event: TouchEvent) {
      const titik = event.touches[0]
      if (!titik || document.activeElement !== bidang) {
        melacak = false
        return
      }
      melacak = true
      awalX = titik.clientX
      awalY = titik.clientY
    }

    function gerak(event: TouchEvent) {
      if (!melacak) return
      const titik = event.touches[0]
      if (!titik) return
      if (Math.hypot(titik.clientX - awalX, titik.clientY - awalY) < jarakGulir) return
      melacak = false
      tutupKarenaGulir()
    }

    function selesaiJejak() {
      melacak = false
    }

    bidang.addEventListener("pointerdown", tekanPointer)
    bidang.addEventListener("touchstart", tekanSentuh, { passive: false })
    bidang.addEventListener("touchend", lepas)
    bidang.addEventListener("pointerup", lepasPointer)
    bidang.addEventListener("pointercancel", batal)
    bidang.addEventListener("touchcancel", batal)
    document.addEventListener("touchstart", mulaiJejak, { passive: true })
    document.addEventListener("touchmove", gerak, { passive: true })
    document.addEventListener("touchend", selesaiJejak)
    document.addEventListener("touchcancel", selesaiJejak)
    document.addEventListener("wheel", tutupKarenaGulir, { passive: true })
    return () => {
      bidang.removeEventListener("pointerdown", tekanPointer)
      bidang.removeEventListener("touchstart", tekanSentuh)
      bidang.removeEventListener("touchend", lepas)
      bidang.removeEventListener("pointerup", lepasPointer)
      bidang.removeEventListener("pointercancel", batal)
      bidang.removeEventListener("touchcancel", batal)
      document.removeEventListener("touchstart", mulaiJejak)
      document.removeEventListener("touchmove", gerak)
      document.removeEventListener("touchend", selesaiJejak)
      document.removeEventListener("touchcancel", selesaiJejak)
      document.removeEventListener("wheel", tutupKarenaGulir)
    }
  }, [input])

  return sedangMenekan
}
