import type { GameMap, Vec2 } from './types'
import { dist, keyXY } from './util'
import { idx, inBounds } from './map'

type Node = { x: number; y: number; f: number; g: number; h: number; from?: string }

function h(a: Vec2, b: Vec2): number {
  return Math.abs(a.x - b.x) + Math.abs(a.y - b.y)
}

export function findPath(
  map: GameMap,
  start: Vec2,
  goal: Vec2,
  extraBlocked: Set<string>,
): Vec2[] {
  const startKey = keyXY(start.x, start.y)
  const goalKey = keyXY(goal.x, goal.y)
  if (startKey === goalKey) return [start]

  const open = new Map<string, Node>()
  const closed = new Set<string>()
  const cameFrom = new Map<string, string>()

  open.set(startKey, { x: start.x, y: start.y, g: 0, h: h(start, goal), f: h(start, goal) })

  const dirs = [
    { x: 1, y: 0 },
    { x: -1, y: 0 },
    { x: 0, y: 1 },
    { x: 0, y: -1 },
  ]

  while (open.size) {
    // get node with lowest f
    let curKey: string | null = null
    let cur: Node | null = null
    for (const [k, n] of open) {
      if (!cur || n.f < cur.f) {
        cur = n
        curKey = k
      }
    }
    if (!cur || !curKey) break

    if (curKey === goalKey) {
      const out: Vec2[] = []
      let k: string | undefined = curKey
      while (k) {
        const [xs, ys] = k.split(',')
        out.push({ x: Number(xs), y: Number(ys) })
        k = cameFrom.get(k)
      }
      out.reverse()
      return out
    }

    open.delete(curKey)
    closed.add(curKey)

    for (const d of dirs) {
      const nx = cur.x + d.x
      const ny = cur.y + d.y
      if (!inBounds(map, nx, ny)) continue
      const nk = keyXY(nx, ny)
      if (closed.has(nk)) continue
      if (extraBlocked.has(nk)) continue
      const tile = map.tiles[idx(map, nx, ny)]!
      if (tile.blocked) continue

      const g2 = cur.g + 1
      const h2 = h({ x: nx, y: ny }, goal)
      const f2 = g2 + h2
      const prev = open.get(nk)
      if (!prev || g2 < prev.g) {
        open.set(nk, { x: nx, y: ny, g: g2, h: h2, f: f2, from: curKey })
        cameFrom.set(nk, curKey)
      }
    }
  }

  // fallback: straight line-ish
  if (dist(start, goal) < 1.5) return [start, goal]
  return [start]
}

