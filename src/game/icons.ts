import type { BuildingType } from './types'

function svgToDataUrl(svg: string): string {
  // encode minimal (works well in all modern browsers)
  const cleaned = svg.replace(/\s+/g, ' ').trim()
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(cleaned)}`
}

// Simple, readable icon set (monochrome with accent). We can iterate on style later.
// Each SVG is designed to look good at 32-48px.
const ICON_SVG: Record<BuildingType, string> = {
  base: `
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
    <defs>
      <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stop-color="#fb923c"/>
        <stop offset="1" stop-color="#f97316"/>
      </linearGradient>
    </defs>
    <path d="M12 28 L32 14 L52 28 V54 H12 Z" fill="url(#g)" stroke="rgba(0,0,0,.35)" stroke-width="3" />
    <path d="M22 54 V34 H42 V54" fill="rgba(0,0,0,.18)"/>
    <circle cx="32" cy="30" r="5" fill="rgba(255,255,255,.65)"/>
  </svg>`,
  transporter: `
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
    <path d="M20 18h24v28H20z" fill="#38bdf8" stroke="rgba(0,0,0,.35)" stroke-width="3" rx="8" ry="8"/>
    <path d="M16 30h10M38 30h10" stroke="rgba(255,255,255,.75)" stroke-width="4" stroke-linecap="round"/>
    <circle cx="16" cy="30" r="3" fill="rgba(255,255,255,.75)"/>
    <circle cx="48" cy="30" r="3" fill="rgba(255,255,255,.75)"/>
  </svg>`,
  mine_crystal: `
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
    <path d="M18 26l14-16 14 16-14 28z" fill="#ff4d4d" stroke="rgba(0,0,0,.35)" stroke-width="3"/>
    <path d="M14 48h36v8H14z" fill="rgba(255,255,255,.08)"/>
    <path d="M32 10v44" stroke="rgba(255,255,255,.35)" stroke-width="2"/>
  </svg>`,
  mine_iron: `
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
    <path d="M16 30l10-14h12l10 14-10 18H26z" fill="#9aa0a6" stroke="rgba(0,0,0,.35)" stroke-width="3"/>
    <path d="M20 54h24" stroke="rgba(255,255,255,.25)" stroke-width="4" stroke-linecap="round"/>
  </svg>`,
  mine_wood: `
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
    <path d="M32 10c8 8 12 14 12 22 0 10-8 18-12 22-4-4-12-12-12-22 0-8 4-14 12-22z" fill="#22c55e" stroke="rgba(0,0,0,.35)" stroke-width="3"/>
    <path d="M32 34v22" stroke="#7c2d12" stroke-width="6" stroke-linecap="round"/>
  </svg>`,
  mine_uranium: `
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
    <circle cx="32" cy="32" r="18" fill="#7CFC00" stroke="rgba(0,0,0,.35)" stroke-width="3"/>
    <path d="M32 14v18l12 12" stroke="rgba(0,0,0,.35)" stroke-width="3" fill="none" stroke-linecap="round"/>
    <circle cx="32" cy="32" r="4" fill="rgba(0,0,0,.35)"/>
  </svg>`,
  cannonball_factory: `
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
    <rect x="14" y="18" width="36" height="34" rx="8" fill="#cbd5e1" stroke="rgba(0,0,0,.35)" stroke-width="3"/>
    <circle cx="28" cy="36" r="6" fill="rgba(0,0,0,.35)"/>
    <circle cx="42" cy="40" r="4" fill="rgba(0,0,0,.35)"/>
    <path d="M14 28h36" stroke="rgba(0,0,0,.2)" stroke-width="3"/>
  </svg>`,
  sawmill: `
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
    <rect x="14" y="22" width="36" height="30" rx="10" fill="#34d399" stroke="rgba(0,0,0,.35)" stroke-width="3"/>
    <path d="M22 44l20-20" stroke="rgba(0,0,0,.35)" stroke-width="4" stroke-linecap="round"/>
    <path d="M36 50l14-14" stroke="rgba(0,0,0,.25)" stroke-width="4" stroke-linecap="round"/>
  </svg>`,
  steel_factory: `
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
    <path d="M16 50V22h32v28z" fill="#94a3b8" stroke="rgba(0,0,0,.35)" stroke-width="3"/>
    <path d="M24 22v-8h16v8" fill="#64748b" stroke="rgba(0,0,0,.25)" stroke-width="2"/>
    <path d="M22 38h20" stroke="rgba(255,255,255,.35)" stroke-width="4" stroke-linecap="round"/>
    <path d="M22 46h28" stroke="rgba(255,255,255,.25)" stroke-width="4" stroke-linecap="round"/>
  </svg>`,
  arrow_factory: `
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
    <rect x="14" y="18" width="36" height="34" rx="10" fill="#fbbf24" stroke="rgba(0,0,0,.35)" stroke-width="3"/>
    <path d="M22 42l20-20" stroke="rgba(0,0,0,.35)" stroke-width="4" stroke-linecap="round"/>
    <path d="M40 20l6 6" stroke="rgba(0,0,0,.35)" stroke-width="4" stroke-linecap="round"/>
    <path d="M18 46l6-6" stroke="rgba(0,0,0,.25)" stroke-width="4" stroke-linecap="round"/>
  </svg>`,
  nuclear_reactor: `
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
    <circle cx="32" cy="34" r="18" fill="#7CFC00" stroke="rgba(0,0,0,.35)" stroke-width="3"/>
    <path d="M32 18c4 6 4 12 0 18-4-6-4-12 0-18z" fill="rgba(0,0,0,.35)"/>
    <path d="M20 46c6-4 12-4 18 0-6 4-12 4-18 0z" fill="rgba(0,0,0,.35)"/>
    <path d="M44 46c-6-4-12-4-18 0 6 4 12 4 18 0z" fill="rgba(0,0,0,.35)"/>
  </svg>`,
  shield_generator: `
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
    <path d="M32 10l18 8v16c0 12-8 20-18 22-10-2-18-10-18-22V18z" fill="#60a5fa" stroke="rgba(0,0,0,.35)" stroke-width="3"/>
    <path d="M22 30h20" stroke="rgba(255,255,255,.55)" stroke-width="4" stroke-linecap="round"/>
  </svg>`,
  wall: `
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
    <rect x="12" y="20" width="40" height="34" rx="10" fill="#94a3b8" stroke="rgba(0,0,0,.35)" stroke-width="3"/>
    <path d="M12 34h40M22 20v14M42 20v14" stroke="rgba(0,0,0,.25)" stroke-width="3" stroke-linecap="round"/>
  </svg>`,
  cannon_tower: `
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
    <path d="M26 50h12v-14H26z" fill="#fbbf24" stroke="rgba(0,0,0,.35)" stroke-width="3"/>
    <path d="M22 36h28l-6-10H28z" fill="#f59e0b" stroke="rgba(0,0,0,.35)" stroke-width="3" stroke-linejoin="round"/>
    <circle cx="32" cy="28" r="5" fill="rgba(0,0,0,.35)"/>
  </svg>`,
  arrow_tower: `
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
    <path d="M26 54h12V22H26z" fill="#fbbf24" stroke="rgba(0,0,0,.35)" stroke-width="3"/>
    <path d="M22 22h20l-10-10z" fill="#fde68a" stroke="rgba(0,0,0,.25)" stroke-width="2"/>
    <path d="M22 38h20" stroke="rgba(0,0,0,.35)" stroke-width="4" stroke-linecap="round"/>
  </svg>`,
  lightning_tower: `
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
    <path d="M26 54h12V18H26z" fill="#a78bfa" stroke="rgba(0,0,0,.35)" stroke-width="3"/>
    <path d="M34 14l-6 16h8l-6 20 14-22h-8z" fill="#7CFC00" stroke="rgba(0,0,0,.35)" stroke-width="2" stroke-linejoin="round"/>
  </svg>`,
}

export const BUILDING_ICON_URL: Record<BuildingType, string> = Object.fromEntries(
  Object.entries(ICON_SVG).map(([k, svg]) => [k, svgToDataUrl(svg)]),
) as Record<BuildingType, string>

