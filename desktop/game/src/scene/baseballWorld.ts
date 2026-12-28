import * as THREE from 'three'
import { CF_FENCE_FT, LF_FENCE_FT, RF_FENCE_FT } from '../physics/baseball'
import { feetToMeters } from '../physics/units'
import {
  DIRT,
  GOLD,
  WALL,
  addLights,
  adBoard,
  diamondGrassTexture,
  makeCloud,
  makeFanGeometry,
  makeMountainRange,
  makeSkyDome,
  makeSun,
  outlined,
  shadowed,
  toon,
  toonMap,
} from './comic'

export interface BaseballWorld {
  scene: THREE.Scene
  ball: THREE.Mesh
  tracer: THREE.Group
  scoreboard: THREE.Mesh
  clouds: THREE.Group[]
  crowd: THREE.InstancedMesh
  celebrating: boolean
}

export function updateScoreboard(
  mesh: THREE.Mesh,
  text: string,
  flash = '',
): void {
  const canvas = document.createElement('canvas')
  canvas.width = 1024
  canvas.height = 512
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  ctx.fillStyle = '#101828'
  ctx.fillRect(0, 0, 1024, 512)
  ctx.fillStyle = '#1a2740'
  for (let y = 0; y < 512; y += 8) {
    for (let x = 0; x < 1024; x += 8) {
      if ((x + y) % 16 === 0) ctx.fillRect(x, y, 3, 3)
    }
  }
  ctx.strokeStyle = '#ffd638'
  ctx.lineWidth = 18
  ctx.strokeRect(14, 14, 996, 484)
  ctx.fillStyle = '#ffe27a'
  ctx.font = 'bold 72px Bangers, Nunito, sans-serif'
  ctx.textAlign = 'center'
  ctx.fillText('RANGE SHOT DERBY', 512, 92)
  ctx.fillStyle = '#ffffff'
  ctx.font = 'bold 64px Nunito, sans-serif'
  text.split('\n').forEach((line, i) => ctx.fillText(line, 512, 210 + i * 82))
  if (flash) {
    ctx.fillStyle = '#fa4752'
    ctx.font = 'bold 92px Bangers, Nunito, sans-serif'
    ctx.fillText(flash, 512, 455)
  }
  const material = mesh.material as THREE.MeshBasicMaterial
  material.map?.dispose()
  material.map = new THREE.CanvasTexture(canvas)
  material.needsUpdate = true
}

function makeFloodlight(x: number, z: number): THREE.Group {
  const group = new THREE.Group()
  const pole = outlined(new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.38, 24, 12), toon(0xd9dde3)), 1.03)
  pole.position.y = 12
  group.add(pole)
  const bank = outlined(new THREE.Mesh(new THREE.BoxGeometry(4.6, 2.4, 0.55), toon(0xfff1a0)), 1.025)
  bank.position.set(0, 24.2, 0.4)
  group.add(bank)
  for (let i = 0; i < 6; i += 1) {
    const lamp = new THREE.Mesh(
      new THREE.SphereGeometry(0.28, 12, 10),
      new THREE.MeshBasicMaterial({ color: 0xfff6c8 }),
    )
    lamp.position.set(-1.6 + (i % 3) * 1.6, 23.8 + Math.floor(i / 3) * 0.7, 0.7)
    group.add(lamp)
  }
  const beam = new THREE.Mesh(
    new THREE.ConeGeometry(8.5, 22, 24, 1, true),
    new THREE.MeshBasicMaterial({
      color: 0xfff1a0,
      transparent: true,
      opacity: 0.1,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  )
  beam.position.set(0, 13.2, 5)
  beam.rotation.x = Math.PI
  group.add(beam)
  group.position.set(x, 0, z)
  return group
}

function makeSkyline(): THREE.Group {
  const group = new THREE.Group()
  const colors = [0x2c4468, 0xb4533a, 0x243e62, 0xc4923a, 0x3d5f8f, 0x5a406c, 0x314868]
  for (let i = 0; i < 22; i += 1) {
    const h = 14 + (i % 7) * 4.5 + (i % 3) * 2
    const w = 4.4 + (i % 4) * 1.1
    const building = outlined(new THREE.Mesh(new THREE.BoxGeometry(w, h, 5.5), toon(colors[i % colors.length])), 1.016)
    building.position.set(-78 + i * 7.1, h / 2, (i % 3) * 2.2)
    group.add(building)
    const cols = Math.max(2, Math.floor(w / 1.6))
    const rows = Math.floor(h / 2.5)
    for (let row = 0; row < rows; row += 1) {
      for (let col = 0; col < cols; col += 1) {
        const win = new THREE.Mesh(
          new THREE.PlaneGeometry(0.55, 0.75),
          new THREE.MeshBasicMaterial({ color: (row + col + i) % 3 === 0 ? 0xffe27a : 0x8fd4ff }),
        )
        win.position.set(
          -78 + i * 7.1 - w / 2 + 0.9 + col * 1.35,
          1.8 + row * 2.3,
          2.85 + (i % 3) * 2.2,
        )
        group.add(win)
      }
    }
    if (i % 5 === 0) {
      const spire = outlined(new THREE.Mesh(new THREE.ConeGeometry(0.45, 4.2, 10), toon(0xf4f1e4)), 1.03)
      spire.position.set(-78 + i * 7.1, h + 2.1, (i % 3) * 2.2)
      group.add(spire)
    }
    if (i % 6 === 2) {
      const tank = outlined(new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.2, 2.2, 12), toon(0x8a8f99)), 1.03)
      tank.position.set(-78 + i * 7.1, h + 1.2, (i % 3) * 2.2)
      group.add(tank)
    }
  }
  const wheel = outlined(new THREE.Mesh(new THREE.TorusGeometry(7.5, 0.28, 10, 36), toon(0xf4f1e4)), 1.02)
  wheel.position.set(86, 12, 4)
  group.add(wheel)
  for (let i = 0; i < 8; i += 1) {
    const spoke = outlined(new THREE.Mesh(new THREE.BoxGeometry(0.12, 14.6, 0.12), toon(0xd9dde3)), 1.04)
    spoke.position.set(86, 12, 4)
    spoke.rotation.z = (i / 8) * Math.PI
    group.add(spoke)
  }
  const axle = outlined(new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 1.2, 10), toon(0xc4452d)), 1.04)
  axle.rotation.x = Math.PI / 2
  axle.position.set(86, 12, 4)
  group.add(axle)
  const bridge = outlined(new THREE.Mesh(new THREE.BoxGeometry(32, 0.55, 2.4), toon(0xd9dde3)), 1.02)
  bridge.position.set(-92, 9, 8)
  group.add(bridge)
  for (const x of [-104, -80]) {
    const pier = outlined(new THREE.Mesh(new THREE.BoxGeometry(1.3, 12, 1.3), toon(0xb0b6c0)), 1.03)
    pier.position.set(x, 6, 8)
    group.add(pier)
    const cable = outlined(new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 16, 8), toon(0xf4f1e4)), 1.06)
    cable.position.set(x + 8, 12, 8)
    cable.rotation.z = x < -90 ? 0.7 : -0.7
    group.add(cable)
  }
  return group
}

function grassDiamond(): THREE.Shape {
  const shape = new THREE.Shape()
  const base = feetToMeters(63.6)
  shape.moveTo(0, -feetToMeters(8))
  shape.lineTo(base - 1.2, -base)
  shape.lineTo(0, -(base * 2 - 1.4))
  shape.lineTo(-base + 1.2, -base)
  shape.closePath()
  return shape
}

function makeWallPanel(angle: number, radius: number): THREE.Group {
  const group = new THREE.Group()
  const panel = outlined(new THREE.Mesh(new THREE.BoxGeometry(7.4, 3.4, 1.15), toon(WALL)), 1.016)
  panel.position.y = 1.7
  group.add(panel)
  const pad = outlined(new THREE.Mesh(new THREE.BoxGeometry(7.4, 0.28, 1.25), toon(GOLD)), 1.02)
  pad.position.y = 3.5
  group.add(pad)
  group.position.set(Math.sin(angle) * radius, 0, Math.cos(angle) * radius)
  group.lookAt(0, 0, 0)
  return group
}

export function buildBaseballWorld(): BaseballWorld {
  const scene = new THREE.Scene()
  scene.fog = new THREE.Fog(0xc9a0b8, 170, 440)
  addLights(scene, true)
  scene.add(makeSkyDome(true))
  scene.add(makeSun())

  const grass = shadowed(
    new THREE.Mesh(new THREE.CircleGeometry(feetToMeters(430), 96), toonMap(diamondGrassTexture())),
    false,
    true,
  )
  grass.rotation.x = -Math.PI / 2
  scene.add(grass)

  const warning = shadowed(
    new THREE.Mesh(new THREE.RingGeometry(feetToMeters(346), feetToMeters(368), 96), toon(0xc4843a)),
    false,
    true,
  )
  warning.rotation.x = -Math.PI / 2
  warning.position.y = 0.03
  scene.add(warning)

  const dirt = outlined(
    new THREE.Mesh(new THREE.CircleGeometry(feetToMeters(95), 72), toon(DIRT)),
    1.008,
  )
  dirt.rotation.x = -Math.PI / 2
  dirt.position.set(0, 0.045, feetToMeters(58))
  scene.add(dirt)

  const homeDirt = outlined(new THREE.Mesh(new THREE.CircleGeometry(feetToMeters(13), 40), toon(DIRT)), 1.01)
  homeDirt.rotation.x = -Math.PI / 2
  homeDirt.position.set(0, 0.05, 0.4)
  scene.add(homeDirt)

  const diamondMat = toon(0x62e85a)
  diamondMat.side = THREE.DoubleSide
  const diamond = outlined(new THREE.Mesh(new THREE.ShapeGeometry(grassDiamond(), 8), diamondMat), 1.01)
  diamond.rotation.x = -Math.PI / 2
  diamond.position.y = 0.06
  scene.add(diamond)

  const mound = outlined(new THREE.Mesh(new THREE.CylinderGeometry(2.55, 3.15, 0.42, 32), toon(0xb56d32)), 1.025)
  mound.position.set(0, 0.2, feetToMeters(60.5))
  scene.add(mound)
  const rubber = outlined(new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.08, 0.22), toon(0xf4f1e4)), 1.05)
  rubber.position.set(0, 0.44, feetToMeters(60.5))
  scene.add(rubber)

  const plateShape = new THREE.Shape()
  plateShape.moveTo(-0.28, -0.22)
  plateShape.lineTo(0.28, -0.22)
  plateShape.lineTo(0.28, 0.08)
  plateShape.lineTo(0, 0.32)
  plateShape.lineTo(-0.28, 0.08)
  plateShape.closePath()
  const plateMat = toon(0xf4f1e4)
  plateMat.side = THREE.DoubleSide
  const plate = outlined(new THREE.Mesh(new THREE.ShapeGeometry(plateShape), plateMat), 1.04)
  plate.rotation.x = -Math.PI / 2
  plate.position.set(0, 0.08, 0)
  scene.add(plate)

  for (const [x, z] of [
    [feetToMeters(63.6), feetToMeters(63.6)],
    [0, feetToMeters(127.3)],
    [-feetToMeters(63.6), feetToMeters(63.6)],
  ] as Array<[number, number]>) {
    const bag = outlined(new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.1, 0.72), toon(0xf4f1e4)), 1.04)
    bag.position.set(x, 0.1, z)
    scene.add(bag)
    const cut = outlined(new THREE.Mesh(new THREE.CircleGeometry(2.4, 28), toon(DIRT)), 1.01)
    cut.rotation.x = -Math.PI / 2
    cut.position.set(x, 0.055, z)
    scene.add(cut)
  }

  for (const x of [-1.35, 1.35]) {
    const box = new THREE.Mesh(
      new THREE.RingGeometry(0.95, 1.12, 4),
      new THREE.MeshBasicMaterial({ color: 0xf4f1e4, side: THREE.DoubleSide }),
    )
    box.rotation.x = -Math.PI / 2
    box.rotation.z = Math.PI / 4
    box.scale.set(1, 1.7, 1)
    box.position.set(x, 0.07, 0.15)
    scene.add(box)
  }
  for (const x of [-4.6, 4.6]) {
    const deck = new THREE.Mesh(
      new THREE.RingGeometry(1.15, 1.32, 28),
      new THREE.MeshBasicMaterial({ color: 0xf4f1e4, side: THREE.DoubleSide }),
    )
    deck.rotation.x = -Math.PI / 2
    deck.position.set(x, 0.07, -2.4)
    scene.add(deck)
  }

  const foulMat = new THREE.MeshBasicMaterial({ color: 0xf4f1e4 })
  for (const side of [-1, 1]) {
    const line = new THREE.Mesh(new THREE.PlaneGeometry(0.16, feetToMeters(330)), foulMat)
    line.rotation.x = -Math.PI / 2
    line.rotation.z = side * (Math.PI / 4)
    line.position.set(side * feetToMeters(116), 0.065, feetToMeters(116))
    scene.add(line)
  }

  const wallRadius = feetToMeters(365)
  for (let i = 0; i <= 36; i += 1) {
    const angle = -Math.PI / 3.6 + (i / 36) * (Math.PI / 1.8)
    scene.add(makeWallPanel(angle, wallRadius))
  }

  const markers: Array<[string, number]> = [
    ['330', -40],
    ['375', -20],
    ['400', 0],
    ['375', 20],
    ['330', 40],
  ]
  for (const [label, deg] of markers) {
    const angle = (deg * Math.PI) / 180
    const canvas = document.createElement('canvas')
    canvas.width = 256
    canvas.height = 128
    const ctx = canvas.getContext('2d')
    if (ctx) {
      ctx.fillStyle = '#145c28'
      ctx.fillRect(0, 0, 256, 128)
      ctx.fillStyle = '#ffe27a'
      ctx.font = 'bold 72px Nunito, sans-serif'
      ctx.textAlign = 'center'
      ctx.fillText(label, 128, 82)
    }
    const sign = new THREE.Mesh(
      new THREE.PlaneGeometry(6.2, 3.1),
      new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(canvas) }),
    )
    sign.position.set(Math.sin(angle) * (wallRadius - 0.7), 2.15, Math.cos(angle) * (wallRadius - 0.7))
    sign.lookAt(0, 2.15, 0)
    scene.add(sign)
  }

  const ads = [
    ['COMET COLA', '#c4452d', -28],
    ['INK BAT CO', '#2f6fe0', -10],
    ['BAY BANK', '#f0b429', 12],
    ['STAR CLEATS', '#7a3cff', 30],
  ] as Array<[string, string, number]>
  for (const [text, color, deg] of ads) {
    const angle = (deg * Math.PI) / 180
    const board = adBoard(text, color)
    board.position.set(Math.sin(angle) * (wallRadius - 0.65), 1.15, Math.cos(angle) * (wallRadius - 0.65))
    board.lookAt(0, 1.15, 0)
    scene.add(board)
  }

  for (const side of [-1, 1]) {
    const pole = outlined(new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 18, 12), toon(GOLD)), 1.05)
    const dist = side < 0 ? LF_FENCE_FT : RF_FENCE_FT
    pole.position.set(side * feetToMeters(dist) * Math.sin(Math.PI / 4), 9, feetToMeters(dist) * Math.cos(Math.PI / 4))
    scene.add(pole)
    const screen = outlined(new THREE.Mesh(new THREE.BoxGeometry(0.1, 7, 3.4), toon(0xf4f1e4)), 1.03)
    screen.position.copy(pole.position)
    screen.position.y = 12.5
    scene.add(screen)
  }

  const thetaStart = -Math.PI / 2.15
  const thetaLength = Math.PI / 1.075
  const standMat = toon(0x2a558c)
  standMat.side = THREE.DoubleSide
  const fasciaMat = toon(0x1a1a22)
  fasciaMat.side = THREE.DoubleSide
  const treadMat = toon(0x244a7a)
  treadMat.side = THREE.DoubleSide
  for (let tier = 0; tier < 10; tier += 1) {
    const radius = feetToMeters(CF_FENCE_FT) + 10 + tier * 2.35
    const riser = shadowed(
      new THREE.Mesh(
        new THREE.CylinderGeometry(radius, radius, 1.15, 72, 1, true, thetaStart, thetaLength),
        standMat,
      ),
      true,
      true,
    )
    riser.position.y = 3.6 + tier * 1.28
    scene.add(riser)
    const tread = shadowed(
      new THREE.Mesh(
        new THREE.RingGeometry(radius - 1.15, radius + 0.15, 72, 1, thetaStart + Math.PI / 2, thetaLength),
        treadMat,
      ),
      false,
      true,
    )
    tread.rotation.x = -Math.PI / 2
    tread.position.y = 4.18 + tier * 1.28
    scene.add(tread)
  }
  const fascia = outlined(
    new THREE.Mesh(
      new THREE.CylinderGeometry(
        feetToMeters(CF_FENCE_FT) + 12,
        feetToMeters(CF_FENCE_FT) + 12,
        1.6,
        72,
        1,
        true,
        thetaStart,
        thetaLength,
      ),
      fasciaMat,
    ),
    1.012,
  )
  fascia.position.y = 2.6
  scene.add(fascia)

  const upperStart = feetToMeters(CF_FENCE_FT) + 36
  const upperMat = toon(0x234878)
  upperMat.side = THREE.DoubleSide
  for (let tier = 0; tier < 6; tier += 1) {
    const radius = upperStart + tier * 2.4
    const riser = shadowed(
      new THREE.Mesh(
        new THREE.CylinderGeometry(radius, radius, 1.2, 64, 1, true, thetaStart + 0.08, thetaLength - 0.16),
        upperMat,
      ),
      true,
      true,
    )
    riser.position.y = 17.6 + tier * 1.32
    scene.add(riser)
  }

  const roof = outlined(
    new THREE.Mesh(
      new THREE.RingGeometry(upperStart - 2, upperStart + 16, 64, 1, thetaStart + Math.PI / 2, thetaLength),
      toon(0xc4452d),
    ),
    1.012,
  )
  roof.rotation.x = -Math.PI / 2
  roof.position.y = 26.4
  scene.add(roof)

  const ledCanvas = document.createElement('canvas')
  ledCanvas.width = 1024
  ledCanvas.height = 64
  const ledCtx = ledCanvas.getContext('2d')
  if (ledCtx) {
    ledCtx.fillStyle = '#141218'
    ledCtx.fillRect(0, 0, 1024, 64)
    ledCtx.fillStyle = '#ffd638'
    ledCtx.font = 'bold 36px Bangers, sans-serif'
    ledCtx.textAlign = 'center'
    ledCtx.fillText('RANGE SHOT DERBY   ·   MOONSHOT ZONE   ·   RANGE SHOT DERBY', 512, 42)
  }
  const led = new THREE.Mesh(
    new THREE.CylinderGeometry(
      feetToMeters(CF_FENCE_FT) + 11.4,
      feetToMeters(CF_FENCE_FT) + 11.4,
      1.3,
      72,
      1,
      true,
      thetaStart,
      thetaLength,
    ),
    new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(ledCanvas), side: THREE.DoubleSide }),
  )
  led.position.y = 16.2
  scene.add(led)

  const crowdGeo = makeFanGeometry()
  const crowdMat = toon(0xffffff)
  const crowd = new THREE.InstancedMesh(crowdGeo, crowdMat, 640)
  const dummy = new THREE.Object3D()
  const palette = [0xfa4752, 0xffd638, 0x2f6fe0, 0x38c752, 0xffffff, 0xff8a3d, 0x7a3cff]
  for (let i = 0; i < 640; i += 1) {
    const row = i % 40
    const tier = Math.floor(i / 40)
    const angle = thetaStart + 0.08 + (row / 39) * (thetaLength - 0.16)
    const radius = feetToMeters(CF_FENCE_FT) + 9.2 + (tier % 10) * 2.35
    const y = 4.25 + (tier % 10) * 1.28 + (tier >= 10 ? 13.4 : 0)
    dummy.position.set(Math.sin(angle) * radius, y, Math.cos(angle) * radius)
    dummy.lookAt(0, y, 0)
    dummy.scale.setScalar(2.35 + (i % 5) * 0.08)
    dummy.updateMatrix()
    crowd.setMatrixAt(i, dummy.matrix)
    crowd.setColorAt(i, new THREE.Color(palette[i % palette.length]))
  }
  crowd.instanceMatrix.needsUpdate = true
  if (crowd.instanceColor) crowd.instanceColor.needsUpdate = true
  crowd.castShadow = true
  scene.add(crowd)

  for (const [x, z] of [
    [-78, 36],
    [78, 36],
    [-86, 108],
    [86, 108],
    [-48, 158],
    [48, 158],
  ] as Array<[number, number]>) {
    scene.add(makeFloodlight(x, z))
  }

  const boardZ = feetToMeters(CF_FENCE_FT) + 9
  for (const x of [-18, 18]) {
    const tower = outlined(new THREE.Mesh(new THREE.BoxGeometry(1.4, 34, 1.4), toon(0x2a2e38)), 1.02)
    tower.position.set(x, 17, boardZ)
    scene.add(tower)
  }
  const truss = outlined(new THREE.Mesh(new THREE.BoxGeometry(42, 1.1, 1.2), toon(0x2a2e38)), 1.02)
  truss.position.set(0, 38.5, boardZ)
  scene.add(truss)
  const header = outlined(new THREE.Mesh(new THREE.BoxGeometry(38, 4.2, 1.1), toon(0xc4452d)), 1.016)
  header.position.set(0, 41.2, boardZ)
  scene.add(header)
  const headerCanvas = document.createElement('canvas')
  headerCanvas.width = 1024
  headerCanvas.height = 128
  const headerCtx = headerCanvas.getContext('2d')
  if (headerCtx) {
    headerCtx.fillStyle = '#c4452d'
    headerCtx.fillRect(0, 0, 1024, 128)
    headerCtx.fillStyle = '#ffe27a'
    headerCtx.font = 'bold 72px Bangers, sans-serif'
    headerCtx.textAlign = 'center'
    headerCtx.fillText('RANGE SHOT DERBY', 512, 84)
  }
  const headerLabel = new THREE.Mesh(
    new THREE.PlaneGeometry(36, 3.6),
    new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(headerCanvas) }),
  )
  headerLabel.position.set(0, 41.2, boardZ - 0.6)
  headerLabel.rotation.y = Math.PI
  scene.add(headerLabel)

  const boardFrame = outlined(new THREE.Mesh(new THREE.BoxGeometry(40, 24, 1.5), toon(0x1a1a22)), 1.016)
  boardFrame.position.set(0, 26, boardZ)
  scene.add(boardFrame)
  const scoreboard = new THREE.Mesh(
    new THREE.PlaneGeometry(36.5, 21),
    new THREE.MeshBasicMaterial({ color: 0xfff1a0, side: THREE.DoubleSide }),
  )
  scoreboard.position.set(0, 26, boardZ - 0.85)
  scoreboard.rotation.y = Math.PI
  scene.add(scoreboard)
  updateScoreboard(scoreboard, 'HR 0    OUTS 0/10\nEXIT --    DIST --')

  for (let i = 0; i < 18; i += 1) {
    const bulb = new THREE.Mesh(
      new THREE.SphereGeometry(0.28, 10, 8),
      new THREE.MeshBasicMaterial({ color: i % 2 === 0 ? 0xfff1a0 : 0xfa4752 }),
    )
    const t = i / 17
    bulb.position.set(-18 + t * 36, 38.2, boardZ - 0.7)
    scene.add(bulb)
  }
  for (const x of [-16, 16]) {
    const pole = outlined(new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 6, 8), toon(0xf4f1e4)), 1.06)
    pole.position.set(x, 46, boardZ)
    scene.add(pole)
    const pennant = outlined(new THREE.Mesh(new THREE.PlaneGeometry(3.4, 1.5, 6, 2), toon(x < 0 ? 0xfa4752 : 0xffd638)), 1.03)
    pennant.position.set(x + 1.7, 48, boardZ)
    scene.add(pennant)
  }

  const skyline = makeSkyline()
  skyline.position.set(0, 0, feetToMeters(CF_FENCE_FT) + 42)
  scene.add(skyline)

  scene.add(makeMountainRange(248, 0x3d4f78, 320, 34, 40, false, 4.1))

  const clouds: THREE.Group[] = []
  for (const [x, y, z, s] of [
    [-44, 34, 40, 1.35],
    [42, 38, 74, 1.55],
    [0, 42, 124, 1.22],
    [-22, 36, 22, 1.12],
  ] as Array<[number, number, number, number]>) {
    const cloud = makeCloud(clouds.length + 2)
    cloud.position.set(x, y, z)
    cloud.scale.setScalar(s)
    scene.add(cloud)
    clouds.push(cloud)
  }

  const ball = outlined(new THREE.Mesh(new THREE.SphereGeometry(0.32, 24, 18), toon(0xf7f3e8)), 1.05)
  ball.position.set(0, 0.95, 0.2)
  scene.add(ball)

  const tee = outlined(new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.07, 0.9, 12), toon(0x222222)), 1.06)
  tee.position.set(0, 0.45, 0.2)
  scene.add(tee)

  const tracer = new THREE.Group()
  scene.add(tracer)

  return { scene, ball, tracer, scoreboard, clouds, crowd, celebrating: false }
}

export function animateBaseballWorld(world: BaseballWorld, time: number): void {
  world.clouds.forEach((cloud, i) => {
    cloud.position.x += Math.sin(time * 0.1 + i) * 0.006
  })
  if (!world.celebrating) return
  const dummy = new THREE.Object3D()
  for (let i = 0; i < world.crowd.count; i += 1) {
    world.crowd.getMatrixAt(i, dummy.matrix)
    dummy.matrix.decompose(dummy.position, dummy.quaternion, dummy.scale)
    dummy.position.y += Math.sin(time * 9 + i * 0.35) * 0.045
    dummy.updateMatrix()
    world.crowd.setMatrixAt(i, dummy.matrix)
  }
  world.crowd.instanceMatrix.needsUpdate = true
}
