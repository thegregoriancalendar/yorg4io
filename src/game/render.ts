import type { BuildingType, GameState, Vec2 } from './types'
import { BUILDINGS, RESOURCE_COLOR, TIER_COLORS } from './defs'
import { clamp, lerp } from './util'

export type RenderConfig = {
  tileSize: number
  icons?: Partial<Record<BuildingType, HTMLImageElement>>
  cameraPx?: Vec2 // top-left of viewport in world pixels
  viewport?: { w: number; h: number } // viewport size in CSS pixels
}

export function tileToPx(p: Vec2, tile: number): { x: number; y: number } {
  return { x: p.x * tile, y: p.y * tile }
}

export function render(ctx: CanvasRenderingContext2D, state: GameState, cfg: RenderConfig): void {
  const tile = cfg.tileSize
  const worldW = state.map.w * tile
  const worldH = state.map.h * tile
  const icons = cfg.icons
  const cam = cfg.cameraPx ?? { x: 0, y: 0 }
  const viewW = cfg.viewport?.w ?? worldW
  const viewH = cfg.viewport?.h ?? worldH

  // Clamp camera so we never show beyond world bounds.
  const camX = clamp(cam.x, 0, Math.max(0, worldW - viewW))
  const camY = clamp(cam.y, 0, Math.max(0, worldH - viewH))
  const toScreenX = (wx: number) => wx - camX
  const toScreenY = (wy: number) => wy - camY

  ctx.clearRect(0, 0, viewW, viewH)
  ctx.fillStyle = '#0b1020'
  ctx.fillRect(0, 0, viewW, viewH)

  const x0 = clamp(Math.floor(camX / tile), 0, state.map.w)
  const x1 = clamp(Math.ceil((camX + viewW) / tile), 0, state.map.w)
  const y0 = clamp(Math.floor(camY / tile), 0, state.map.h)
  const y1 = clamp(Math.ceil((camY + viewH) / tile), 0, state.map.h)

  // grid
  ctx.strokeStyle = 'rgba(255,255,255,0.04)'
  ctx.lineWidth = 1
  for (let x = x0; x <= x1; x++) {
    ctx.beginPath()
    const sx = toScreenX(x * tile) + 0.5
    ctx.moveTo(sx, 0)
    ctx.lineTo(sx, viewH)
    ctx.stroke()
  }
  for (let y = y0; y <= y1; y++) {
    ctx.beginPath()
    const sy = toScreenY(y * tile) + 0.5
    ctx.moveTo(0, sy)
    ctx.lineTo(viewW, sy)
    ctx.stroke()
  }

  // resource nodes
  for (const n of state.resources) {
    const cx = toScreenX((n.pos.x + 0.5) * tile)
    const cy = toScreenY((n.pos.y + 0.5) * tile)
    if (cx < -tile || cy < -tile || cx > viewW + tile || cy > viewH + tile) continue
    const col =
      n.kind === 'crystal'
        ? RESOURCE_COLOR.crystal_raw
        : n.kind === 'iron'
          ? RESOURCE_COLOR.iron_ore
          : n.kind === 'wood'
            ? RESOURCE_COLOR.wood
            : RESOURCE_COLOR.uranium_ore
    ctx.fillStyle = col
    ctx.beginPath()
    ctx.arc(cx, cy, tile * 0.28, 0, Math.PI * 2)
    ctx.fill()
    ctx.strokeStyle = 'rgba(0,0,0,0.35)'
    ctx.stroke()
  }

  // adjacency lines
  const drawn = new Set<string>()
  ctx.lineWidth = 2
  for (const [aId, list] of Object.entries(state.runtime.adjacency)) {
    const a = state.buildings[aId]
    if (!a) continue
    for (const bId of list) {
      const k = aId < bId ? `${aId}|${bId}` : `${bId}|${aId}`
      if (drawn.has(k)) continue
      drawn.add(k)
      const b = state.buildings[bId]
      if (!b) continue
      ctx.strokeStyle = 'rgba(120,200,255,0.18)'
      ctx.beginPath()
      ctx.moveTo(toScreenX((a.pos.x + 0.5) * tile), toScreenY((a.pos.y + 0.5) * tile))
      ctx.lineTo(toScreenX((b.pos.x + 0.5) * tile), toScreenY((b.pos.y + 0.5) * tile))
      ctx.stroke()
    }
  }

  // packets
  for (const p of Object.values(state.packets)) {
    const aId = p.path[p.segIdx]
    const bId = p.path[p.segIdx + 1]
    const a = aId ? state.buildings[aId] : null
    const b = bId ? state.buildings[bId] : null
    if (!a || !b) continue
    const ax = (a.pos.x + 0.5) * tile
    const ay = (a.pos.y + 0.5) * tile
    const bx = (b.pos.x + 0.5) * tile
    const by = (b.pos.y + 0.5) * tile
    const x = lerp(ax, bx, clamp(p.segT, 0, 1))
    const y = lerp(ay, by, clamp(p.segT, 0, 1))
    const sx = toScreenX(x)
    const sy = toScreenY(y)
    if (sx < -20 || sy < -20 || sx > viewW + 20 || sy > viewH + 20) continue
    const col = RESOURCE_COLOR[p.resource] ?? '#ffffff'
    // Glow dot + short trail segment for motion feel
    ctx.save()
    ctx.shadowColor = col
    ctx.shadowBlur = 10
    ctx.fillStyle = col
    ctx.beginPath()
    ctx.arc(sx, sy, 3.2, 0, Math.PI * 2)
    ctx.fill()
    ctx.shadowBlur = 0
    ctx.strokeStyle = col
    ctx.globalAlpha = 0.55
    ctx.lineWidth = 2
    const t0 = clamp(p.segT - 0.12, 0, 1)
    const tx = lerp(ax, bx, t0)
    const ty = lerp(ay, by, t0)
    ctx.beginPath()
    ctx.moveTo(toScreenX(tx), toScreenY(ty))
    ctx.lineTo(sx, sy)
    ctx.stroke()
    ctx.restore()
  }

  // buildings
  for (const b of Object.values(state.buildings)) {
    const def = BUILDINGS[b.type]
    const x = toScreenX(b.pos.x * tile)
    const y = toScreenY(b.pos.y * tile)
    if (x < -tile || y < -tile || x > viewW + tile || y > viewH + tile) continue
    const placedAt = state.runtime.placedAt[b.id] ?? -999
    const age = state.time - placedAt
    const pop = age >= 0 && age < 0.35 ? easeOutBack(age / 0.35) : 1
    const alpha = age >= 0 && age < 0.25 ? clamp(age / 0.25, 0, 1) : 1
    const tierColor = TIER_COLORS[clamp(b.tier - 1, 0, TIER_COLORS.length - 1)]

    // tile plate
    ctx.save()
    ctx.globalAlpha = alpha
    ctx.fillStyle = hexToRgba(tierColor, 0.18)
    roundRect(ctx, x + 1.5, y + 1.5, tile - 3, tile - 3, 7)
    ctx.fill()
    ctx.strokeStyle = hexToRgba(tierColor, 0.42)
    ctx.lineWidth = 1
    ctx.stroke()

    // icon
    const img = icons?.[b.type]
    const cx = x + tile / 2
    const cy = y + tile / 2
    const size = tile * 0.94 * pop
    if (img && img.complete && img.naturalWidth > 0) {
      ctx.save()
      ctx.translate(cx, cy)
      ctx.drawImage(img, -size / 2, -size / 2, size, size)
      ctx.restore()
    } else {
      // fallback if image not loaded yet
      ctx.fillStyle = 'rgba(255,255,255,0.25)'
      ctx.beginPath()
      ctx.arc(cx, cy, tile * 0.24, 0, Math.PI * 2)
      ctx.fill()
      ctx.fillStyle = 'rgba(0,0,0,0.45)'
      ctx.font = `${Math.max(10, Math.floor(tile * 0.42))}px system-ui, sans-serif`
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      const label = shortLabel(def.label)
      ctx.fillText(label, cx, cy)
    }
    ctx.restore()

    // hp bar for base
    if (b.type === 'base') {
      ctx.fillStyle = 'rgba(0,0,0,0.45)'
      ctx.fillRect(x + 2, y + tile - 6, tile - 4, 4)
      ctx.fillStyle = '#22c55e'
      ctx.fillRect(x + 2, y + tile - 6, (tile - 4) * clamp(b.hp / b.hpMax, 0, 1), 4)
    }
  }

  // enemies
  for (const e of Object.values(state.enemies)) {
    const ex = toScreenX(e.pos.x * tile)
    const ey = toScreenY(e.pos.y * tile)
    if (ex < -tile || ey < -tile || ex > viewW + tile || ey > viewH + tile) continue
    ctx.fillStyle =
      e.type === 'dread_lord'
        ? '#c084fc'
        : e.type === 'screamer'
          ? '#fb7185'
          : e.type === 'invisible'
            ? 'rgba(203,213,225,0.35)'
            : '#ef4444'
    ctx.beginPath()
    ctx.arc(ex, ey, tile * (e.type === 'dread_lord' ? 0.24 : 0.18), 0, Math.PI * 2)
    ctx.fill()
    ctx.strokeStyle = 'rgba(0,0,0,0.35)'
    ctx.stroke()

    // hp
    ctx.fillStyle = 'rgba(0,0,0,0.45)'
    ctx.fillRect(ex - tile * 0.24, ey - tile * 0.34, tile * 0.48, 4)
    ctx.fillStyle = '#22c55e'
    ctx.fillRect(
      ex - tile * 0.24,
      ey - tile * 0.34,
      tile * 0.48 * clamp(e.hp / e.hpMax, 0, 1),
      4,
    )
  }

  // hover highlight
  if (state.ui.hoverTile) {
    const ht = state.ui.hoverTile
    if (ht.x >= 0 && ht.y >= 0 && ht.x < state.map.w && ht.y < state.map.h) {
      ctx.strokeStyle = 'rgba(255,255,255,0.35)'
      ctx.lineWidth = 2
      ctx.strokeRect(toScreenX(ht.x * tile) + 1, toScreenY(ht.y * tile) + 1, tile - 2, tile - 2)
    }
  }
}

function shortLabel(s: string): string {
  const parts = s.split(/\s+/g).filter(Boolean)
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase()
  return (parts[0]![0] + parts[1]![0]).toUpperCase()
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const rr = Math.max(0, Math.min(r, Math.min(w, h) / 2))
  ctx.beginPath()
  ctx.moveTo(x + rr, y)
  ctx.arcTo(x + w, y, x + w, y + h, rr)
  ctx.arcTo(x + w, y + h, x, y + h, rr)
  ctx.arcTo(x, y + h, x, y, rr)
  ctx.arcTo(x, y, x + w, y, rr)
  ctx.closePath()
}

function easeOutBack(t: number): number {
  const c1 = 1.70158
  const c3 = c1 + 1
  const x = clamp(t, 0, 1) - 1
  return 1 + c3 * x * x * x + c1 * x * x
}

function hexToRgba(hex: string, a: number): string {
  const h = hex.replace('#', '').trim()
  const v = h.length === 3 ? h.split('').map((c) => c + c).join('') : h
  const n = Number.parseInt(v, 16)
  const r = (n >> 16) & 255
  const g = (n >> 8) & 255
  const b = n & 255
  return `rgba(${r},${g},${b},${clamp(a, 0, 1)})`
}

