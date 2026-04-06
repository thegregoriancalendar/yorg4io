import type { GameState } from './types'
import { BUILDINGS } from './defs'
import { newGame, rebuildAdjacency } from './sim'

const KEY = 'yorg4io.save.v1'

type SaveBlob = Omit<GameState, 'runtime' | 'ui'> & {
  ui: { selected: { kind: 'none' } }
}

export function save(state: GameState): void {
  const { runtime: _runtime, ui: _ui, ...rest } = state
  const blob: SaveBlob = { ...rest, ui: { selected: { kind: 'none' } } }
  localStorage.setItem(KEY, JSON.stringify(blob))
}

export function load(): GameState | null {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as unknown
    // minimal validation
    if (!parsed || typeof parsed !== 'object') return null

    const p = parsed as any

    // Migration: old saves might contain a refinery building, and/or crystal_processed.
    if (p.buildings && typeof p.buildings === 'object') {
      for (const b of Object.values(p.buildings) as any[]) {
        if (!b || typeof b !== 'object') continue
        if (b.type === 'refinery') {
          b.type = 'transporter'
          const def = BUILDINGS.transporter
          b.hpMax = def.hp
          b.hp = Math.min(b.hp ?? def.hp, def.hp)
          b.revealRadius = def.revealRadius
          b.connectRadius = def.connectRadius
        }
        if (b.inv && typeof b.inv === 'object' && typeof b.inv.crystal_processed === 'number') {
          // Convert leftover processed crystals to money at the old rate ($2 per).
          const amt = b.inv.crystal_processed
          if (typeof p.money === 'number') p.money += Math.max(0, Math.floor(amt)) * 2
          delete b.inv.crystal_processed
        }
      }
    }

    const state = {
      ...(p as SaveBlob),
      runtime: {
        prodAcc: {},
        attackCd: {},
        lastAdjacencyAt: 0,
        adjacency: {},
        lastSaveAt: 0,
        placedAt: {},
      },
      ui: {
        selected: { kind: 'none' as const },
        hoverTile: null,
        lastError: null,
      },
    } satisfies GameState
    // ensure all buildings have tier stats
    if (state.buildings) {
      for (const b of Object.values(state.buildings)) {
        if (!b.tier) b.tier = 1
        // clamp & repair hpMax in case older save mismatched
        const def = BUILDINGS[b.type]
        if (def) {
          const mult = 1 + 0.35 * (b.tier - 1)
          b.hpMax = Math.round(def.hp * mult)
          b.hp = Math.min(b.hp ?? b.hpMax, b.hpMax)
        }
      }
    }
    rebuildAdjacency(state)
    return state
  } catch {
    return null
  }
}

export function clearSave(): void {
  localStorage.removeItem(KEY)
}

export function loadOrNew(seed = 12345): GameState {
  return load() ?? newGame(seed)
}

