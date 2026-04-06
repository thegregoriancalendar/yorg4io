import type { BuildingDef, BuildingType, ResourceType } from './types'

export const RESOURCE_LABEL: Record<ResourceType, string> = {
  crystal_raw: 'Crystal (raw)',
  crystal_processed: 'Crystal (processed)',
  iron_ore: 'Iron Ore',
  wood: 'Wood',
  uranium_ore: 'Uranium Ore',
  cannonball: 'Cannonballs',
  arrow_shaft: 'Arrow Shafts',
  steel: 'Steel',
  arrow: 'Arrows',
  nuclear_power: 'Nuclear Power',
  shield: 'Shields',
}

export const RESOURCE_COLOR: Record<ResourceType, string> = {
  crystal_raw: '#ff3b3b',
  crystal_processed: '#ff8b8b',
  iron_ore: '#9aa0a6',
  wood: '#3ddc84',
  uranium_ore: '#7CFC00',
  cannonball: '#c0c0c0',
  arrow_shaft: '#a7f3d0',
  steel: '#cbd5e1',
  arrow: '#f59e0b',
  nuclear_power: '#7CFC00',
  shield: '#60a5fa',
}

export const TIER_COLORS = [
  '#94a3b8', // T1 slate
  '#38bdf8', // T2 sky
  '#34d399', // T3 emerald
  '#a78bfa', // T4 violet
  '#fbbf24', // T5 amber
  '#fb7185', // T6 rose
] as const

const def = (d: BuildingDef) => d

export const BUILDINGS: Record<BuildingType, BuildingDef> = {
  base: def({
    type: 'base',
    label: 'Base (HQ)',
    cost: 0,
    hp: 1500,
    revealRadius: 8,
    connectRadius: 5,
    blocksTile: true,
  }),
  transporter: def({
    type: 'transporter',
    label: 'Transporter',
    cost: 25,
    hp: 150,
    revealRadius: 3,
    connectRadius: 5,
    blocksTile: false,
  }),
  mine_crystal: def({
    type: 'mine_crystal',
    label: 'Crystal Mine',
    cost: 50,
    hp: 200,
    revealRadius: 2,
    connectRadius: 4,
    blocksTile: false,
  }),
  mine_iron: def({
    type: 'mine_iron',
    label: 'Iron Mine',
    cost: 50,
    hp: 200,
    revealRadius: 2,
    connectRadius: 4,
    blocksTile: false,
  }),
  mine_wood: def({
    type: 'mine_wood',
    label: 'Woodcutter',
    cost: 50,
    hp: 200,
    revealRadius: 2,
    connectRadius: 4,
    blocksTile: false,
  }),
  mine_uranium: def({
    type: 'mine_uranium',
    label: 'Uranium Mine',
    cost: 80,
    hp: 220,
    revealRadius: 2,
    connectRadius: 4,
    blocksTile: false,
  }),
  cannonball_factory: def({
    type: 'cannonball_factory',
    label: 'Cannonball Factory',
    cost: 90,
    hp: 260,
    revealRadius: 2,
    connectRadius: 4,
    blocksTile: false,
  }),
  sawmill: def({
    type: 'sawmill',
    label: 'Sawmill',
    cost: 75,
    hp: 240,
    revealRadius: 2,
    connectRadius: 4,
    blocksTile: false,
  }),
  steel_factory: def({
    type: 'steel_factory',
    label: 'Steel Factory',
    cost: 120,
    hp: 300,
    revealRadius: 2,
    connectRadius: 4,
    blocksTile: false,
  }),
  arrow_factory: def({
    type: 'arrow_factory',
    label: 'Arrow Factory',
    cost: 140,
    hp: 300,
    revealRadius: 2,
    connectRadius: 4,
    blocksTile: false,
  }),
  nuclear_reactor: def({
    type: 'nuclear_reactor',
    label: 'Nuclear Reactor',
    cost: 160,
    hp: 320,
    revealRadius: 2,
    connectRadius: 4,
    blocksTile: false,
  }),
  shield_generator: def({
    type: 'shield_generator',
    label: 'Shield Generator',
    cost: 180,
    hp: 320,
    revealRadius: 2,
    connectRadius: 4,
    blocksTile: false,
  }),
  wall: def({
    type: 'wall',
    label: 'Wall',
    cost: 10,
    hp: 450,
    revealRadius: 0,
    connectRadius: 0,
    blocksTile: true,
  }),
  cannon_tower: def({
    type: 'cannon_tower',
    label: 'Cannon Tower',
    cost: 120,
    hp: 300,
    revealRadius: 1,
    connectRadius: 4,
    blocksTile: true,
  }),
  arrow_tower: def({
    type: 'arrow_tower',
    label: 'Arrow Tower',
    cost: 140,
    hp: 280,
    revealRadius: 1,
    connectRadius: 4,
    blocksTile: true,
  }),
  lightning_tower: def({
    type: 'lightning_tower',
    label: 'Lightning Tower',
    cost: 220,
    hp: 320,
    revealRadius: 1,
    connectRadius: 4,
    blocksTile: true,
  }),
}

export const BUILD_MENU: BuildingType[] = [
  'transporter',
  'wall',
  'mine_crystal',
  'mine_iron',
  'mine_wood',
  'mine_uranium',
  'cannonball_factory',
  'sawmill',
  'steel_factory',
  'arrow_factory',
  'nuclear_reactor',
  'cannon_tower',
  'arrow_tower',
  'lightning_tower',
]

// Unlock progression: buildings require the Base to reach a given tier.
// This creates a simple tech progression: crystal -> iron -> wood -> uranium.
export const BUILD_UNLOCK_BASE_TIER: Record<BuildingType, number> = {
  base: 1,

  transporter: 1,
  wall: 1,
  mine_crystal: 1,

  mine_iron: 2,
  cannonball_factory: 2,
  cannon_tower: 2,

  mine_wood: 3,
  sawmill: 3,
  steel_factory: 3,
  arrow_factory: 3,
  arrow_tower: 3,

  mine_uranium: 4,
  nuclear_reactor: 4,
  lightning_tower: 4,
  shield_generator: 4,
}

// Max number of buildings of a given type allowed at each tier (T1..T6).
// These caps are meant to be tuned for balance; they prevent runaway spam and
// make upgrading meaningful.
export const BUILD_LIMITS: Record<BuildingType, readonly number[]> = {
  base: [1, 1, 1, 1, 1, 1],

  transporter: [60, 90, 130, 180, 240, 320],
  wall: [180, 260, 360, 480, 650, 900],

  mine_crystal: [10, 12, 14, 16, 18, 20],
  mine_iron: [10, 12, 14, 16, 18, 20],
  mine_wood: [10, 12, 14, 16, 18, 20],
  mine_uranium: [8, 10, 12, 14, 16, 18],

  cannonball_factory: [4, 5, 6, 7, 8, 10],
  sawmill: [4, 5, 6, 7, 8, 10],
  steel_factory: [3, 4, 5, 6, 7, 8],
  arrow_factory: [3, 4, 5, 6, 7, 8],
  nuclear_reactor: [3, 4, 5, 6, 7, 8],
  shield_generator: [2, 3, 4, 5, 6, 7],

  cannon_tower: [10, 12, 14, 16, 18, 22],
  arrow_tower: [10, 12, 14, 16, 18, 22],
  lightning_tower: [6, 7, 8, 10, 12, 14],
}

