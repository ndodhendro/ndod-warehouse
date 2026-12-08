import type { JenisBarang } from "../types"

export const warnaJenis: Record<JenisBarang, string> = {
  tas: "#ff7d66",
  botol: "#8ee0cb",
  kotak: "#d7c4f5",
}

export const kelasTeksJenis: Record<JenisBarang, string> = {
  tas: "font-semibold text-amber-300",
  botol: "font-semibold text-teal-300",
  kotak: "font-semibold text-lilac-300",
}

const peta: Record<string, string> = {
  "astronot blue": "#9eb6ff",
  "baby pink": "#ffb7d5",
  "bear blue": "#9eb6ff",
  "bear pink": "#ff9ec4",
  "bear purple": "#d4b4ff",
  "biru terang": "#7ecbff",
  black: "#d8d8d8",
  "black white": "#f2f2f2",
  blue: "#9eb6ff",
  brown: "#e2b08a",
  "care bears blue": "#9eb6ff",
  "care bears pink": "#ff9ec4",
  "care bears purple": "#d4b4ff",
  cream: "#f6e7c8",
  "cream brown": "#e8c9a0",
  gray: "#c5ccc8",
  green: "#8ee0a0",
  "lime green": "#d4f56a",
  "little pony pink": "#ff9ec4",
  maroon: "#f0a0aa",
  "melody pink": "#ff9ec4",
  "mickey blue": "#9eb6ff",
  mint: "#8eecd4",
  "mint green": "#8ee8b8",
  "mint tosca": "#7ee4e6",
  "my melody pink": "#ff9ec4",
  navy: "#9bb0dc",
  "off white": "#f7f4ee",
  "olive green": "#c9d48a",
  pink: "#ff9ec4",
  "pink purple": "#e4b0ea",
  purple: "#d4b4ff",
  red: "#ff9a9a",
  "sophia pink": "#ff9ec4",
  "unicorn pink": "#ff9ec4",
  white: "#f4f4f2",
  "white/cream": "#f7edd8",
  yellow: "#f6e08a",
  yelllow: "#f6e08a",
}

export function warnaTeks(nama: string) {
  return peta[nama.trim().replace(/\s+/g, " ").toLowerCase()]
}
