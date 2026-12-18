import { useCallback, useEffect, useState } from 'react'

/** Màu chủ đạo: một màu đặc hoặc gradient hai màu. */
export type Brand = { mode: 'solid' | 'gradient'; from: string; to: string }

export const DEFAULT_BRAND: Brand = { mode: 'gradient', from: '#7c3aed', to: '#f97316' }

const KEY = 'brand'
const HEX = /^#[0-9a-f]{6}$/i

function load(): Brand {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<Brand> | null
    if (raw && (raw.mode === 'solid' || raw.mode === 'gradient') && HEX.test(raw.from ?? '') && HEX.test(raw.to ?? ''))
      return raw as Brand
  } catch { /* dữ liệu hỏng: dùng mặc định */ }
  return DEFAULT_BRAND
}

const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)

function hue(hex: string) {
  const [r, g, b] = rgb(hex)
  const max = Math.max(r, g, b)
  const d = max - Math.min(r, g, b)
  if (!d) return 300
  const h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4
  return Math.round((h * 60 + 360) % 360)
}

const luminance = (hex: string) => {
  const [r, g, b] = rgb(hex).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

export const brandCss = (b: Brand) =>
  b.mode === 'solid' ? `linear-gradient(135deg, ${b.from}, ${b.from})` : `linear-gradient(135deg in oklch, ${b.from}, ${b.to})`

function apply(brand: Brand) {
  const style = document.documentElement.style
  const isDefault = brand === DEFAULT_BRAND
  const props = ['--brand-gradient', '--brand-1', '--brand-2', '--hue', '--primary', '--ring', '--primary-foreground', '--sidebar-primary', '--sidebar-primary-foreground']
  if (isDefault) {
    props.forEach((p) => style.removeProperty(p))
    return
  }
  const to = brand.mode === 'solid' ? brand.from : brand.to
  const solid = brand.mode === 'solid' ? brand.from : `color-mix(in oklch, ${brand.from}, ${to})`
  const light = (luminance(brand.from) + luminance(to)) / 2 > 0.45
  const fg = light ? '#1f1300' : '#ffffff'
  style.setProperty('--brand-gradient', brandCss(brand))
  style.setProperty('--brand-1', brand.from)
  style.setProperty('--brand-2', to)
  style.setProperty('--hue', String(hue(brand.from)))
  style.setProperty('--primary', solid)
  style.setProperty('--ring', solid)
  style.setProperty('--primary-foreground', fg)
  style.setProperty('--sidebar-primary', solid)
  style.setProperty('--sidebar-primary-foreground', fg)
}

export function useBrand() {
  const [brand, setBrandState] = useState<Brand>(load)

  useEffect(() => { apply(brand) }, [brand])

  const setBrand = useCallback((next: Brand) => {
    const isDefault = JSON.stringify(next) === JSON.stringify(DEFAULT_BRAND)
    if (isDefault) localStorage.removeItem(KEY)
    else localStorage.setItem(KEY, JSON.stringify(next))
    setBrandState(isDefault ? DEFAULT_BRAND : next)
  }, [])

  return { brand, setBrand, reset: () => setBrand(DEFAULT_BRAND) }
}
