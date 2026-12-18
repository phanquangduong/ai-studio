import type { SVGProps } from 'react'

/** Bộ icon SVG nhiều màu cho thanh điều hướng (khung 32x32). */
type P = SVGProps<SVGSVGElement>
const base = { viewBox: '0 0 32 32', fill: 'none', 'aria-hidden': true } as const

export const IdeaIcon = (p: P) => (
  <svg {...base} {...p}>
    <g stroke="#f59e0b" strokeWidth="2" strokeLinecap="round"><path d="M16 2v3M5 6l2 2M27 6l-2 2M2 15h3M27 15h3" /></g>
    <path d="M16 6a8 8 0 0 0-4.5 14.6c.9.7 1.5 1.6 1.5 2.7V24h6v-.7c0-1.1.6-2 1.5-2.7A8 8 0 0 0 16 6Z" fill="#fde047" stroke="#eab308" strokeWidth="1.5" />
    <path d="M13 12a4 4 0 0 1 3-2.5" stroke="#fff" strokeWidth="1.6" strokeLinecap="round" />
    <rect x="12" y="25" width="8" height="3" rx="1.5" fill="#94a3b8" />
    <rect x="13.5" y="28" width="5" height="2" rx="1" fill="#64748b" />
  </svg>
)

export const ScriptIcon = (p: P) => (
  <svg {...base} {...p}>
    <rect x="5" y="3" width="18" height="25" rx="3" fill="#e0f2fe" stroke="#38bdf8" strokeWidth="1.5" />
    <path d="M9 10h10M9 15h10M9 20h6" stroke="#0284c7" strokeWidth="1.8" strokeLinecap="round" />
    <path d="m27 12-9.5 9.5-1.5 5 5-1.5L30.5 15.5Z" fill="#fb923c" stroke="#ea580c" strokeWidth="1.2" strokeLinejoin="round" />
    <path d="m25 14 3 3" stroke="#fde68a" strokeWidth="1.6" />
  </svg>
)

export const BoardIcon = (p: P) => (
  <svg {...base} {...p}>
    <rect x="2" y="5" width="28" height="22" rx="3" fill="#1e293b" />
    <rect x="5" y="8" width="10" height="7" rx="1.5" fill="#38bdf8" />
    <rect x="17" y="8" width="10" height="7" rx="1.5" fill="#fbbf24" />
    <rect x="5" y="17" width="10" height="7" rx="1.5" fill="#f472b6" />
    <rect x="17" y="17" width="10" height="7" rx="1.5" fill="#4ade80" />
  </svg>
)

export const VoiceIcon = (p: P) => (
  <svg {...base} {...p}>
    <rect x="11" y="2" width="10" height="17" rx="5" fill="#f87171" stroke="#dc2626" strokeWidth="1.5" />
    <path d="M14 7h4M14 10h4M14 13h4" stroke="#fecaca" strokeWidth="1.4" strokeLinecap="round" />
    <path d="M6 15a10 10 0 0 0 20 0" stroke="#3b82f6" strokeWidth="2.2" strokeLinecap="round" />
    <path d="M16 25v4M11 29.5h10" stroke="#475569" strokeWidth="2.2" strokeLinecap="round" />
  </svg>
)

export const PictureIcon = (p: P) => (
  <svg {...base} {...p}>
    <rect x="3" y="5" width="26" height="22" rx="3.5" fill="#bae6fd" stroke="#0ea5e9" strokeWidth="1.5" />
    <circle cx="22" cy="12" r="3.2" fill="#fbbf24" />
    <path d="M3 24l7.5-8 6 6 4-4 8.5 8v1a3.5 3.5 0 0 1-3.5 3.5h-19A3.5 3.5 0 0 1 3 27Z" fill="#22c55e" />
    <path d="M13 27l7.5-7 8.5 8" fill="#16a34a" />
  </svg>
)

export const ClapperIcon = (p: P) => (
  <svg {...base} {...p}>
    <rect x="3" y="13" width="26" height="15" rx="2.5" fill="#fb923c" stroke="#c2410c" strokeWidth="1.5" />
    <path d="M3.5 6.5 28 3l1 6-24.5 3.5Z" fill="#1e293b" />
    <path d="M9 5.7l3 4.7M15 4.8l3 4.7M21 3.9l3 4.7" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" />
    <path d="M10 20h12M10 24h8" stroke="#fff7ed" strokeWidth="1.8" strokeLinecap="round" />
  </svg>
)

export const LayersIcon = (p: P) => (
  <svg {...base} {...p}>
    <path d="M16 20 3 14l13-6 13 6Z" fill="#a78bfa" stroke="#7c3aed" strokeWidth="1.3" strokeLinejoin="round" />
    <path d="M3 19l13 6 13-6" stroke="#3b82f6" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
    <path d="M3 24l13 6 13-6" stroke="#14b8a6" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
    <path d="M10 13l6-2.8 6 2.8" stroke="#ede9fe" strokeWidth="1.4" strokeLinecap="round" />
  </svg>
)

export const PublishIcon = (p: P) => (
  <svg {...base} {...p}>
    <path d="M29 3 3 13l9 3.5L29 3Z" fill="#4ade80" stroke="#16a34a" strokeWidth="1.3" strokeLinejoin="round" />
    <path d="M12 16.5V27l4.5-5L29 3Z" fill="#22c55e" stroke="#16a34a" strokeWidth="1.3" strokeLinejoin="round" />
    <path d="M12 16.5 29 3 16.5 22" stroke="#bbf7d0" strokeWidth="1.2" strokeLinejoin="round" />
  </svg>
)

export const LogoIcon = ClapperIcon

export const SunIcon = (p: P) => (
  <svg {...base} {...p}>
    <g stroke="#f59e0b" strokeWidth="2.4" strokeLinecap="round"><path d="M16 2v4M16 26v4M2 16h4M26 16h4M6 6l3 3M23 23l3 3M26 6l-3 3M9 23l-3 3" /></g>
    <circle cx="16" cy="16" r="6.5" fill="#fde047" stroke="#f59e0b" strokeWidth="1.5" />
  </svg>
)

export const MoonIcon = (p: P) => (
  <svg {...base} {...p}>
    <path d="M26 20.5A11 11 0 0 1 11.5 6 11 11 0 1 0 26 20.5Z" fill="#fcd34d" stroke="#f59e0b" strokeWidth="1.5" strokeLinejoin="round" />
    <circle cx="19" cy="21" r="1.5" fill="#f59e0b" opacity=".5" />
    <circle cx="14" cy="15" r="1.1" fill="#f59e0b" opacity=".5" />
  </svg>
)

export const SpeakerIcon = (p: P) => (
  <svg {...base} {...p}>
    <path d="M4 12h5l7-6v20l-7-6H4Z" fill="#60a5fa" stroke="#2563eb" strokeWidth="1.5" strokeLinejoin="round" />
    <path d="M20 11a7 7 0 0 1 0 10" stroke="#f97316" strokeWidth="2.2" strokeLinecap="round" />
    <path d="M23.5 7a12 12 0 0 1 0 18" stroke="#fbbf24" strokeWidth="2.2" strokeLinecap="round" />
  </svg>
)

export const CaptionIcon = (p: P) => (
  <svg {...base} {...p}>
    <rect x="2" y="6" width="28" height="20" rx="4" fill="#fde68a" stroke="#f59e0b" strokeWidth="1.5" />
    <path d="M7 15h8M18 15h7M7 20h4M14 20h11" stroke="#b45309" strokeWidth="2.2" strokeLinecap="round" />
  </svg>
)

export const PaletteIcon = (p: P) => (
  <svg {...base} {...p}>
    <path d="M16 3C8.8 3 3 8.4 3 15c0 6.3 5 11 11 11 2.4 0 3-1.4 2.4-2.8-.7-1.7.4-3.2 2.4-3.2H24c2.8 0 5-2 5-4.6C29 8.2 23.3 3 16 3Z" fill="#fde68a" stroke="#d97706" strokeWidth="1.5" strokeLinejoin="round" />
    <circle cx="9.5" cy="14" r="2.3" fill="#ef4444" />
    <circle cx="14" cy="8.8" r="2.3" fill="#3b82f6" />
    <circle cx="20.5" cy="9.5" r="2.3" fill="#22c55e" />
    <circle cx="23.5" cy="15" r="2.3" fill="#a855f7" />
  </svg>
)
