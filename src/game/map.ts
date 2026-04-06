import type { BuildingType, GameMap, GameState, ResourceNode, Vec2 } from './types'
import { clamp, dist, keyXY, makeRng, uid } from './util'

export function makeEmptyMap(w: number, h: number): GameMap {
  const tiles = Array.from({ length: w * h }, () => ({
    blocked: false,
    // Fog of war disabled: everything is visible + buildable from the start.
    visible: true,
    discovered: true,
  }))
  return { w, h, tiles }
}

export function inBounds(map: GameMap, x: number, y: number): boolean {
  return x >= 0 && y >= 0 && x < map.w && y < map.h
}

export function idx(map: GameMap, x: number, y: number): number {
  return y * map.w + x
}

export function resetVisibility(map: GameMap): void {
  // Fog of war disabled: keep everything visible.
  for (const t of map.tiles) {
    t.visible = true
    t.discovered = true
  }
}

export function revealCircle(map: GameMap, center: Vec2, radius: number): void {
  const r = Math.max(0, radius)
  if (r <= 0) return
  const x0 = clamp(Math.floor(center.x - r), 0, map.w - 1)
  const x1 = clamp(Math.ceil(center.x + r), 0, map.w - 1)
  const y0 = clamp(Math.floor(center.y - r), 0, map.h - 1)
  const y1 = clamp(Math.ceil(center.y + r), 0, map.h - 1)
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      if (dist(center, { x, y }) <= r + 0.25) {
        const t = map.tiles[idx(map, x, y)]!
        t.visible = true
        t.discovered = true
      }
    }
  }
}

export function recomputeFog(state: GameState): void {
  resetVisibility(state.map)
  for (const b of Object.values(state.buildings)) {
    revealCircle(state.map, b.pos, b.revealRadius)
  }
}

export function tryPlaceBuildingAt(
  state: GameState,
  x: number,
  y: number,
  type: BuildingType,
): { ok: true } | { ok: false; reason: string } {
  if (!inBounds(state.map, x, y)) return { ok: false, reason: 'Out of bounds.' }
  // Fog of war disabled, so we do not gate building placement by visibility.
  const k = keyXY(x, y)
  if (state.buildingAt[k]) return { ok: false, reason: 'Tile occupied.' }

  if (state.phase === 'night' && type !== 'base') {
    return { ok: false, reason: 'Construction is disabled at night (MVP rule).' }
  }

  const nodeHere = state.resources.find((n) => n.pos.x === x && n.pos.y === y)
  // No building is placed directly on top of the resource tile in this design.
  if (nodeHere) return { ok: false, reason: 'That tile is a resource node.' }

  // Mines must be placed adjacent (N/E/S/W) to the matching resource node.
  if (type.startsWith('mine_')) {
    const needs =
      type === 'mine_crystal'
        ? 'crystal'
        : type === 'mine_iron'
          ? 'iron'
          : type === 'mine_wood'
            ? 'wood'
            : 'uranium'
    const neighbors = [
      { x: x + 1, y },
      { x: x - 1, y },
      { x, y: y + 1 },
      { x, y: y - 1 },
    ].filter((p) => inBounds(state.map, p.x, p.y))
    const node = neighbors
      .map((p) => state.resources.find((n) => n.pos.x === p.x && n.pos.y === p.y))
      .find((n) => !!n)
    if (!node) return { ok: false, reason: 'Mines must be placed next to a resource node.' }
    if (node.kind !== needs) return { ok: false, reason: `This mine must be next to ${needs}.` }
  }

  return { ok: true }
}

export function generateResources(seed: number, w: number, h: number): ResourceNode[] {
  const rng = makeRng(seed ^ 0x9e3779b9)

  const kinds: ResourceNode['kind'][] = ['crystal', 'iron', 'wood', 'uranium']
  const nodes: ResourceNode[] = []
  // Resource density tuning:
  // - targetPerKind controls how many nodes we want per kind
  // - minDist controls how close nodes may be to each other
  // If resources feel too sparse, increase the target and/or decrease minDist.
  const area = w * h
  const targetPerKind = clamp(Math.round(area * 0.0060), 70, 420)
  const attempts = Math.max(2400, Math.floor(targetPerKind * 380))
  const minDist = clamp(Math.round(Math.sqrt(area) * 0.008), 1, 3)

  for (const kind of kinds) {
    for (let i = 0; i < attempts && nodes.filter((n) => n.kind === kind).length < targetPerKind; i++) {
      const x = Math.floor(rng() * (w - 2)) + 1
      const y = Math.floor(rng() * (h - 2)) + 1
      const p = { x, y }
      const ok = nodes.every((n) => dist(n.pos, p) >= minDist)
      if (!ok) continue
      nodes.push({ id: uid(`node_${kind}`), kind, pos: p })
    }
  }

  return nodes
}

