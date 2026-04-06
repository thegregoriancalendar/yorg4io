export type Phase = 'day' | 'night'

export type ResourceType =
  | 'crystal_raw'
  | 'crystal_processed'
  | 'iron_ore'
  | 'wood'
  | 'uranium_ore'
  | 'cannonball'
  | 'arrow_shaft'
  | 'steel'
  | 'arrow'
  | 'nuclear_power'
  | 'shield'

export type BuildingType =
  | 'base'
  | 'transporter'
  | 'mine_crystal'
  | 'mine_iron'
  | 'mine_wood'
  | 'mine_uranium'
  | 'cannonball_factory'
  | 'sawmill'
  | 'steel_factory'
  | 'arrow_factory'
  | 'nuclear_reactor'
  | 'shield_generator'
  | 'wall'
  | 'cannon_tower'
  | 'arrow_tower'
  | 'lightning_tower'

export type EnemyType = 'zombie' | 'screamer' | 'invisible' | 'dread_lord'

export type Difficulty = 'easy' | 'medium' | 'hard' | 'impossible'

export type Vec2 = { x: number; y: number }

export type Tile = {
  blocked: boolean
  visible: boolean
  discovered: boolean
}

export type ResourceNode = {
  id: string
  kind: 'crystal' | 'iron' | 'wood' | 'uranium'
  pos: Vec2
}

export type Inventory = Partial<Record<ResourceType, number>>

export type Building = {
  id: string
  type: BuildingType
  pos: Vec2
  tier: number
  hp: number
  hpMax: number
  revealRadius: number
  connectRadius: number
  inv: Inventory
}

export type Enemy = {
  id: string
  type: EnemyType
  pos: { x: number; y: number } // continuous, in tile coords
  hp: number
  hpMax: number
  speed: number // tiles/sec
  targetPath: Vec2[]
  pathIdx: number
  visible: boolean
}

export type Packet = {
  id: string
  resource: ResourceType
  amount: number
  path: string[] // building ids
  segIdx: number
  segT: number // 0..1
  speed: number // segments/sec-ish (scaled by distance)
}

export type SelectedBuild =
  | { kind: 'none' }
  | { kind: 'place'; buildingType: BuildingType }

export type GameMap = {
  w: number
  h: number
  tiles: Tile[]
}

export type GameState = {
  seed: number
  difficulty: Difficulty
  time: number
  phase: Phase
  phaseTimeLeft: number
  dayLength: number
  nightLength: number
  wave: number
  paused: boolean
  timeScale: 0 | 1 | 4

  money: number
  skillPoints: number

  map: GameMap
  resources: ResourceNode[]
  buildings: Record<string, Building>
  buildingAt: Record<string, string> // "x,y" -> buildingId
  enemies: Record<string, Enemy>
  packets: Record<string, Packet>

  runtime: {
    prodAcc: Record<string, number>
    attackCd: Record<string, number>
    lastAdjacencyAt: number
    adjacency: Record<string, string[]>
    lastSaveAt: number
    placedAt: Record<string, number>
  }

  ui: {
    selected: SelectedBuild
    hoverTile: Vec2 | null
    lastError: string | null
  }
}

export type BuildingDef = {
  type: BuildingType
  label: string
  cost: number
  hp: number
  revealRadius: number
  connectRadius: number
  blocksTile: boolean
}

