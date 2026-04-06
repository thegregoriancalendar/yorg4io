import './style.css'
import { BUILDINGS, BUILD_MENU, RESOURCE_LABEL } from './game/defs'
import { BUILDING_ICON_URL } from './game/icons'
import { render } from './game/render'
import { clearSave, loadOrNew, save } from './game/save'
import {
  countBuildings,
  getMaxTier,
  getUnlockBaseTier,
  getTierLimit,
  getUpgradeCost,
  isUnlocked,
  newGame,
  placeBuilding,
  rebuildAdjacency,
  sellBuilding,
  step,
  upgradeBuilding,
} from './game/sim'
import type { BuildingType, GameState } from './game/types'
import { clamp, nowMs } from './game/util'

const app = document.querySelector<HTMLDivElement>('#app')!

const shell = el('div', { className: 'appShell' })
const sidebar = el('div', { className: 'sidebar' })
const main = el('div', { className: 'main' })
const canvasWrap = el('div', { className: 'canvasWrap' })
const hudBottom = el('div', { className: 'hudBottom' })
const buildBar = el('div', { className: 'buildBar' })
const statusbar = el('div', { className: 'statusbar' })
const statusLeft = el('div', { className: 'statusLeft' })
const statusRight = el('div', { className: 'statusRight' })
statusbar.append(statusLeft, statusRight)
hudBottom.append(buildBar)
canvasWrap.append(hudBottom)
main.append(canvasWrap, statusbar)
shell.append(sidebar, main)
app.replaceChildren(shell)

const title = el('div', { className: 'title', textContent: 'Yorg.io (MVP)' })
const hint = el('div', { className: 'subtle', textContent: '' })
sidebar.append(title, hint)

const statsPanel = el('div', { className: 'panel' })
const statsLines = {
  phase: statLine('Phase', '-'),
  wave: statLine('Wave', '-'),
  money: statLine('Money', '-'),
  skill: statLine('Skill Points', '-'),
}
statsPanel.append(statsLines.phase.row, statsLines.wave.row, statsLines.money.row, statsLines.skill.row)
sidebar.append(statsPanel)

// Build menu now lives as a bottom HUD over the canvas.
const buildGrid = el('div', { className: 'buildGridHud' })
const buildRow1 = el('div', { className: 'buildRow' })
const buildRow2 = el('div', { className: 'buildRow' })
buildGrid.append(buildRow1, buildRow2)
buildBar.append(buildGrid)

const invPanel = el('div', { className: 'panel' })
invPanel.append(el('div', { className: 'title', textContent: 'Base inventory' }))
const invList = el('div', { className: 'subtle' })
invPanel.append(invList)
sidebar.append(invPanel)

const miscPanel = el('div', { className: 'panel' })
miscPanel.append(el('div', { className: 'title', textContent: 'Session' }))
const btnNew = el('button', { className: 'btn', textContent: 'New Game' })
const btnPlaceBase = el('button', { className: 'btn', textContent: 'Place Base' })
const btnClearSave = el('button', { className: 'btn', textContent: 'Clear Save' })
miscPanel.append(btnNew, btnPlaceBase, btnClearSave)
sidebar.append(miscPanel)

const canvas = document.createElement('canvas')
canvasWrap.append(canvas)
const ctx = canvas.getContext('2d')!

const baseTileSize = 22
let zoom = 1
const zoomMin = 0.5
const zoomMax = 3
function tilePx(): number {
  return baseTileSize * zoom
}
const icons = loadIcons()

let viewW = 1
let viewH = 1
let dpr = 1
const cameraTile = { x: 0, y: 0 } // top-left of viewport in world tile coords (can be fractional)
const cameraPx = { x: 0, y: 0 } // derived each frame for renderer

const hoverTip = el('div', { className: 'hoverTip' })
hoverTip.style.display = 'none'
canvasWrap.append(hoverTip)

const hudTip = el('div', { className: 'hoverTip' })
hudTip.style.display = 'none'
canvasWrap.append(hudTip)

const ctxMenu = el('div', { className: 'ctxMenu' })
ctxMenu.style.display = 'none'
canvasWrap.append(ctxMenu)
let ctxOpenForId: string | null = null
let ctxPosX = 0
let ctxPosY = 0

let state: GameState = loadOrNew((Date.now() ^ (Math.random() * 1e9)) | 0)
// After load, rebuild runtime-derived caches.
rebuildAdjacency(state)

resizeCanvas()
centerCameraOnBase()
window.addEventListener('resize', resizeCanvas)

// Build buttons
const buildButtons = new Map<BuildingType, HTMLButtonElement>()
const buildBtnEls = new Map<BuildingType, { costEl: HTMLDivElement; lockEl: HTMLDivElement }>()
const splitAt = Math.ceil(BUILD_MENU.length / 2)
for (let i = 0; i < BUILD_MENU.length; i++) {
  const type = BUILD_MENU[i]!
  const d = BUILDINGS[type]
  const b = el('button', { className: 'btn iconBtn' })
  b.title = `${d.label} ($${d.cost})`
  const img = el('img', { className: 'iconImg' }) as HTMLImageElement
  img.src = BUILDING_ICON_URL[type]
  img.alt = d.label
  const cost = el('div', { className: 'iconCost', textContent: `$${d.cost}` })
  const lock = el('div', { className: 'iconLock', textContent: 'LOCK' })
  b.append(img, cost, lock)
  buildBtnEls.set(type, { costEl: cost, lockEl: lock })
  b.addEventListener('pointerenter', (ev) => {
    const unlocked = isUnlocked(state, type)
    const req = getUnlockBaseTier(type)
    const cur = countBuildings(state, type, 1)
    const lim = getTierLimit(type, 1)
    hudTip.textContent = unlocked
      ? `${d.label} ($${d.cost}) · T1 ${cur}/${lim}`
      : `${d.label} (Locked) · Requires Base T${req}`
    hudTip.style.display = 'block'
    positionFloatingTip(hudTip, (ev as PointerEvent).clientX, (ev as PointerEvent).clientY)
  })
  b.addEventListener('pointermove', (ev) => {
    if (hudTip.style.display === 'none') return
    positionFloatingTip(hudTip, (ev as PointerEvent).clientX, (ev as PointerEvent).clientY)
  })
  b.addEventListener('pointerleave', () => {
    hudTip.style.display = 'none'
  })
  b.onclick = () => {
    if (!isUnlocked(state, type)) {
      state.ui.lastError = `Locked: requires Base tier ${getUnlockBaseTier(type)}.`
      return
    }
    state.ui.selected = { kind: 'place', buildingType: type }
    state.ui.lastError = null
    syncBuildButtons()
  }
  buildButtons.set(type, b)
  ;(i < splitAt ? buildRow1 : buildRow2).append(b)
}
syncBuildButtons()

btnNew.onclick = () => {
  state = newGame((Date.now() ^ (Math.random() * 1e9)) | 0, state.difficulty)
  resizeCanvas()
  centerCameraOnBase()
  syncBuildButtons()
}
btnPlaceBase.onclick = () => {
  const base = Object.values(state.buildings).find((b) => b.type === 'base')
  if (base) return
  state.ui.selected = { kind: 'place', buildingType: 'base' }
  state.ui.lastError = null
  syncBuildButtons()
}
btnClearSave.onclick = () => {
  clearSave()
  state.ui.lastError = 'Save cleared.'
}

// status controls
const pillPhase = pill('-')
const pillWave = pill('-')
const pillMoney = pill('-')
const pillSpeed = pill('-')
const pillError = el('div', { className: 'pill error', textContent: '' })
statusLeft.append(pillPhase, pillWave, pillMoney, pillSpeed, pillError)

const btnPause = el('button', { className: 'btn', textContent: 'Pause' })
const btn1x = el('button', { className: 'btn', textContent: '1x' })
const btn4x = el('button', { className: 'btn', textContent: '4x' })
statusRight.append(btnPause, btn1x, btn4x)

btnPause.onclick = () => {
  state.paused = !state.paused
  btnPause.textContent = state.paused ? 'Resume' : 'Pause'
}
btn1x.onclick = () => (state.timeScale = 1)
btn4x.onclick = () => (state.timeScale = 4)

// input
canvas.addEventListener('contextmenu', (e) => e.preventDefault())
const drag = { active: false, moved: false, startX: 0, startY: 0, camX: 0, camY: 0 }
canvas.addEventListener('pointerdown', (e) => {
  canvas.setPointerCapture(e.pointerId)
  if (e.button === 2) {
    state.ui.selected = { kind: 'none' }
    state.ui.lastError = null
    closeCtxMenu()
    syncBuildButtons()
    return
  }
  if (e.button !== 0) return
  drag.active = true
  drag.moved = false
  drag.startX = e.clientX
  drag.startY = e.clientY
  drag.camX = cameraTile.x
  drag.camY = cameraTile.y
})
canvas.addEventListener('pointermove', (e) => {
  if (drag.active) {
    const dx = e.clientX - drag.startX
    const dy = e.clientY - drag.startY
    if (!drag.moved && Math.abs(dx) + Math.abs(dy) > 3) drag.moved = true
    if (drag.moved) {
      const t = tilePx()
      cameraTile.x = drag.camX - dx / t
      cameraTile.y = drag.camY - dy / t
      clampCamera()
      state.ui.hoverTile = null
      hideHoverTip()
      return
    }
  }
  const p = mouseToTile(e)
  state.ui.hoverTile = p
  updateHoverTip(e, p)
})
canvas.addEventListener('pointerup', (e) => {
  if (e.button !== 0) return
  const wasDrag = drag.moved
  drag.active = false
  drag.moved = false
  if (wasDrag) return

  const p = mouseToTile(e)
  if (!p) return

  const existingId = state.buildingAt[`${p.x},${p.y}`]
  if (existingId) {
    state.ui.selected = { kind: 'none' }
    syncBuildButtons()
    openCtxMenuFor(existingId, e.clientX, e.clientY)
    return
  }

  closeCtxMenu()
  if (state.ui.selected.kind !== 'place') return
  const t = state.ui.selected.buildingType
  const res = placeBuilding(state, t, p.x, p.y)
  state.ui.lastError = res.ok ? null : res.reason
  if (res.ok && t === 'base') {
    state.ui.selected = { kind: 'none' }
    centerCameraOnBase()
  }
  syncBuildButtons()
})
canvas.addEventListener('pointercancel', () => {
  drag.active = false
  drag.moved = false
})
canvas.addEventListener('mouseleave', () => {
  drag.active = false
  drag.moved = false
  state.ui.hoverTile = null
  hideHoverTip()
})

canvas.addEventListener(
  'wheel',
  (e) => {
    e.preventDefault()
    if (!Number.isFinite(e.deltaY) || e.deltaY === 0) return

    const rect = canvas.getBoundingClientRect()
    const vx = ((e.clientX - rect.left) / rect.width) * viewW
    const vy = ((e.clientY - rect.top) / rect.height) * viewH

    const beforeTile = tilePx()
    const worldX = cameraTile.x + vx / beforeTile
    const worldY = cameraTile.y + vy / beforeTile

    const zoomStep = e.deltaY > 0 ? 0.9 : 1.1
    zoom = clamp(zoom * zoomStep, zoomMin, zoomMax)

    const afterTile = tilePx()
    cameraTile.x = worldX - vx / afterTile
    cameraTile.y = worldY - vy / afterTile
    clampCamera()
  },
  { passive: false },
)

window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    state.ui.selected = { kind: 'none' }
    closeCtxMenu()
    syncBuildButtons()
  }
  if (e.key === ' ') {
    state.paused = !state.paused
    btnPause.textContent = state.paused ? 'Resume' : 'Pause'
    e.preventDefault()
  }
  if (e.key === '1') state.timeScale = 1
  if (e.key === '4') state.timeScale = 4
})

window.addEventListener('mousedown', (e) => {
  if (ctxMenu.style.display === 'none') return
  const t = e.target as Node | null
  if (t && ctxMenu.contains(t)) return
  closeCtxMenu()
})

// loop
let last = nowMs()
let uiAcc = 0
function frame() {
  const t = nowMs()
  const dt = clamp((t - last) / 1000, 0, 0.05)
  last = t

  step(state, dt)

  cameraPx.x = cameraTile.x * tilePx()
  cameraPx.y = cameraTile.y * tilePx()
  render(ctx, state, { tileSize: tilePx(), icons, cameraPx, viewport: { w: viewW, h: viewH } })

  uiAcc += dt
  if (uiAcc >= 0.12) {
    uiAcc = 0
    syncUI()
  }

  if (state.time - state.runtime.lastSaveAt > 5) {
    state.runtime.lastSaveAt = state.time
    save(state)
  }

  requestAnimationFrame(frame)
}
requestAnimationFrame(frame)

function syncUI(): void {
  const phaseLeft = Math.max(0, Math.ceil(state.phaseTimeLeft))
  statsLines.phase.val.textContent = `${state.phase.toUpperCase()} (${phaseLeft}s)`
  statsLines.wave.val.textContent = `${state.wave}`
  statsLines.money.val.textContent = `${state.money}`
  statsLines.skill.val.textContent = `${state.skillPoints}`

  pillPhase.textContent = `${state.phase.toUpperCase()} · ${phaseLeft}s`
  pillWave.textContent = `Wave ${state.wave}`
  pillMoney.textContent = `$${state.money}`
  pillSpeed.textContent = state.paused ? 'Paused' : state.timeScale === 4 ? '4x' : '1x'

  const base = Object.values(state.buildings).find((b) => b.type === 'base')
  hint.textContent = base
    ? 'Left-click to place. Right-click to cancel. Build only during Day.'
    : 'Place your Base anywhere to begin. Left-click to place. Right-click to cancel.'
  btnPlaceBase.style.display = base ? 'none' : 'inline-block'

  if (!base) {
    invList.textContent = '-'
  } else {
    const entries = Object.entries(base.inv).filter(([, v]) => (v ?? 0) > 0)
    if (!entries.length) invList.textContent = '(empty)'
    else {
      invList.innerHTML = entries
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([k, v]) => `${RESOURCE_LABEL[k as keyof typeof RESOURCE_LABEL]}: <b>${v}</b>`)
        .join('<br/>')
    }
  }

  pillError.textContent = state.ui.lastError ? state.ui.lastError : ''
}

function syncBuildButtons(): void {
  const hasBase = Object.values(state.buildings).some((b) => b.type === 'base')
  for (const [type, btn] of buildButtons) {
    const isActive = state.ui.selected.kind === 'place' && state.ui.selected.buildingType === type
    btn.classList.toggle('active', isActive)
    const atCap = countBuildings(state, type, 1) >= getTierLimit(type, 1)
    const unlocked = isUnlocked(state, type)
    btn.classList.toggle('locked', !unlocked)
    const els = buildBtnEls.get(type)
    if (els) {
      els.lockEl.style.display = unlocked ? 'none' : 'block'
    }
    btn.disabled = !hasBase || !unlocked || state.money < BUILDINGS[type].cost || atCap
  }
}

function resizeCanvas(): void {
  const rect = canvasWrap.getBoundingClientRect()
  viewW = Math.max(1, Math.floor(rect.width))
  viewH = Math.max(1, Math.floor(rect.height))
  dpr = Math.max(1, window.devicePixelRatio || 1)
  canvas.width = Math.max(1, Math.floor(viewW * dpr))
  canvas.height = Math.max(1, Math.floor(viewH * dpr))
  canvas.style.width = `${viewW}px`
  canvas.style.height = `${viewH}px`
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  ctx.imageSmoothingEnabled = false
  clampCamera()
}

function centerCameraOnBase(): void {
  const base = Object.values(state.buildings).find((b) => b.type === 'base')
  if (base) {
    cameraTile.x = base.pos.x + 0.5 - viewW / (2 * tilePx())
    cameraTile.y = base.pos.y + 0.5 - viewH / (2 * tilePx())
  } else {
    // No base yet: start centered on the map.
    cameraTile.x = state.map.w / 2 - viewW / (2 * tilePx())
    cameraTile.y = state.map.h / 2 - viewH / (2 * tilePx())
  }
  clampCamera()
}

function clampCamera(): void {
  const t = tilePx()
  const maxX = Math.max(0, state.map.w - viewW / t)
  const maxY = Math.max(0, state.map.h - viewH / t)
  cameraTile.x = clamp(cameraTile.x, 0, maxX)
  cameraTile.y = clamp(cameraTile.y, 0, maxY)
}

function mouseToTile(e: MouseEvent | PointerEvent): { x: number; y: number } | null {
  const rect = canvas.getBoundingClientRect()
  const sx = (e.clientX - rect.left) / rect.width
  const sy = (e.clientY - rect.top) / rect.height
  const vx = sx * viewW
  const vy = sy * viewH
  const t = tilePx()
  const x = Math.floor(cameraTile.x + vx / t)
  const y = Math.floor(cameraTile.y + vy / t)
  if (x < 0 || y < 0 || x >= state.map.w || y >= state.map.h) return null
  return { x, y }
}

function updateHoverTip(e: MouseEvent | PointerEvent, tile: { x: number; y: number } | null): void {
  if (!tile) return hideHoverTip()
  const id = state.buildingAt[`${tile.x},${tile.y}`]
  if (!id) return hideHoverTip()
  const b = state.buildings[id]
  if (!b) return hideHoverTip()
  if (!b.type.includes('tower')) return hideHoverTip()
  const label = `${BUILDINGS[b.type].label} · T${b.tier}`

  hoverTip.textContent = label
  hoverTip.style.display = 'block'
  positionFloatingTip(hoverTip, e.clientX, e.clientY)
}

function hideHoverTip(): void {
  hoverTip.style.display = 'none'
}

function positionFloatingTip(node: HTMLElement, clientX: number, clientY: number): void {
  const pad = 12
  let x = clientX + pad
  let y = clientY + pad

  node.style.left = `${x}px`
  node.style.top = `${y}px`

  const r = node.getBoundingClientRect()
  const margin = 8
  if (r.right > window.innerWidth - margin) x -= r.width + pad * 2
  if (r.bottom > window.innerHeight - margin) y -= r.height + pad * 2

  // Avoid bottom HUD overlap so it doesn't look clipped.
  const hud = buildBar.getBoundingClientRect()
  const rr = { left: x, top: y, right: x + r.width, bottom: y + r.height }
  const intersectsHud =
    rr.right > hud.left && rr.left < hud.right && rr.bottom > hud.top && rr.top < hud.bottom
  if (intersectsHud) y = hud.top - r.height - 10

  x = Math.max(margin, Math.min(x, window.innerWidth - r.width - margin))
  y = Math.max(margin, Math.min(y, window.innerHeight - r.height - margin))

  node.style.left = `${x}px`
  node.style.top = `${y}px`
}

function openCtxMenuFor(id: string, clientX: number, clientY: number): void {
  const b = state.buildings[id]
  if (!b) return
  ctxOpenForId = id
  ctxPosX = clientX
  ctxPosY = clientY

  const title = `${BUILDINGS[b.type].label} (T${b.tier})`
  const maxTier = getMaxTier(state)
  const nextTier = b.tier + 1
  const capNext = b.type === 'base' ? Number.POSITIVE_INFINITY : getTierLimit(b.type, nextTier)
  const curNext = b.type === 'base' ? 0 : countBuildings(state, b.type, nextTier)
  const canUpgrade =
    b.type === 'base' ? b.tier < 6 : b.tier < maxTier && curNext < capNext
  const upgradeCost = canUpgrade ? getUpgradeCost(b.type, nextTier) : 0

  ctxMenu.replaceChildren(
    el('div', { className: 'ctxTitle', textContent: title }),
    el('div', {
      className: 'ctxHint subtle',
      textContent:
        b.type === 'base'
          ? `Upgrade limit: T6 · Hold Shift to upgrade all same type + tier`
          : `Upgrade limit: T${maxTier} (Base) · Next-tier cap: ${curNext}/${capNext} · Hold Shift to upgrade all same type + tier`,
    }),
  )

  const btnRow = el('div', { className: 'ctxRow' })

  const btnUpgrade = el('button', {
    className: 'btn',
    textContent: canUpgrade ? `Upgrade ($${upgradeCost})` : `Upgrade (Max)`,
  }) as HTMLButtonElement
  btnUpgrade.disabled = !canUpgrade
  btnUpgrade.onclick = (ev) => {
    ev.stopPropagation()
    const shift = (ev as MouseEvent).shiftKey
    doUpgrade(id, shift)
  }

  const btnSell = el('button', { className: 'btn', textContent: 'Sell' }) as HTMLButtonElement
  btnSell.disabled = b.type === 'base'
  btnSell.onclick = (ev) => {
    ev.stopPropagation()
    const res = sellBuilding(state, id)
    state.ui.lastError = res.ok ? null : res.reason
    closeCtxMenu()
    syncBuildButtons()
  }

  btnRow.append(btnUpgrade, btnSell)
  ctxMenu.append(btnRow)

  ctxMenu.style.display = 'block'
  const pad = 12
  ctxMenu.style.left = `${clientX + pad}px`
  ctxMenu.style.top = `${clientY + pad}px`
}

function doUpgrade(id: string, shift: boolean): void {
  const b = state.buildings[id]
  if (!b) return
  if (!shift) {
    const res = upgradeBuilding(state, id)
    state.ui.lastError = res.ok ? null : res.reason
    syncBuildButtons()
    openCtxMenuFor(id, ctxPosX, ctxPosY)
    return
  }

  // Shift-upgrade: all buildings of same type AND same tier
  const type = b.type
  const tier = b.tier
  const ids = Object.values(state.buildings)
    .filter((x) => x.type === type && x.tier === tier)
    .map((x) => x.id)
  const nextTier = tier + 1
  const cap = getTierLimit(type, nextTier)
  const curNext = countBuildings(state, type, nextTier)
  if (curNext + ids.length > cap) {
    state.ui.lastError = `Tier cap reached: ${BUILDINGS[type].label} T${nextTier} (${curNext}/${cap}).`
    return
  }
  const costEach = getUpgradeCost(type, nextTier)
  const total = costEach * ids.length
  if (state.money < total) {
    state.ui.lastError = `Not enough money to upgrade ${ids.length} buildings ($${total}).`
    return
  }
  for (const bid of ids) {
    const r = upgradeBuilding(state, bid)
    if (!r.ok) {
      state.ui.lastError = r.reason
      return
    }
  }
  state.ui.lastError = null
  syncBuildButtons()
  if (ctxOpenForId) openCtxMenuFor(ctxOpenForId, ctxPosX, ctxPosY)
}

function closeCtxMenu(): void {
  ctxOpenForId = null
  ctxMenu.style.display = 'none'
}

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Partial<HTMLElementTagNameMap[K]> & { className?: string; textContent?: string } = {},
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag)
  Object.assign(node, props)
  return node
}

function statLine(label: string, value: string) {
  const row = el('div', { className: 'row' })
  const key = el('div', { className: 'subtle', textContent: label })
  const val = el('div', { textContent: value })
  row.append(key, val)
  return { row, val }
}

function pill(text: string) {
  return el('div', { className: 'pill', textContent: text })
}

function loadIcons(): Partial<Record<BuildingType, HTMLImageElement>> {
  const out: Partial<Record<BuildingType, HTMLImageElement>> = {}
  for (const t of Object.keys(BUILDING_ICON_URL) as BuildingType[]) {
    const img = new Image()
    img.decoding = 'async'
    img.src = BUILDING_ICON_URL[t]
    out[t] = img
  }
  return out
}
