import type {
  Building,
  BuildingType,
  Difficulty,
  Enemy,
  EnemyType,
  GameState,
  Inventory,
  Packet,
  ResourceType,
  Vec2,
} from './types'
import { BUILDINGS, BUILD_LIMITS, BUILD_UNLOCK_BASE_TIER } from './defs'
import { generateResources, makeEmptyMap, tryPlaceBuildingAt } from './map'
import { findPath } from './pathfinding'
import { clamp, dist, keyXY, makeRng, uid } from './util'

const MAP_W = 220
const MAP_H = 220
const MAX_TIER = 6

export function getTierLimit(type: BuildingType, tier: number): number {
  const idx = clamp(Math.floor(tier) - 1, 0, MAX_TIER - 1)
  return BUILD_LIMITS[type][idx] ?? 0
}

export function countBuildings(state: GameState, type: BuildingType, tier?: number): number {
  let n = 0
  for (const b of Object.values(state.buildings)) {
    if (b.type !== type) continue
    if (tier !== undefined && b.tier !== tier) continue
    n++
  }
  return n
}

export function getUnlockBaseTier(type: BuildingType): number {
  return BUILD_UNLOCK_BASE_TIER[type] ?? 1
}

export function isUnlocked(state: GameState, type: BuildingType): boolean {
  if (type === 'base') return true
  const base = getBase(state)
  if (!base) return false
  return base.tier >= getUnlockBaseTier(type)
}

function invGet(inv: Inventory, r: ResourceType): number {
  return inv[r] ?? 0
}
function invAdd(inv: Inventory, r: ResourceType, amt: number): void {
  inv[r] = (inv[r] ?? 0) + amt
  if ((inv[r] ?? 0) <= 0) delete inv[r]
}
function invTryConsume(inv: Inventory, r: ResourceType, amt: number): boolean {
  const cur = invGet(inv, r)
  if (cur < amt) return false
  invAdd(inv, r, -amt)
  return true
}

function buildingBlocksTile(type: BuildingType): boolean {
  return BUILDINGS[type].blocksTile
}

function getBase(state: GameState): Building | null {
  for (const b of Object.values(state.buildings)) if (b.type === 'base') return b
  return null
}

export function getMaxTier(state: GameState): number {
  const base = getBase(state)
  return clamp(base?.tier ?? 1, 1, MAX_TIER)
}

export function getUpgradeCost(type: BuildingType, nextTier: number): number {
  if (type === 'base') return Math.round(220 * nextTier * 1.25)
  const baseCost = BUILDINGS[type].cost
  return Math.max(5, Math.round(baseCost * (1 + 0.65 * (nextTier - 1))))
}

function applyTierStats(b: Building): void {
  const def = BUILDINGS[b.type]
  const mult = 1 + 0.35 * (b.tier - 1)
  b.hpMax = Math.round(def.hp * mult)
  b.hp = Math.min(b.hp, b.hpMax)
}

function enemyStats(type: EnemyType, wave: number, difficulty: Difficulty): Pick<Enemy, 'hpMax' | 'speed'> {
  const diffHp =
    difficulty === 'easy'
      ? 0.8
      : difficulty === 'medium'
        ? 1
        : difficulty === 'hard'
          ? 1.25
          : 1.6
  const diffSpd =
    difficulty === 'easy'
      ? 0.95
      : difficulty === 'medium'
        ? 1
        : difficulty === 'hard'
          ? 1.05
          : 1.1
  const baseHp = 30 + wave * 6
  switch (type) {
    case 'zombie':
      return { hpMax: baseHp * diffHp, speed: 1.4 * diffSpd }
    case 'screamer':
      return { hpMax: baseHp * 0.55 * diffHp, speed: 2.7 * diffSpd }
    case 'invisible':
      return { hpMax: baseHp * 0.9 * diffHp, speed: 1.6 * diffSpd }
    case 'dread_lord':
      return { hpMax: (240 + wave * 55) * diffHp, speed: 1.15 * diffSpd }
  }
}

export function newGame(seed: number, difficulty: Difficulty = 'medium'): GameState {
  const map = makeEmptyMap(MAP_W, MAP_H)
  const resources = generateResources(seed, MAP_W, MAP_H)
  const buildings: Record<string, Building> = {}
  const buildingAt: Record<string, string> = {}

  const state: GameState = {
    seed,
    difficulty,
    time: 0,
    phase: 'day',
    dayLength: 80,
    nightLength: 55,
    phaseTimeLeft: 80,
    wave: 0,
    paused: false,
    timeScale: 1,
    money: 250,
    skillPoints: 0,
    map,
    resources,
    buildings,
    buildingAt,
    enemies: {},
    packets: {},
    runtime: {
      prodAcc: {},
      attackCd: {},
      lastAdjacencyAt: 0,
      adjacency: {},
      lastSaveAt: 0,
      placedAt: {},
    },
    ui: {
      // Game starts immediately; the player can place the initial Base anywhere.
      selected: { kind: 'place', buildingType: 'base' },
      hoverTile: null,
      lastError: null,
    },
  }

  rebuildAdjacency(state)
  return state
}

export function canAfford(state: GameState, type: BuildingType): boolean {
  return state.money >= BUILDINGS[type].cost
}

export function upgradeBuilding(state: GameState, id: string): { ok: true } | { ok: false; reason: string } {
  const b = state.buildings[id]
  if (!b) return { ok: false, reason: 'Building not found.' }
  const maxTier = getMaxTier(state)
  if (b.type !== 'base' && b.tier >= maxTier) return { ok: false, reason: `Max tier is ${maxTier} (upgrade the Base).` }
  if (b.type === 'base' && b.tier >= MAX_TIER) return { ok: false, reason: `Base is already max tier (${MAX_TIER}).` }

  const nextTier = b.tier + 1
  if (b.type !== 'base') {
    const limit = getTierLimit(b.type, nextTier)
    const curNext = countBuildings(state, b.type, nextTier)
    if (curNext >= limit) {
      return { ok: false, reason: `Tier cap reached: ${BUILDINGS[b.type].label} T${nextTier} (${curNext}/${limit}).` }
    }
  }
  const cost = getUpgradeCost(b.type, nextTier)
  if (state.money < cost) return { ok: false, reason: 'Not enough money.' }
  state.money -= cost
  b.tier = nextTier
  applyTierStats(b)
  b.hp = b.hpMax
  return { ok: true }
}

export function sellBuilding(state: GameState, id: string): { ok: true } | { ok: false; reason: string } {
  const b = state.buildings[id]
  if (!b) return { ok: false, reason: 'Building not found.' }
  if (b.type === 'base') return { ok: false, reason: 'You cannot sell the Base.' }

  const refundBase = BUILDINGS[b.type].cost
  const refund = Math.round(refundBase * 0.6 * (1 + 0.12 * (b.tier - 1)))
  state.money += Math.max(0, refund)

  const k = keyXY(b.pos.x, b.pos.y)
  delete state.buildingAt[k]
  if (buildingBlocksTile(b.type)) state.map.tiles[b.pos.y * state.map.w + b.pos.x]!.blocked = false

  delete state.buildings[id]
  delete state.runtime.placedAt[id]
  delete state.runtime.prodAcc[id]
  delete state.runtime.attackCd[id]

  rebuildAdjacency(state)
  return { ok: true }
}

export function placeBuilding(
  state: GameState,
  type: BuildingType,
  x: number,
  y: number,
): { ok: true } | { ok: false; reason: string } {
  const existingBase = getBase(state)
  if (!existingBase && type !== 'base') {
    return { ok: false, reason: 'Place the Base first.' }
  }
  if (type === 'base' && existingBase) {
    return { ok: false, reason: 'You can only have one Base.' }
  }
  if (!isUnlocked(state, type)) {
    const req = getUnlockBaseTier(type)
    return { ok: false, reason: `Locked: requires Base tier ${req}.` }
  }

  const check = tryPlaceBuildingAt(state, x, y, type)
  if (!check.ok) return check
  const def = BUILDINGS[type]
  if (def.cost > 0 && state.money < def.cost) return { ok: false, reason: 'Not enough money.' }

  // Tier 1 placement cap
  const limit = getTierLimit(type, 1)
  const cur = countBuildings(state, type, 1)
  if (cur >= limit) {
    return { ok: false, reason: `Tier cap reached: ${def.label} T1 (${cur}/${limit}).` }
  }

  const id = uid(`b_${type}`)
  state.buildings[id] = {
    id,
    type,
    pos: { x, y },
    tier: 1,
    hp: def.hp,
    hpMax: def.hp,
    revealRadius: def.revealRadius,
    connectRadius: def.connectRadius,
    inv: {},
  }
  applyTierStats(state.buildings[id]!)
  state.buildingAt[keyXY(x, y)] = id
  if (buildingBlocksTile(type)) state.map.tiles[y * state.map.w + x]!.blocked = true
  state.runtime.placedAt[id] = state.time

  state.money -= def.cost
  rebuildAdjacency(state)
  return { ok: true }
}

export function rebuildAdjacency(state: GameState): void {
  const nodes = Object.values(state.buildings).filter((b) => b.connectRadius > 0)
  const adj: Record<string, string[]> = {}
  for (const a of nodes) adj[a.id] = []
  for (let i = 0; i < nodes.length; i++) {
    for (let j = i + 1; j < nodes.length; j++) {
      const a = nodes[i]!
      const b = nodes[j]!
      const d = dist(a.pos, b.pos)
      if (d <= a.connectRadius && d <= b.connectRadius) {
        adj[a.id]!.push(b.id)
        adj[b.id]!.push(a.id)
      }
    }
  }
  state.runtime.adjacency = adj
  state.runtime.lastAdjacencyAt = state.time
}

function findPathBuildings(state: GameState, fromId: string, toId: string): string[] | null {
  if (fromId === toId) return [fromId]
  const adj = state.runtime.adjacency
  const q: string[] = [fromId]
  const prev = new Map<string, string>()
  const seen = new Set<string>([fromId])
  while (q.length) {
    const cur = q.shift()!
    for (const nx of adj[cur] ?? []) {
      if (seen.has(nx)) continue
      seen.add(nx)
      prev.set(nx, cur)
      if (nx === toId) {
        const out: string[] = [toId]
        let k = toId
        while (k !== fromId) {
          const p = prev.get(k)
          if (!p) break
          out.push(p)
          k = p
        }
        out.reverse()
        return out
      }
      q.push(nx)
    }
  }
  return null
}

function findSupplier(
  state: GameState,
  consumerId: string,
  res: ResourceType,
): { supplierId: string; path: string[] } | null {
  const adj = state.runtime.adjacency
  const q: string[] = [consumerId]
  const prev = new Map<string, string>()
  const seen = new Set<string>([consumerId])

  while (q.length) {
    const cur = q.shift()!
    if (cur !== consumerId) {
      const b = state.buildings[cur]
      if (b && invGet(b.inv, res) >= 1) {
        const path = findPathBuildings(state, cur, consumerId)
        if (!path) return null
        return { supplierId: cur, path }
      }
    }
    for (const nx of adj[cur] ?? []) {
      if (seen.has(nx)) continue
      seen.add(nx)
      prev.set(nx, cur)
      q.push(nx)
    }
  }
  return null
}

function spawnPacket(state: GameState, supplierId: string, consumerId: string, res: ResourceType, amount: number): void {
  const path = findPathBuildings(state, supplierId, consumerId)
  if (!path || path.length < 2) return
  const supplier = state.buildings[supplierId]
  if (!supplier) return
  if (!invTryConsume(supplier.inv, res, amount)) return
  const p: Packet = {
    id: uid('pkt'),
    resource: res,
    amount,
    path,
    segIdx: 0,
    segT: 0,
    speed: 2.25,
  }
  state.packets[p.id] = p
}

function tickLogistics(state: GameState, dt: number): void {
  // Move packets
  for (const p of Object.values(state.packets)) {
    const aId = p.path[p.segIdx]
    const bId = p.path[p.segIdx + 1]
    const a = aId ? state.buildings[aId] : null
    const b = bId ? state.buildings[bId] : null
    if (!a || !b) {
      delete state.packets[p.id]
      continue
    }
    const d = Math.max(0.25, dist(a.pos, b.pos))
    const segSpeed = (p.speed / d) * dt
    p.segT += segSpeed
    while (p.segT >= 1 && p.path[p.segIdx + 1]) {
      p.segT -= 1
      p.segIdx++
      if (p.segIdx >= p.path.length - 1) break
    }
    if (p.segIdx >= p.path.length - 1) {
      const destId = p.path[p.path.length - 1]!
      const dest = state.buildings[destId]
      if (dest) invAdd(dest.inv, p.resource, p.amount)
      delete state.packets[p.id]
    }
  }

  // Consumers request inputs (simple: top up to a small buffer).
  for (const b of Object.values(state.buildings)) {
    switch (b.type) {
      case 'cannonball_factory':
        request(state, b.id, 'iron_ore', 4)
        break
      case 'sawmill':
        request(state, b.id, 'wood', 4)
        break
      case 'steel_factory':
        request(state, b.id, 'iron_ore', 3)
        request(state, b.id, 'wood', 3)
        break
      case 'arrow_factory':
        request(state, b.id, 'arrow_shaft', 3)
        request(state, b.id, 'steel', 3)
        break
      case 'nuclear_reactor':
        request(state, b.id, 'uranium_ore', 4)
        break
      case 'cannon_tower':
        request(state, b.id, 'cannonball', 6)
        break
      case 'arrow_tower':
        request(state, b.id, 'arrow', 6)
        break
      case 'lightning_tower':
        request(state, b.id, 'nuclear_power', 6)
        break
      case 'base':
        request(state, b.id, 'crystal_raw', 25)
        break
    }
  }
}

function request(state: GameState, consumerId: string, res: ResourceType, buffer: number): void {
  const consumer = state.buildings[consumerId]
  if (!consumer) return
  if (invGet(consumer.inv, res) >= buffer) return
  const found = findSupplier(state, consumerId, res)
  if (!found) return
  spawnPacket(state, found.supplierId, consumerId, res, 1)
}

function tickProduction(state: GameState, dt: number): void {
  for (const b of Object.values(state.buildings)) {
    const acc = (state.runtime.prodAcc[b.id] ?? 0) + dt
    let step = acc
    const takeStep = (period: number): boolean => step >= period
    const useStep = (period: number) => {
      step -= period
    }
    const speed = 1 + 0.22 * (b.tier - 1)
    const p = (basePeriod: number) => basePeriod / speed

    switch (b.type) {
      case 'mine_crystal':
        while (takeStep(p(1.0))) {
          useStep(p(1.0))
          invAdd(b.inv, 'crystal_raw', 1)
        }
        break
      case 'mine_iron':
        while (takeStep(p(1.1))) {
          useStep(p(1.1))
          invAdd(b.inv, 'iron_ore', 1)
        }
        break
      case 'mine_wood':
        while (takeStep(p(1.0))) {
          useStep(p(1.0))
          invAdd(b.inv, 'wood', 1)
        }
        break
      case 'mine_uranium':
        while (takeStep(p(1.35))) {
          useStep(p(1.35))
          invAdd(b.inv, 'uranium_ore', 1)
        }
        break
      case 'cannonball_factory':
        while (takeStep(p(1.0))) {
          if (!invTryConsume(b.inv, 'iron_ore', 1)) break
          useStep(p(1.0))
          invAdd(b.inv, 'cannonball', 1)
        }
        break
      case 'sawmill':
        while (takeStep(p(1.0))) {
          if (!invTryConsume(b.inv, 'wood', 1)) break
          useStep(p(1.0))
          invAdd(b.inv, 'arrow_shaft', 1)
        }
        break
      case 'steel_factory':
        while (takeStep(p(1.4))) {
          if (!invTryConsume(b.inv, 'iron_ore', 1)) break
          if (!invTryConsume(b.inv, 'wood', 1)) {
            invAdd(b.inv, 'iron_ore', 1)
            break
          }
          useStep(p(1.4))
          invAdd(b.inv, 'steel', 1)
        }
        break
      case 'arrow_factory':
        while (takeStep(p(1.4))) {
          if (!invTryConsume(b.inv, 'arrow_shaft', 1)) break
          if (!invTryConsume(b.inv, 'steel', 1)) {
            invAdd(b.inv, 'arrow_shaft', 1)
            break
          }
          useStep(p(1.4))
          invAdd(b.inv, 'arrow', 1)
        }
        break
      case 'nuclear_reactor':
        while (takeStep(p(1.2))) {
          if (!invTryConsume(b.inv, 'uranium_ore', 1)) break
          useStep(p(1.2))
          invAdd(b.inv, 'nuclear_power', 1)
        }
        break
      case 'base':
        while (takeStep(p(0.25))) {
          if (!invTryConsume(b.inv, 'crystal_raw', 1)) break
          useStep(p(0.25))
          state.money += 2
        }
        break
    }

    state.runtime.prodAcc[b.id] = step
  }
}

function tickCombat(state: GameState, dt: number): void {
  const base = Object.values(state.buildings).find((b) => b.type === 'base')
  if (!base) return

  // towers shoot
  for (const b of Object.values(state.buildings)) {
    if (b.type !== 'cannon_tower' && b.type !== 'arrow_tower' && b.type !== 'lightning_tower') continue
    const cd = state.runtime.attackCd[b.id] ?? 0
    state.runtime.attackCd[b.id] = Math.max(0, cd - dt)
    if (state.runtime.attackCd[b.id]! > 0) continue

    const target = pickClosestEnemyInRange(state, b.pos, towerRange(b.type, b.tier))
    if (!target) continue

    const ammo = towerAmmo(b.type)
    if (!invTryConsume(b.inv, ammo, 1)) continue

    state.runtime.attackCd[b.id] = towerCooldown(b.type, b.tier)

    applyTowerDamage(state, b.type, target.id, b.tier)
  }

  // enemies move + hit buildings
  const blocked = new Set<string>()
  for (const [k, id] of Object.entries(state.buildingAt)) {
    const b = state.buildings[id]
    if (!b) continue
    if (b.type === 'transporter') continue
    if (b.type.startsWith('mine_')) continue
    if (b.type.endsWith('_factory')) continue
    if (b.type === 'nuclear_reactor') continue
    // allow pathing through non-blockers
    if (buildingBlocksTile(b.type)) blocked.add(k)
  }

  for (const e of Object.values(state.enemies)) {
    e.visible = state.map.tiles[e.pos.y * state.map.w + e.pos.x]?.visible ?? true
    if (!e.targetPath.length || e.pathIdx >= e.targetPath.length) {
      const start = { x: Math.floor(e.pos.x), y: Math.floor(e.pos.y) }
      const path = findPath(state.map, start, base.pos, blocked)
      e.targetPath = path
      e.pathIdx = 0
    }
    const next = e.targetPath[Math.min(e.pathIdx + 1, e.targetPath.length - 1)]!
    const dx = next.x + 0.5 - e.pos.x
    const dy = next.y + 0.5 - e.pos.y
    const d = Math.hypot(dx, dy)
    if (d < 0.05) {
      e.pathIdx = Math.min(e.pathIdx + 1, e.targetPath.length - 1)
    } else {
      const step = (e.speed * dt) / d
      e.pos.x += dx * step
      e.pos.y += dy * step
    }

    // check collision with base
    if (dist(e.pos, { x: base.pos.x + 0.5, y: base.pos.y + 0.5 }) < 0.65) {
      base.hp -= e.type === 'dread_lord' ? 20 : e.type === 'screamer' ? 35 : 10
      e.hp = 0
    }
  }

  // remove dead enemies
  for (const e of Object.values(state.enemies)) {
    if (e.hp <= 0) delete state.enemies[e.id]
  }
}

function pickClosestEnemyInRange(state: GameState, pos: Vec2, range: number): Enemy | null {
  let best: Enemy | null = null
  let bestD = Infinity
  for (const e of Object.values(state.enemies)) {
    if (e.type === 'invisible') continue // MVP: no detection yet
    const d = dist({ x: pos.x + 0.5, y: pos.y + 0.5 }, e.pos)
    if (d > range) continue
    if (d < bestD) {
      bestD = d
      best = e
    }
  }
  return best
}

function towerAmmo(t: BuildingType): ResourceType {
  switch (t) {
    case 'cannon_tower':
      return 'cannonball'
    case 'arrow_tower':
      return 'arrow'
    case 'lightning_tower':
      return 'nuclear_power'
    default:
      return 'cannonball'
  }
}

function towerRange(t: BuildingType, tier: number): number {
  const bonus = 0.4 * (tier - 1)
  switch (t) {
    case 'cannon_tower':
      return 6 + bonus
    case 'arrow_tower':
      return 7 + bonus
    case 'lightning_tower':
      return 6 + bonus
    default:
      return 6 + bonus
  }
}

function towerCooldown(t: BuildingType, tier: number): number {
  const mult = 1 + 0.1 * (tier - 1)
  switch (t) {
    case 'cannon_tower':
      return 0.95 / mult
    case 'arrow_tower':
      return 1.15 / mult
    case 'lightning_tower':
      return 1.5 / mult
    default:
      return 1 / mult
  }
}

function applyTowerDamage(state: GameState, towerType: BuildingType, targetId: string, tier: number): void {
  const target = state.enemies[targetId]
  if (!target) return
  const dmgMult = 1 + 0.22 * (tier - 1)
  if (towerType === 'cannon_tower') {
    // splash
    for (const e of Object.values(state.enemies)) {
      const d = dist(e.pos, target.pos)
      if (d <= 1.2) e.hp -= 22 * dmgMult
    }
    return
  }
  if (towerType === 'arrow_tower') {
    target.hp -= 52 * dmgMult
    return
  }
  if (towerType === 'lightning_tower') {
    const hit: Enemy[] = [target]
    for (let i = 0; i < 2; i++) {
      const last = hit[hit.length - 1]!
      let best: Enemy | null = null
      let bestD = Infinity
      for (const e of Object.values(state.enemies)) {
        if (hit.includes(e)) continue
        const d = dist(e.pos, last.pos)
        if (d <= 2.2 && d < bestD) {
          best = e
          bestD = d
        }
      }
      if (best) hit.push(best)
    }
    for (let i = 0; i < hit.length; i++) hit[i]!.hp -= (i === 0 ? 32 : 18) * dmgMult
  }
}

function spawnWave(state: GameState): void {
  const rng = makeRng((state.seed ^ 0x1234567) + state.wave * 97)
  const base = Object.values(state.buildings).find((b) => b.type === 'base')
  if (!base) return

  // Spawn closer to occupied territory (otherwise on huge maps you won't see enemies).
  // Pick a random existing building, then pick a tile in a ring around it.
  const buildings = Object.values(state.buildings)
  const pickBuilding = () => buildings[Math.floor(rng() * buildings.length)] ?? base
  let spawn: Vec2 = { x: base.pos.x, y: base.pos.y }
  let found = false
  for (let tries = 0; tries < 60; tries++) {
    const anchor = pickBuilding()
    const angle = rng() * Math.PI * 2
    const radius = 14 + rng() * 10 // ~14..24 tiles away
    const x = Math.floor(anchor.pos.x + Math.cos(angle) * radius)
    const y = Math.floor(anchor.pos.y + Math.sin(angle) * radius)
    if (x < 1 || y < 1 || x >= state.map.w - 1 || y >= state.map.h - 1) continue
    const t = state.map.tiles[y * state.map.w + x]
    if (!t) continue
    // Prefer spawning just outside the visible area (feels fair but not on-screen).
    if (t.visible) continue
    spawn = { x, y }
    found = true
    break
  }
  if (!found) {
    // Fallback: ring around base even if it ends up visible.
    const angle = rng() * Math.PI * 2
    const radius = 16 + rng() * 12
    spawn = {
      x: clamp(Math.floor(base.pos.x + Math.cos(angle) * radius), 1, state.map.w - 2),
      y: clamp(Math.floor(base.pos.y + Math.sin(angle) * radius), 1, state.map.h - 2),
    }
  }

  const isBoss = state.wave > 0 && state.wave % 10 === 0
  const count = isBoss ? 1 : clamp(6 + state.wave * 2, 6, 80)

  for (let i = 0; i < count; i++) {
    const type: EnemyType = isBoss
      ? 'dread_lord'
      : rng() < 0.12
        ? 'screamer'
        : rng() < 0.06
          ? 'invisible'
          : 'zombie'
    const stats = enemyStats(type, state.wave, state.difficulty)
    const e: Enemy = {
      id: uid('e'),
      type,
      pos: { x: spawn.x + 0.5 + (rng() - 0.5) * 0.3, y: spawn.y + 0.5 + (rng() - 0.5) * 0.3 },
      hp: stats.hpMax,
      hpMax: stats.hpMax,
      speed: stats.speed,
      targetPath: [],
      pathIdx: 0,
      visible: false,
    }
    state.enemies[e.id] = e
  }
}

export function step(state: GameState, dtRaw: number): void {
  if (state.paused || state.timeScale === 0) return
  const dt = dtRaw * state.timeScale
  state.time += dt

  // Pre-base phase: let the player place the initial Base without time pressure.
  const base = getBase(state)
  if (!base) {
    // Keep the game in a stable "day" state until the base exists.
    state.phase = 'day'
    state.phaseTimeLeft = state.dayLength
    state.enemies = {}
    state.packets = {}
    return
  }

  // adjacency refresh (for new buildings / chains)
  if (state.time - state.runtime.lastAdjacencyAt > 0.75) rebuildAdjacency(state)

  // phase time
  state.phaseTimeLeft -= dt
  if (state.phaseTimeLeft <= 0) {
    if (state.phase === 'day') {
      state.phase = 'night'
      state.phaseTimeLeft = state.nightLength
      state.wave += 1
      spawnWave(state)
    } else {
      state.phase = 'day'
      state.phaseTimeLeft = state.dayLength
      // reward for surviving
      state.skillPoints += 1
    }
  }

  tickLogistics(state, dt)
  tickProduction(state, dt)

  if (state.phase === 'night') tickCombat(state, dt)

  // game over check
  if (base.hp <= 0) {
    state.paused = true
    state.ui.lastError = 'Game Over: The Base was destroyed.'
  }
}

