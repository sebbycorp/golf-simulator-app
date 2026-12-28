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
  makeMountain,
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
  ctx.fillStyle = '#142033'
  ctx.fillRect(0, 0, 1024, 512)
  ctx.strokeStyle = '#ffd638'
  ctx.lineWidth = 22
  ctx.strokeRect(12, 12, 1000, 488)
  ctx.fillStyle = '#ffe27a'
  ctx.font = 'bold 78px Bangers, Nunito, sans-serif'
  ctx.textAlign = 'center'
  ctx.fillText('RANGE SHOT DERBY', 512, 96)
  ctx.fillStyle = '#ffffff'
  ctx.font = 'bold 68px Nunito, sans-serif'
  text.split('\n').forEach((line, i) => ctx.fillText(line, 512, 210 + i * 82))
  if (flash) {
    ctx.fillStyle = '#fa4752'
    ctx.font = 'bold 96px Bangers, Nunito, sans-serif'
    ctx.fillText(flash, 512, 455)
  }
  const material = mesh.material as THREE.MeshBasicMaterial
  material.map?.dispose()
  material.map = new THREE.CanvasTexture(canvas)
  material.needsUpdate = true
}

function makeFloodlight(x: number, z: number): THREE.Group {
  const group = new THREE.Group()
  const pole = outlined(new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.4, 22, 8), toon(0xd9dde3)), 1.08)
  pole.position.y = 11
  group.add(pole)
  const bank = outlined(new THREE.Mesh(new THREE.BoxGeometry(4.2, 2.2, 0.6), toon(0xfff1a0)), 1.06)
  bank.position.set(0, 22.2, 0.4)
  group.add(bank)
  const beam = new THREE.Mesh(
    new THREE.ConeGeometry(7, 18, 16, 1, true),
    new THREE.MeshBasicMaterial({ color: 0xfff1a0, transparent: true, opacity: 0.12, side: THREE.DoubleSide }),
  )
  beam.position.set(0, 13, 4)
  beam.rotation.x = Math.PI
  group.add(beam)
  group.position.set(x, 0, z)
  return group
}

function makeSkyline(): THREE.Group {
  const group = new THREE.Group()
  const colors = [0x3d5a80, 0xc45a3a, 0x2f4a6d, 0xd9a441, 0x4a6fa5, 0x6b4c7a]
  for (let i = 0; i < 16; i += 1) {
    const h = 12 + (i % 6) * 5
    const w = 5 + (i % 3) * 1.4
    const building = outlined(new THREE.Mesh(new THREE.BoxGeometry(w, h, 6), toon(colors[i % colors.length])), 1.03)
    building.position.set(-56 + i * 7.2, h / 2, (i % 2) * 2)
    group.add(building)
    for (let row = 0; row < Math.floor(h / 3); row += 1) {
      for (let col = 0; col < 2; col += 1) {
        const win = new THREE.Mesh(
          new THREE.PlaneGeometry(0.7, 0.9),
          new THREE.MeshBasicMaterial({ color: (row + col + i) % 3 === 0 ? 0xffe27a : 0x8fd4ff }),
        )
        win.position.set(-56 + i * 7.2 - 1.1 + col * 2.1, 2 + row * 2.6, 3.1 + (i % 2) * 2)
        group.add(win)
      }
    }
    if (i % 5 === 0) {
      const spire = outlined(new THREE.Mesh(new THREE.ConeGeometry(0.5, 4, 6), toon(0xf4f1e4)), 1.08)
      spire.position.set(-56 + i * 7.2, h + 2, (i % 2) * 2)
      group.add(spire)
    }
  }
  const tower = outlined(new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.4, 5, 10), toon(0x8a8f99)), 1.05)
  tower.position.set(62, 16, 2)
  group.add(tower)
  const tank = outlined(new THREE.Mesh(new THREE.SphereGeometry(2.6, 10, 8), toon(0xc4452d)), 1.05)
  tank.position.set(62, 19.5, 2)
  group.add(tank)
  const bridge = outlined(new THREE.Mesh(new THREE.BoxGeometry(28, 0.6, 2.2), toon(0xd9dde3)), 1.04)
  bridge.position.set(-70, 8, 6)
  group.add(bridge)
  for (const x of [-80, -60]) {
    const pier = outlined(new THREE.Mesh(new THREE.BoxGeometry(1.2, 10, 1.2), toon(0xb0b6c0)), 1.06)
    pier.position.set(x, 5, 6)
    group.add(pier)
  }
  return group
}

export function buildBaseballWorld(): BaseballWorld {
  const scene = new THREE.Scene()
  scene.fog = new THREE.Fog(0xb7e0ff, 150, 400)
  addLights(scene)
  scene.add(makeSkyDome())
  scene.add(makeSun())

  const grass = shadowed(
    new THREE.Mesh(new THREE.CircleGeometry(feetToMeters(430), 72), toonMap(diamondGrassTexture())),
    false,
    false,
  )
  grass.rotation.x = -Math.PI / 2
  scene.add(grass)

  const warning = shadowed(
    new THREE.Mesh(new THREE.RingGeometry(feetToMeters(348), feetToMeters(368), 64), toon(0xc4843a)),
    false,
    true,
  )
  warning.rotation.x = -Math.PI / 2
  warning.position.y = 0.03
  scene.add(warning)

  const dirt = outlined(new THREE.Mesh(new THREE.CircleGeometry(feetToMeters(95), 48), toon(DIRT)), 1.01)
  dirt.rotation.x = -Math.PI / 2
  dirt.position.y = 0.04
  scene.add(dirt)

  const diamond = outlined(new THREE.Mesh(new THREE.CircleGeometry(feetToMeters(62), 4), toon(0x3dcc58)), 1.01)
  diamond.rotation.x = -Math.PI / 2
  diamond.rotation.z = Math.PI / 4
  diamond.position.set(0, 0.05, feetToMeters(45))
  scene.add(diamond)

  const mound = outlined(new THREE.Mesh(new THREE.CylinderGeometry(2.7, 3.1, 0.38, 20), toon(0xb56d32)), 1.05)
  mound.position.set(0, 0.18, feetToMeters(60.5))
  scene.add(mound)
  const rubber = outlined(new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.08, 0.22), toon(0xf4f1e4)), 1.12)
  rubber.position.set(0, 0.4, feetToMeters(60.5))
  scene.add(rubber)

  const plate = outlined(new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.06, 0.55), toon(0xf4f1e4)), 1.1)
  plate.position.set(0, 0.07, 0)
  scene.add(plate)

  for (const [x, z] of [
    [feetToMeters(63.6), feetToMeters(63.6)],
    [0, feetToMeters(127.3)],
    [-feetToMeters(63.6), feetToMeters(63.6)],
  ] as Array<[number, number]>) {
    const base = outlined(new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.08, 0.7), toon(0xf4f1e4)), 1.1)
    base.position.set(x, 0.08, z)
    scene.add(base)
  }

  for (const x of [-1.3, 1.3]) {
    const box = outlined(new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.04, 2.2), toon(0xf4f1e4)), 1.08)
    box.position.set(x, 0.06, 0.2)
    scene.add(box)
  }

  const foulMat = new THREE.MeshBasicMaterial({ color: 0xf4f1e4 })
  for (const side of [-1, 1]) {
    const line = new THREE.Mesh(new THREE.PlaneGeometry(0.18, feetToMeters(330)), foulMat)
    line.rotation.x = -Math.PI / 2
    line.rotation.z = side * (Math.PI / 4)
    line.position.set(side * feetToMeters(116), 0.06, feetToMeters(116))
    scene.add(line)
  }

  const wallRadius = feetToMeters(365)
  for (let i = 0; i <= 28; i += 1) {
    const angle = -Math.PI / 4 + (i / 28) * (Math.PI / 2)
    const panel = outlined(new THREE.Mesh(new THREE.BoxGeometry(8.8, 8.4, 1.2), toon(WALL)), 1.03)
    panel.position.set(Math.sin(angle) * wallRadius, 4.2, Math.cos(angle) * wallRadius)
    panel.lookAt(0, 4.2, 0)
    scene.add(panel)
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
    sign.position.set(Math.sin(angle) * (wallRadius - 0.8), 5.2, Math.cos(angle) * (wallRadius - 0.8))
    sign.lookAt(0, 5.2, 0)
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
    board.position.set(Math.sin(angle) * (wallRadius - 0.7), 2.2, Math.cos(angle) * (wallRadius - 0.7))
    board.lookAt(0, 2.2, 0)
    scene.add(board)
  }

  const poleGeo = new THREE.CylinderGeometry(0.16, 0.16, 16, 8)
  for (const side of [-1, 1]) {
    const pole = outlined(new THREE.Mesh(poleGeo, toon(GOLD)), 1.15)
    const dist = side < 0 ? LF_FENCE_FT : RF_FENCE_FT
    pole.position.set(side * feetToMeters(dist) * Math.sin(Math.PI / 4), 8, feetToMeters(dist) * Math.cos(Math.PI / 4))
    scene.add(pole)
    const screen = outlined(new THREE.Mesh(new THREE.BoxGeometry(0.12, 6, 3.2), toon(0xf4f1e4)), 1.06)
    screen.position.copy(pole.position)
    screen.position.y = 11
    scene.add(screen)
  }

  const standMat = toon(0x2f5f96)
  const deckCount = 10
  for (let tier = 0; tier < deckCount; tier += 1) {
    for (let i = 0; i <= 20; i += 1) {
      const angle = -Math.PI / 2.4 + (i / 20) * (Math.PI / 1.2)
      const radius = feetToMeters(CF_FENCE_FT) + 10 + tier * 2.8
      const row = outlined(new THREE.Mesh(new THREE.BoxGeometry(9.2, 1.35, 2.6), standMat), 1.02)
      row.position.set(Math.sin(angle) * radius, 2.2 + tier * 1.45, Math.cos(angle) * radius)
      row.lookAt(0, row.position.y, 0)
      scene.add(row)
    }
  }
  const roof = outlined(new THREE.Mesh(new THREE.BoxGeometry(70, 0.6, 8), toon(0xc4452d)), 1.02)
  roof.position.set(0, 18.5, feetToMeters(CF_FENCE_FT) + 28)
  scene.add(roof)

  const crowdGeo = new THREE.SphereGeometry(1.15, 8, 6)
  const crowdColors = new Float32Array(crowdGeo.attributes.position.count * 3).fill(1)
  crowdGeo.setAttribute('color', new THREE.BufferAttribute(crowdColors, 3))
  const crowdMat = new THREE.MeshBasicMaterial({ color: 0xffffff, vertexColors: true })
  const crowd = new THREE.InstancedMesh(crowdGeo, crowdMat, 420)
  const dummy = new THREE.Object3D()
  const palette = [0xfa4752, 0xffd638, 0x2f6fe0, 0x38c752, 0xffffff, 0xff8a3d]
  for (let i = 0; i < 420; i += 1) {
    const angle = -Math.PI / 2.4 + ((i % 42) / 41) * (Math.PI / 1.2)
    const tier = Math.floor(i / 42)
    const radius = feetToMeters(CF_FENCE_FT) + 10 + tier * 2.8
    dummy.position.set(Math.sin(angle) * radius, 3.15 + tier * 1.45, Math.cos(angle) * radius)
    dummy.updateMatrix()
    crowd.setMatrixAt(i, dummy.matrix)
    crowd.setColorAt(i, new THREE.Color(palette[i % palette.length]))
  }
  crowd.instanceMatrix.needsUpdate = true
  if (crowd.instanceColor) crowd.instanceColor.needsUpdate = true
  scene.add(crowd)

  for (const [x, z] of [
    [-70, 40],
    [70, 40],
    [-78, 110],
    [78, 110],
    [-40, 150],
    [40, 150],
  ] as Array<[number, number]>) {
    scene.add(makeFloodlight(x, z))
  }

  const boardFrame = outlined(new THREE.Mesh(new THREE.BoxGeometry(40, 24, 1.6), toon(0x1a1a22)), 1.03)
  boardFrame.position.set(0, 26, feetToMeters(CF_FENCE_FT) + 8)
  scene.add(boardFrame)
  const scoreboard = new THREE.Mesh(
    new THREE.PlaneGeometry(36.5, 21),
    new THREE.MeshBasicMaterial({ color: 0xfff1a0, side: THREE.DoubleSide }),
  )
  scoreboard.position.set(0, 26, feetToMeters(CF_FENCE_FT) + 7.1)
  scoreboard.rotation.y = Math.PI
  scene.add(scoreboard)
  updateScoreboard(scoreboard, 'HR 0    OUTS 0/10\nEXIT --    DIST --')
  for (const x of [-16, 16]) {
    const pole = outlined(new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 6, 6), toon(0xf4f1e4)), 1.15)
    pole.position.set(x, 40, feetToMeters(CF_FENCE_FT) + 8)
    scene.add(pole)
    const pennant = outlined(new THREE.Mesh(new THREE.PlaneGeometry(3.2, 1.6), toon(x < 0 ? 0xfa4752 : 0xffd638)), 1.06)
    pennant.position.set(x + 1.6, 42, feetToMeters(CF_FENCE_FT) + 8)
    scene.add(pennant)
  }

  const skyline = makeSkyline()
  skyline.position.set(0, 0, feetToMeters(CF_FENCE_FT) + 36)
  scene.add(skyline)

  for (const [x, z, w, h] of [
    [-110, 210, 30, 38],
    [110, 210, 28, 34],
    [0, 230, 36, 42],
  ] as Array<[number, number, number, number]>) {
    const mountain = makeMountain(w, h, 0x4a6f86)
    mountain.position.set(x, 0, z)
    scene.add(mountain)
  }

  const clouds: THREE.Group[] = []
  for (const [x, y, z, s] of [
    [-42, 32, 36, 1.3],
    [40, 36, 70, 1.5],
    [0, 40, 120, 1.2],
    [-20, 34, 20, 1.1],
  ] as Array<[number, number, number, number]>) {
    const cloud = makeCloud()
    cloud.position.set(x, y, z)
    cloud.scale.setScalar(s)
    scene.add(cloud)
    clouds.push(cloud)
  }

  const ball = outlined(new THREE.Mesh(new THREE.SphereGeometry(0.34, 16, 12), toon(0xf7f3e8)), 1.12)
  ball.position.set(0, 0.95, 0.2)
  scene.add(ball)

  const tee = outlined(new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.08, 0.9, 8), toon(0x222222)), 1.15)
  tee.position.set(0, 0.45, 0.2)
  scene.add(tee)

  const tracer = new THREE.Group()
  scene.add(tracer)

  return { scene, ball, tracer, scoreboard, clouds, crowd, celebrating: false }
}

export function animateBaseballWorld(world: BaseballWorld, time: number): void {
  world.clouds.forEach((cloud, i) => {
    cloud.position.x += Math.sin(time * 0.12 + i) * 0.004
  })
  if (!world.celebrating) return
  const dummy = new THREE.Object3D()
  for (let i = 0; i < world.crowd.count; i += 1) {
    world.crowd.getMatrixAt(i, dummy.matrix)
    dummy.matrix.decompose(dummy.position, dummy.quaternion, dummy.scale)
    dummy.position.y += Math.sin(time * 10 + i) * 0.08
    dummy.updateMatrix()
    world.crowd.setMatrixAt(i, dummy.matrix)
  }
  world.crowd.instanceMatrix.needsUpdate = true
}
