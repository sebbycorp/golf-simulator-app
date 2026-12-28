import * as THREE from 'three'
import { CF_FENCE_FT, LF_FENCE_FT, RF_FENCE_FT } from '../physics/baseball'
import { feetToMeters } from '../physics/units'
import {
  adBoard,
  addLights,
  glow,
  makeCloud,
  makeFanGeometry,
  makeMountainRange,
  makeSkyDome,
  shadowed,
  solid,
  surface,
} from './pbr'

export interface BaseballWorld {
  scene: THREE.Scene
  ball: THREE.Mesh
  tracer: THREE.Group
  scoreboard: THREE.Mesh
  clouds: THREE.Group[]
  crowd: THREE.InstancedMesh
  celebrating: boolean
}

export function updateScoreboard(mesh: THREE.Mesh, text: string, flash = ''): void {
  const canvas = document.createElement('canvas')
  canvas.width = 1024
  canvas.height = 512
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  ctx.fillStyle = '#071018'
  ctx.fillRect(0, 0, 1024, 512)
  ctx.fillStyle = '#123044'
  for (let y = 6; y < 512; y += 10) {
    for (let x = 6; x < 1024; x += 10) ctx.fillRect(x, y, 4, 4)
  }
  ctx.fillStyle = '#7af0ff'
  ctx.font = 'italic 800 64px "Barlow Condensed", Nunito, sans-serif'
  ctx.textAlign = 'center'
  ctx.fillText('RANGE SHOT DERBY', 512, 88)
  ctx.fillStyle = '#ffffff'
  ctx.font = 'italic 800 58px "Barlow Condensed", Nunito, sans-serif'
  text.split('\n').forEach((line, i) => ctx.fillText(line, 512, 210 + i * 78))
  if (flash) {
    ctx.fillStyle = '#ffd27a'
    ctx.font = 'italic 800 72px "Barlow Condensed", Nunito, sans-serif'
    ctx.fillText(flash, 512, 450)
  }
  const material = mesh.material as THREE.MeshStandardMaterial
  const map = new THREE.CanvasTexture(canvas)
  map.colorSpace = THREE.SRGBColorSpace
  material.map?.dispose()
  material.emissiveMap?.dispose()
  material.map = map
  material.emissiveMap = map
  material.emissive = new THREE.Color(0xffffff)
  material.emissiveIntensity = 0.72
  material.needsUpdate = true
}

function makeFloodlight(x: number, z: number): THREE.Group {
  const group = new THREE.Group()
  const pole = shadowed(new THREE.Mesh(
    new THREE.CylinderGeometry(0.26, 0.38, 24, 16),
    surface('steel', 1, { color: 0xd9dde3 }),
  ))
  pole.position.y = 12
  group.add(pole)
  const bank = shadowed(new THREE.Mesh(new THREE.BoxGeometry(4.6, 2.4, 0.55), surface('steel', 1, { color: 0xcfd6de })))
  bank.position.set(0, 24.2, 0.4)
  group.add(bank)
  for (let i = 0; i < 6; i += 1) {
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.28, 14, 12), glow(0xfff4d2, 3.2))
    lamp.position.set(-1.6 + (i % 3) * 1.6, 23.8 + Math.floor(i / 3) * 0.7, 0.7)
    group.add(lamp)
  }
  const beam = new THREE.Mesh(
    new THREE.ConeGeometry(8.5, 22, 28, 1, true),
    new THREE.MeshBasicMaterial({
      color: 0xfff1c8,
      transparent: true,
      opacity: 0.22,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  )
  beam.position.set(0, 13.2, 5)
  beam.rotation.x = Math.PI
  group.add(beam)
  const spot = new THREE.SpotLight(0xfff1d0, 40, 90, 0.42, 0.45, 1.2)
  spot.position.set(0, 24, 0.6)
  spot.target.position.set(0, 0, 18)
  group.add(spot)
  group.add(spot.target)
  group.position.set(x, 0, z)
  return group
}

function makeSkyline(): THREE.Group {
  const group = new THREE.Group()
  const colors = [0x2c4468, 0x8a4a3a, 0x243e62, 0x8a7040, 0x3d5f8f, 0x5a406c, 0x314868]
  for (let i = 0; i < 22; i += 1) {
    const h = 14 + (i % 7) * 4.5 + (i % 3) * 2
    const w = 4.4 + (i % 4) * 1.1
    const building = shadowed(new THREE.Mesh(
      new THREE.BoxGeometry(w, h, 5.5),
      surface('stone', 1.4, { color: colors[i % colors.length] }),
    ))
    building.position.set(-78 + i * 7.1, h / 2, (i % 3) * 2.2)
    group.add(building)
    const cols = Math.max(2, Math.floor(w / 1.6))
    const rows = Math.floor(h / 2.5)
    for (let row = 0; row < rows; row += 1) {
      for (let col = 0; col < cols; col += 1) {
        const lit = (row + col + i) % 3 === 0
        const win = new THREE.Mesh(
          new THREE.PlaneGeometry(0.55, 0.75),
          lit ? glow(0xffe27a, 1.6) : solid(0x8fd4ff, { roughness: 0.2, metalness: 0.4 }),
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
      const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.28, 12, 10), glow(0xff5a4a, 2.4))
      beacon.position.set(-78 + i * 7.1, h + 0.6, (i % 3) * 2.2)
      group.add(beacon)
    }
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
  const panel = shadowed(new THREE.Mesh(
    new THREE.BoxGeometry(7.4, 3.4, 1.15),
    solid(0x1d5c34, { roughness: 0.82 }),
  ))
  panel.position.y = 1.7
  group.add(panel)
  const pad = shadowed(new THREE.Mesh(new THREE.BoxGeometry(7.4, 0.22, 1.25), glow(0xffd638, 0.7)))
  pad.position.y = 3.48
  group.add(pad)
  group.position.set(Math.sin(angle) * radius, 0, Math.cos(angle) * radius)
  group.lookAt(0, 0, 0)
  return group
}

export function buildBaseballWorld(): BaseballWorld {
  const scene = new THREE.Scene()
  scene.fog = new THREE.Fog(0xc98478, 180, 460)
  addLights(scene, true)
  scene.add(makeSkyDome(true))

  const grass = shadowed(
    new THREE.Mesh(new THREE.CircleGeometry(feetToMeters(430), 128), surface('checker', 14)),
    false,
    true,
  )
  grass.rotation.x = -Math.PI / 2
  scene.add(grass)

  const warning = shadowed(
    new THREE.Mesh(new THREE.RingGeometry(feetToMeters(346), feetToMeters(368), 128), surface('clay', 8)),
    false,
    true,
  )
  warning.rotation.x = -Math.PI / 2
  warning.position.y = 0.03
  scene.add(warning)

  const dirt = shadowed(new THREE.Mesh(new THREE.CircleGeometry(feetToMeters(95), 96), surface('clay', 6)), false, true)
  dirt.rotation.x = -Math.PI / 2
  dirt.position.set(0, 0.045, feetToMeters(58))
  scene.add(dirt)

  const homeDirt = shadowed(new THREE.Mesh(new THREE.CircleGeometry(feetToMeters(13), 48), surface('clay', 3)), false, true)
  homeDirt.rotation.x = -Math.PI / 2
  homeDirt.position.set(0, 0.05, 0.4)
  scene.add(homeDirt)

  const diamondMat = surface('grass', 4, { color: 0xb6f08a })
  diamondMat.side = THREE.DoubleSide
  const diamond = shadowed(new THREE.Mesh(new THREE.ShapeGeometry(grassDiamond(), 12), diamondMat), false, true)
  diamond.rotation.x = -Math.PI / 2
  diamond.position.y = 0.06
  scene.add(diamond)

  const mound = shadowed(new THREE.Mesh(
    new THREE.SphereGeometry(3.2, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2),
    surface('clay', 2, { color: 0xd2a06a }),
  ))
  mound.position.set(0, 0.02, feetToMeters(60.5))
  scene.add(mound)
  const rubber = shadowed(new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.08, 0.22), solid(0xf4f1e4, { roughness: 0.4 })))
  rubber.position.set(0, 0.42, feetToMeters(60.5))
  scene.add(rubber)

  const plateShape = new THREE.Shape()
  plateShape.moveTo(-0.28, -0.22)
  plateShape.lineTo(0.28, -0.22)
  plateShape.lineTo(0.28, 0.08)
  plateShape.lineTo(0, 0.32)
  plateShape.lineTo(-0.28, 0.08)
  plateShape.closePath()
  const plateMat = solid(0xf4f1e4, { roughness: 0.35 })
  plateMat.side = THREE.DoubleSide
  const plate = shadowed(new THREE.Mesh(new THREE.ShapeGeometry(plateShape), plateMat), false, true)
  plate.rotation.x = -Math.PI / 2
  plate.position.set(0, 0.08, 0)
  scene.add(plate)

  for (const [x, z] of [
    [feetToMeters(63.6), feetToMeters(63.6)],
    [0, feetToMeters(127.3)],
    [-feetToMeters(63.6), feetToMeters(63.6)],
  ] as Array<[number, number]>) {
    const bag = shadowed(new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.1, 0.72), solid(0xf4f1e4)))
    bag.position.set(x, 0.1, z)
    scene.add(bag)
    const cut = shadowed(new THREE.Mesh(new THREE.CircleGeometry(2.4, 32), surface('clay', 2)), false, true)
    cut.rotation.x = -Math.PI / 2
    cut.position.set(x, 0.055, z)
    scene.add(cut)
  }

  const chalk = new THREE.MeshBasicMaterial({ color: 0xf7f4ec })
  for (const x of [-1.35, 1.35]) {
    const box = new THREE.Mesh(new THREE.RingGeometry(0.95, 1.12, 4), chalk)
    box.rotation.x = -Math.PI / 2
    box.rotation.z = Math.PI / 4
    box.scale.set(1, 1.7, 1)
    box.position.set(x, 0.07, 0.15)
    scene.add(box)
  }
  for (const x of [-4.6, 4.6]) {
    const deck = new THREE.Mesh(new THREE.RingGeometry(1.15, 1.32, 32), chalk)
    deck.rotation.x = -Math.PI / 2
    deck.position.set(x, 0.07, -2.4)
    scene.add(deck)
  }

  for (const side of [-1, 1]) {
    const line = new THREE.Mesh(new THREE.PlaneGeometry(0.16, feetToMeters(330)), chalk)
    line.rotation.x = -Math.PI / 2
    line.rotation.z = side * (Math.PI / 4)
    line.position.set(side * feetToMeters(116), 0.065, feetToMeters(116))
    scene.add(line)
  }

  const wallRadius = feetToMeters(365)
  for (let i = 0; i <= 48; i += 1) {
    const angle = -Math.PI / 3.6 + (i / 48) * (Math.PI / 1.8)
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
      ctx.font = 'italic 800 72px "Barlow Condensed", Nunito, sans-serif'
      ctx.textAlign = 'center'
      ctx.fillText(label, 128, 82)
    }
    const map = new THREE.CanvasTexture(canvas)
    map.colorSpace = THREE.SRGBColorSpace
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(6.2, 3.1), new THREE.MeshBasicMaterial({ map }))
    sign.position.set(Math.sin(angle) * (wallRadius - 0.7), 2.15, Math.cos(angle) * (wallRadius - 0.7))
    sign.lookAt(0, 2.15, 0)
    scene.add(sign)
  }

  const ads = [
    ['COMET COLA', '#c4452d', -28],
    ['RANGE BAT CO', '#2f6fe0', -10],
    ['BAY BANK', '#d4a017', 12],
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
    const pole = shadowed(new THREE.Mesh(
      new THREE.CylinderGeometry(0.14, 0.16, 18, 14),
      glow(0xffd638, 0.8),
    ))
    const dist = side < 0 ? LF_FENCE_FT : RF_FENCE_FT
    pole.position.set(side * feetToMeters(dist) * Math.sin(Math.PI / 4), 9, feetToMeters(dist) * Math.cos(Math.PI / 4))
    scene.add(pole)
    const screen = shadowed(new THREE.Mesh(
      new THREE.BoxGeometry(0.1, 7, 3.4),
      solid(0xf4f1e4, { roughness: 0.4, transparent: true, opacity: 0.55 }),
    ))
    screen.position.copy(pole.position)
    screen.position.y = 12.5
    scene.add(screen)
  }

  const thetaStart = -Math.PI / 2.15
  const thetaLength = Math.PI / 1.075
  const standMat = surface('steel', 2, { color: 0x3d6ea8 })
  standMat.side = THREE.DoubleSide
  const fasciaMat = surface('steel', 2, { color: 0x1c2430 })
  fasciaMat.side = THREE.DoubleSide
  const treadMat = surface('steel', 2, { color: 0x315f96 })
  treadMat.side = THREE.DoubleSide
  for (let tier = 0; tier < 10; tier += 1) {
    const radius = feetToMeters(CF_FENCE_FT) + 10 + tier * 2.35
    const riser = shadowed(new THREE.Mesh(
      new THREE.CylinderGeometry(radius, radius, 1.15, 96, 1, true, thetaStart, thetaLength),
      standMat,
    ))
    riser.position.y = 3.6 + tier * 1.28
    scene.add(riser)
    const tread = shadowed(new THREE.Mesh(
      new THREE.RingGeometry(radius - 1.15, radius + 0.15, 96, 1, thetaStart + Math.PI / 2, thetaLength),
      treadMat,
    ), false, true)
    tread.rotation.x = -Math.PI / 2
    tread.position.y = 4.18 + tier * 1.28
    scene.add(tread)
  }
  const fascia = shadowed(new THREE.Mesh(
    new THREE.CylinderGeometry(
      feetToMeters(CF_FENCE_FT) + 12,
      feetToMeters(CF_FENCE_FT) + 12,
      1.6,
      96,
      1,
      true,
      thetaStart,
      thetaLength,
    ),
    fasciaMat,
  ))
  fascia.position.y = 2.6
  scene.add(fascia)

  const upperStart = feetToMeters(CF_FENCE_FT) + 36
  const upperMat = surface('steel', 2, { color: 0x2c568c })
  upperMat.side = THREE.DoubleSide
  for (let tier = 0; tier < 6; tier += 1) {
    const radius = upperStart + tier * 2.4
    const riser = shadowed(new THREE.Mesh(
      new THREE.CylinderGeometry(radius, radius, 1.2, 80, 1, true, thetaStart + 0.08, thetaLength - 0.16),
      upperMat,
    ))
    riser.position.y = 17.6 + tier * 1.32
    scene.add(riser)
  }

  const roof = shadowed(new THREE.Mesh(
    new THREE.RingGeometry(upperStart - 2, upperStart + 16, 80, 1, thetaStart + Math.PI / 2, thetaLength),
    surface('steel', 2, { color: 0x8a4034 }),
  ))
  roof.rotation.x = -Math.PI / 2
  roof.position.y = 26.4
  scene.add(roof)

  const ledCanvas = document.createElement('canvas')
  ledCanvas.width = 1024
  ledCanvas.height = 64
  const ledCtx = ledCanvas.getContext('2d')
  if (ledCtx) {
    ledCtx.fillStyle = '#071018'
    ledCtx.fillRect(0, 0, 1024, 64)
    ledCtx.fillStyle = '#7af0ff'
    ledCtx.font = 'italic 800 34px "Barlow Condensed", Nunito, sans-serif'
    ledCtx.textAlign = 'center'
    ledCtx.fillText('RANGE SHOT DERBY    ·    MOONSHOT ZONE    ·    RANGE SHOT DERBY', 512, 42)
  }
  const ledMap = new THREE.CanvasTexture(ledCanvas)
  ledMap.colorSpace = THREE.SRGBColorSpace
  const led = new THREE.Mesh(
    new THREE.CylinderGeometry(
      feetToMeters(CF_FENCE_FT) + 11.4,
      feetToMeters(CF_FENCE_FT) + 11.4,
      1.3,
      96,
      1,
      true,
      thetaStart,
      thetaLength,
    ),
    new THREE.MeshStandardMaterial({
      map: ledMap,
      emissive: 0xffffff,
      emissiveMap: ledMap,
      emissiveIntensity: 1.3,
      side: THREE.DoubleSide,
      roughness: 0.35,
    }),
  )
  led.position.y = 16.2
  scene.add(led)

  const crowdGeo = makeFanGeometry()
  const crowdMat = solid(0xffffff, { roughness: 0.55 })
  const crowd = new THREE.InstancedMesh(crowdGeo, crowdMat, 640)
  const dummy = new THREE.Object3D()
  const palette = [0xe24b4b, 0xf0c14a, 0x3d78d8, 0x3cbf62, 0xf4f1ea, 0xff8a3d, 0x8a5cff]
  for (let i = 0; i < 640; i += 1) {
    const row = i % 40
    const tier = Math.floor(i / 40)
    const angle = thetaStart + 0.08 + (row / 39) * (thetaLength - 0.16)
    const radius = feetToMeters(CF_FENCE_FT) + 9.2 + (tier % 10) * 2.35
    const y = 4.25 + (tier % 10) * 1.28 + (tier >= 10 ? 13.4 : 0)
    dummy.position.set(Math.sin(angle) * radius, y, Math.cos(angle) * radius)
    dummy.lookAt(0, y, 0)
    dummy.scale.setScalar(2.7 + (i % 5) * 0.08)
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
    const tower = shadowed(new THREE.Mesh(new THREE.BoxGeometry(1.4, 34, 1.4), surface('steel', 1, { color: 0x8d97a6 })))
    tower.position.set(x, 17, boardZ)
    scene.add(tower)
  }
  const truss = shadowed(new THREE.Mesh(new THREE.BoxGeometry(42, 1.1, 1.2), surface('steel', 1, { color: 0x9aa3b0 })))
  truss.position.set(0, 38.5, boardZ)
  scene.add(truss)
  const header = shadowed(new THREE.Mesh(new THREE.BoxGeometry(38, 4.2, 1.1), solid(0x1a3048, { roughness: 0.4 })))
  header.position.set(0, 41.2, boardZ)
  scene.add(header)
  const headerCanvas = document.createElement('canvas')
  headerCanvas.width = 1024
  headerCanvas.height = 128
  const headerCtx = headerCanvas.getContext('2d')
  if (headerCtx) {
    headerCtx.fillStyle = '#102033'
    headerCtx.fillRect(0, 0, 1024, 128)
    headerCtx.fillStyle = '#7af0ff'
    headerCtx.font = 'italic 800 68px "Barlow Condensed", Nunito, sans-serif'
    headerCtx.textAlign = 'center'
    headerCtx.fillText('RANGE SHOT DERBY', 512, 84)
  }
  const headerMap = new THREE.CanvasTexture(headerCanvas)
  headerMap.colorSpace = THREE.SRGBColorSpace
  const headerLabel = new THREE.Mesh(
    new THREE.PlaneGeometry(36, 3.6),
    new THREE.MeshStandardMaterial({
      map: headerMap,
      emissive: 0xffffff,
      emissiveMap: headerMap,
      emissiveIntensity: 1.2,
    }),
  )
  headerLabel.position.set(0, 41.2, boardZ - 0.6)
  headerLabel.rotation.y = Math.PI
  scene.add(headerLabel)

  const boardFrame = shadowed(new THREE.Mesh(new THREE.BoxGeometry(40, 24, 1.5), surface('steel', 1, { color: 0x2a3340 })))
  boardFrame.position.set(0, 26, boardZ)
  scene.add(boardFrame)
  const scoreboard = new THREE.Mesh(
    new THREE.PlaneGeometry(36.5, 21),
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.3, emissiveIntensity: 1.1 }),
  )
  scoreboard.position.set(0, 26, boardZ - 0.85)
  scoreboard.rotation.y = Math.PI
  scene.add(scoreboard)
  updateScoreboard(scoreboard, 'HR 0    OUTS 0/10\nEXIT --    DIST --')

  const skyline = makeSkyline()
  skyline.position.set(0, 0, feetToMeters(CF_FENCE_FT) + 42)
  scene.add(skyline)
  scene.add(makeMountainRange(248, 0x5d6d88, 320, 34, 40, false, 4.1))

  const clouds: THREE.Group[] = []
  for (const [x, y, z, s] of [
    [-44, 36, 48, 1.4],
    [46, 40, 82, 1.6],
    [-8, 44, 130, 1.25],
    [-28, 38, 28, 1.15],
  ] as Array<[number, number, number, number]>) {
    const cloud = makeCloud(clouds.length + 2)
    cloud.position.set(x, y, z)
    cloud.scale.setScalar(s)
    scene.add(cloud)
    clouds.push(cloud)
  }

  const ball = shadowed(new THREE.Mesh(
    new THREE.SphereGeometry(0.32, 32, 24),
    new THREE.MeshPhysicalMaterial({
      color: 0xf7f3e8,
      roughness: 0.38,
      clearcoat: 0.4,
      clearcoatRoughness: 0.3,
    }),
  ))
  ball.position.set(0, 0.95, 0.2)
  scene.add(ball)

  const tee = shadowed(new THREE.Mesh(
    new THREE.CylinderGeometry(0.045, 0.07, 0.9, 14),
    solid(0x222222, { roughness: 0.45 }),
  ))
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
