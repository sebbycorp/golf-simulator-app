import * as THREE from 'three'
import { PIN_YARDS } from '../physics/golf'
import { yardsToMeters } from '../physics/units'
import {
  addLights,
  gableRoof,
  glow,
  makeBush,
  makeCloud,
  makeFanGeometry,
  makeGrassField,
  makeMountainRange,
  makeOak,
  makePine,
  makeReed,
  makeRock,
  makeSkyDome,
  makeWaterMaterial,
  shadowed,
  solid,
  surface,
  tickGrass,
  yardSign,
  type GrassField,
} from './pbr'

export interface GolfWorld {
  scene: THREE.Scene
  ball: THREE.Mesh
  tracer: THREE.Group
  flag: THREE.Group
  clouds: THREE.Group[]
  water: THREE.Mesh
  ripples: THREE.Mesh[]
  rings: THREE.Mesh[]
  grass: GrassField
}

export function golfHeight(x: number, z: number): number {
  const bank = Math.max(0, Math.abs(x) - 18) * 0.085
  const roll =
    Math.sin(z * 0.026) * 0.72 +
    Math.cos(x * 0.032) * 0.38 +
    Math.sin((x * 0.7 + z) * 0.018) * 0.28
  return bank + roll
}

export function fairwayCenter(z: number): number {
  return Math.sin(z * 0.011) * 7.2
}

function makeBunker(x: number, z: number, scale = 1): THREE.Group {
  const group = new THREE.Group()
  const lip = shadowed(new THREE.Mesh(
    new THREE.TorusGeometry(5.4 * scale, 0.42, 16, 48),
    surface('rough', 2, { color: 0x3d8f45 }),
  ))
  lip.rotation.x = Math.PI / 2
  lip.position.y = 0.16
  group.add(lip)
  const sand = shadowed(new THREE.Mesh(
    new THREE.SphereGeometry(4.9 * scale, 36, 22),
    surface('sand', 2.2),
  ), false, true)
  sand.scale.set(1.28, 0.14, 0.92)
  sand.position.y = -0.04
  group.add(sand)
  group.position.set(x, golfHeight(x, z), z)
  return group
}

function clubSign(): THREE.Mesh {
  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = 128
  const ctx = canvas.getContext('2d')
  if (ctx) {
    ctx.fillStyle = '#1a5c34'
    ctx.fillRect(0, 0, 512, 128)
    ctx.fillStyle = '#ffe7a8'
    ctx.font = 'italic 800 52px "Barlow Condensed", Nunito, sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText('RANGE SHOT CLUB', 256, 68)
  }
  const map = new THREE.CanvasTexture(canvas)
  map.colorSpace = THREE.SRGBColorSpace
  return new THREE.Mesh(
    new THREE.PlaneGeometry(7.4, 1.7),
    new THREE.MeshStandardMaterial({ map, emissive: 0xffe7a8, emissiveIntensity: 0.25, roughness: 0.45 }),
  )
}

function makeClubhouse(): THREE.Group {
  const group = new THREE.Group()
  const foundation = shadowed(new THREE.Mesh(new THREE.BoxGeometry(20, 1.2, 12), surface('stone', 2.4)))
  foundation.position.y = 0.6
  group.add(foundation)
  const body = shadowed(new THREE.Mesh(
    new THREE.BoxGeometry(18.4, 6.6, 10.4),
    surface('wood', 2.2, { color: 0xe7d2a8 }),
  ))
  body.position.y = 4.4
  group.add(body)
  const timber = shadowed(new THREE.Mesh(new THREE.BoxGeometry(18.6, 0.28, 10.6), surface('wood', 1.4)))
  timber.position.y = 7.6
  group.add(timber)
  const roof = gableRoof(21.2, 13.2, 6.2)
  roof.position.y = 7.7
  group.add(roof)
  const chimney = shadowed(new THREE.Mesh(new THREE.BoxGeometry(1.3, 3.4, 1.3), surface('stone', 1.2)))
  chimney.position.set(6.4, 11.2, -1.4)
  group.add(chimney)
  for (const x of [-4.4, 4.4]) {
    const dormer = shadowed(new THREE.Mesh(
      new THREE.BoxGeometry(2.4, 1.8, 2.2),
      surface('wood', 1, { color: 0xe7d2a8 }),
    ))
    dormer.position.set(x, 9.3, 3.4)
    group.add(dormer)
    const dormerRoof = gableRoof(2.8, 2.6, 1.1)
    dormerRoof.position.set(x, 10.2, 3.4)
    group.add(dormerRoof)
  }
  const porch = shadowed(new THREE.Mesh(new THREE.BoxGeometry(16.4, 0.28, 3.6), surface('wood', 2, { color: 0xd7bc8c })))
  porch.position.set(0, 1.15, 6.8)
  group.add(porch)
  const porchRoof = shadowed(new THREE.Mesh(new THREE.BoxGeometry(16.8, 0.18, 3.8), surface('shingle', 2)))
  porchRoof.position.set(0, 4.15, 6.8)
  group.add(porchRoof)
  for (const x of [-6.4, -3.2, 0, 3.2, 6.4]) {
    const column = shadowed(new THREE.Mesh(
      new THREE.CylinderGeometry(0.16, 0.18, 2.9, 16),
      surface('wood', 1, { color: 0xf0e2c4 }),
    ))
    column.position.set(x, 2.6, 8.2)
    group.add(column)
  }
  for (let i = 0; i < 8; i += 1) {
    const stripe = shadowed(new THREE.Mesh(
      new THREE.BoxGeometry(1.9, 0.08, 3.4),
      solid(i % 2 === 0 ? 0xc4452d : 0xf4efe4, { roughness: 0.7 }),
    ))
    stripe.position.set(-6.65 + i * 1.9, 3.95, 6.85)
    group.add(stripe)
  }
  for (const x of [-5.4, 5.4]) {
    const frame = shadowed(new THREE.Mesh(new THREE.BoxGeometry(2.6, 2.8, 0.16), surface('wood', 1)))
    frame.position.set(x, 4.5, 5.28)
    group.add(frame)
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 2.4), glow(0xffc978, 1.8))
    glass.position.set(x, 4.5, 5.38)
    group.add(glass)
    const mullionV = shadowed(new THREE.Mesh(new THREE.BoxGeometry(0.08, 2.4, 0.08), surface('wood', 1)))
    mullionV.position.set(x, 4.5, 5.4)
    group.add(mullionV)
    const mullionH = shadowed(new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.08, 0.08), surface('wood', 1)))
    mullionH.position.set(x, 4.5, 5.4)
    group.add(mullionH)
  }
  const door = shadowed(new THREE.Mesh(new THREE.BoxGeometry(2.2, 3.2, 0.18), surface('wood', 1, { color: 0x8a542c })))
  door.position.set(0, 2.7, 5.28)
  group.add(door)
  for (let i = 0; i < 3; i += 1) {
    const step = shadowed(new THREE.Mesh(
      new THREE.BoxGeometry(3.4 - i * 0.2, 0.22, 0.7),
      surface('stone', 1),
    ))
    step.position.set(0, 0.2 + i * 0.22, 8.9 - i * 0.35)
    group.add(step)
  }
  for (const x of [-7.2, 7.2]) {
    const lantern = new THREE.Mesh(new THREE.SphereGeometry(0.22, 16, 12), glow(0xffd27a, 2.4))
    lantern.position.set(x, 3.5, 8.3)
    group.add(lantern)
    const light = new THREE.PointLight(0xffc978, 8, 14, 2)
    light.position.copy(lantern.position)
    group.add(light)
  }
  const signBoard = shadowed(new THREE.Mesh(new THREE.BoxGeometry(8.0, 1.9, 0.18), surface('wood', 1, { color: 0x2f7a45 })))
  signBoard.position.set(0, 6.7, 5.35)
  group.add(signBoard)
  const sign = clubSign()
  sign.position.set(0, 6.7, 5.46)
  group.add(sign)
  return group
}

function makeGrandstand(): THREE.Group {
  const group = new THREE.Group()
  const fanGeo = makeFanGeometry()
  for (let tier = 0; tier < 5; tier += 1) {
    const row = shadowed(new THREE.Mesh(
      new THREE.BoxGeometry(16.4, 0.55, 2.0),
      surface('steel', 1.5, { color: 0x3d6ea8 }),
    ))
    row.position.set(0, 0.45 + tier * 0.78, tier * 1.45)
    group.add(row)
    for (let i = 0; i < 9; i += 1) {
      const fan = new THREE.Mesh(fanGeo, solid([0xe24b4b, 0xf0c14a, 0x3d78d8, 0xf4f1ea, 0x3cbf62][i % 5]))
      fan.position.set(-6.4 + i * 1.6, 0.62 + tier * 0.78, tier * 1.45)
      fan.castShadow = true
      group.add(fan)
    }
  }
  const roof = shadowed(new THREE.Mesh(new THREE.BoxGeometry(17.6, 0.22, 8.2), surface('shingle', 2)))
  roof.position.set(0, 5.1, 2.8)
  group.add(roof)
  for (const x of [-8.2, 8.2]) {
    const post = shadowed(new THREE.Mesh(
      new THREE.CylinderGeometry(0.12, 0.14, 5.0, 12),
      surface('wood', 1, { color: 0xf0e6d2 }),
    ))
    post.position.set(x, 2.5, 6.4)
    group.add(post)
  }
  return group
}

function makeGolfBag(): THREE.Group {
  const group = new THREE.Group()
  const bag = shadowed(new THREE.Mesh(
    new THREE.CylinderGeometry(0.42, 0.52, 2.15, 20),
    solid(0xc4452d, { roughness: 0.55 }),
  ))
  bag.position.y = 1.08
  bag.rotation.z = 0.16
  group.add(bag)
  for (let i = 0; i < 5; i += 1) {
    const club = shadowed(new THREE.Mesh(
      new THREE.CylinderGeometry(0.03, 0.03, 2.35, 10),
      surface('steel', 1, { color: 0xd9dde3 }),
    ))
    club.position.set(-0.16 + i * 0.1, 2.15, 0)
    club.rotation.z = 0.16
    group.add(club)
  }
  const bench = shadowed(new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.16, 0.72), surface('wood', 1.2)))
  bench.position.set(1.9, 0.52, 0.15)
  group.add(bench)
  return group
}

function makeFairwayStrip(): THREE.Mesh {
  const length = 320
  const segments = 128
  const positions: number[] = []
  const uvs: number[] = []
  const indices: number[] = []
  for (let i = 0; i <= segments; i += 1) {
    const z = 4 + (i / segments) * length
    const cx = fairwayCenter(z)
    const width = 17.5 + Math.sin(z * 0.02) * 1.6
    const y = golfHeight(cx, z) + 0.18
    positions.push(cx - width, y, z, cx + width, y, z)
    uvs.push(0, i / segments * 18, 2.4, i / segments * 18)
    if (i < segments) {
      const a = i * 2
      indices.push(a, a + 2, a + 1, a + 1, a + 2, a + 3)
    }
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  return shadowed(new THREE.Mesh(geometry, surface('grass', 1)), false, true)
}

function makeCartPath(): THREE.Mesh {
  const segments = 96
  const positions: number[] = []
  const uvs: number[] = []
  const indices: number[] = []
  for (let i = 0; i <= segments; i += 1) {
    const z = 6 + (i / segments) * 300
    const x = fairwayCenter(z) + 22.5 + Math.sin(z * 0.02) * 1.4
    const y = golfHeight(x, z) + 0.08
    positions.push(x - 1.5, y, z, x + 1.5, y, z)
    uvs.push(0, i / segments * 24, 1, i / segments * 24)
    if (i < segments) {
      const a = i * 2
      indices.push(a, a + 2, a + 1, a + 1, a + 2, a + 3)
    }
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  return shadowed(new THREE.Mesh(geometry, surface('stone', 1, { color: 0xd8c4a4 })), false, true)
}

function pondShape(): THREE.Shape {
  const shape = new THREE.Shape()
  shape.moveTo(0, -11)
  shape.bezierCurveTo(8, -12, 13, -6, 12, 0)
  shape.bezierCurveTo(13, 7, 6, 12, 0, 11)
  shape.bezierCurveTo(-8, 12, -13, 5, -11, -1)
  shape.bezierCurveTo(-12, -7, -6, -12, 0, -11)
  return shape
}

function hash(i: number): number {
  const n = Math.sin(i * 127.1) * 43758.5453
  return n - Math.floor(n)
}

export function buildGolfWorld(): GolfWorld {
  const scene = new THREE.Scene()
  scene.fog = new THREE.Fog(0xf3d2ae, 320, 820)
  addLights(scene)
  scene.add(makeSkyDome(false))

  const terrainGeo = new THREE.PlaneGeometry(260, 360, 128, 160)
  const pos = terrainGeo.attributes.position
  const uv = terrainGeo.attributes.uv
  for (let i = 0; i < pos.count; i += 1) {
    const x = pos.getX(i)
    const y = pos.getY(i)
    pos.setZ(i, golfHeight(x, y + 140))
    uv.setXY(i, x / 18, (y + 140) / 18)
  }
  terrainGeo.computeVertexNormals()
  const rough = shadowed(new THREE.Mesh(terrainGeo, surface('rough', 1, { color: 0x8fbf78 })), false, true)
  rough.rotation.x = -Math.PI / 2
  rough.position.set(0, 0, 140)
  scene.add(rough)

  scene.add(makeFairwayStrip())
  scene.add(makeCartPath())

  scene.add(makeMountainRange(268, 0x8aa0b4, 360, 28, 42, false, 1.2))
  scene.add(makeMountainRange(292, 0x7d93ad, 390, 52, 48, true, 2.4))
  scene.add(makeMountainRange(318, 0x93a8c0, 420, 78, 54, true, 3.6))

  const teeY = golfHeight(0, 0)
  const tee = shadowed(new THREE.Mesh(new THREE.BoxGeometry(10.2, 0.42, 7.2), surface('grass', 2, { color: 0xb7e08a })))
  tee.position.set(0, teeY + 0.22, 0)
  scene.add(tee)
  const teeDeck = shadowed(new THREE.Mesh(new THREE.BoxGeometry(8.4, 0.12, 5.4), surface('grass', 1.6, { color: 0xc8ee96 })))
  teeDeck.position.set(0, teeY + 0.46, 0.1)
  scene.add(teeDeck)
  const markers: Array<[number, number]> = [
    [0xc4452d, -2.4],
    [0xf4f1e4, 0],
    [0x2f6fe0, 2.4],
  ]
  for (const [color, x] of markers) {
    const marker = shadowed(new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 0.22, 16), solid(color)))
    marker.position.set(x, teeY + 0.62, -2.1)
    scene.add(marker)
  }
  const plaque = yardSign('165')
  plaque.scale.setScalar(0.55)
  plaque.position.set(-4.4, teeY, -1.4)
  scene.add(plaque)
  const bag = makeGolfBag()
  bag.position.set(7.8, teeY, -3.6)
  bag.rotation.y = -0.4
  scene.add(bag)

  const pinZ = yardsToMeters(PIN_YARDS)
  const green = shadowed(new THREE.Mesh(
    new THREE.CylinderGeometry(14.2, 15.2, 0.5, 64),
    surface('grass', 3, { color: 0xc4f08a }),
  ))
  green.position.set(fairwayCenter(pinZ), golfHeight(0, pinZ) + 0.22, pinZ)
  scene.add(green)

  const rings: THREE.Mesh[] = []
  for (const radius of [3.2, 5.4, 7.6]) {
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(radius, 0.08, 12, 48),
      glow(0xfff1a0, 0.8),
    )
    ring.rotation.x = Math.PI / 2
    ring.position.set(fairwayCenter(pinZ), golfHeight(0, pinZ) + 0.5, pinZ)
    scene.add(ring)
    rings.push(ring)
  }

  const bunkers: Array<[number, number, number]> = [
    [fairwayCenter(yardsToMeters(152)) + 16.4, yardsToMeters(152), 1.05],
    [fairwayCenter(yardsToMeters(208)) - 17.2, yardsToMeters(208), 0.92],
    [fairwayCenter(yardsToMeters(118)) + 14.0, yardsToMeters(118), 0.78],
  ]
  for (const [x, z, s] of bunkers) scene.add(makeBunker(x, z, s))

  const pondZ = yardsToMeters(62)
  const pondX = fairwayCenter(pondZ) - 12.4
  const water = new THREE.Mesh(new THREE.ShapeGeometry(pondShape(), 64), makeWaterMaterial())
  water.rotation.x = -Math.PI / 2
  water.scale.set(1.7, -1.7, 1)
  water.position.set(pondX - 6, golfHeight(pondX, pondZ) + 0.08, 28)
  water.receiveShadow = true
  scene.add(water)
  const ripples: THREE.Mesh[] = []
  for (const radius of [3.0, 5.4, 7.8]) {
    const ripple = new THREE.Mesh(
      new THREE.TorusGeometry(radius, 0.05, 8, 48),
      new THREE.MeshBasicMaterial({ color: 0xd7f3ff, transparent: true, opacity: 0.35 }),
    )
    ripple.rotation.x = Math.PI / 2
    ripple.position.copy(water.position)
    ripple.position.y += 0.06
    scene.add(ripple)
    ripples.push(ripple)
  }
  for (const [x, z, s] of [
    [pondX - 9, pondZ - 4, 1.15],
    [pondX + 8, pondZ + 3, 0.85],
    [pondX - 4, pondZ + 8, 0.72],
    [pondX + 6, pondZ - 7, 0.64],
  ] as Array<[number, number, number]>) {
    const rock = makeRock(s)
    rock.position.set(x, golfHeight(x, z), z)
    scene.add(rock)
  }
  for (let i = 0; i < 9; i += 1) {
    const reed = makeReed()
    const x = pondX - 10 + i * 1.15
    const z = pondZ - 8 + (i % 2) * 1.3
    reed.position.set(x, golfHeight(x, z), z)
    scene.add(reed)
  }
  const bridge = new THREE.Group()
  const deck = shadowed(new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.16, 8.4), surface('wood', 1.5)))
  deck.position.y = 0.7
  bridge.add(deck)
  for (const z of [-3.6, 3.6]) {
    const rail = shadowed(new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.1, 0.1), surface('wood', 1, { color: 0xf0e6d2 })))
    rail.position.set(0, 1.35, z)
    bridge.add(rail)
  }
  bridge.position.set(pondX + 11.5, golfHeight(pondX + 11.5, pondZ), pondZ)
  scene.add(bridge)

  for (const yards of [100, 150, 200, 250, 300]) {
    const z = yardsToMeters(yards)
    const left = yardSign(String(yards))
    left.position.set(fairwayCenter(z) - 23, golfHeight(fairwayCenter(z) - 23, z), z)
    scene.add(left)
    const right = yardSign(String(yards))
    right.position.set(fairwayCenter(z) + 23, golfHeight(fairwayCenter(z) + 23, z), z)
    scene.add(right)
  }

  const frameL = makeOak(1.45, 2)
  frameL.position.set(-16.5, golfHeight(-16.5, 6), 6)
  scene.add(frameL)
  const frameR = makePine(1.5, 4)
  frameR.position.set(17.2, golfHeight(17.2, 8), 8)
  scene.add(frameR)

  for (let i = 0; i < 24; i += 1) {
    const z = 10 + i * 14
    const leftX = fairwayCenter(z) - 33 - (i % 5) * 1.3
    const rightX = fairwayCenter(z) + 34 + (i % 4) * 1.4
    const left = i % 2 === 0 ? makePine(1.2 + (i % 3) * 0.16, i) : makeOak(1.1 + (i % 4) * 0.1, i + 2)
    left.position.set(leftX, golfHeight(leftX, z), z)
    scene.add(left)
    const right = i % 2 === 1 ? makePine(1.15 + ((i + 1) % 3) * 0.14, i + 3) : makeOak(1.22 + (i % 3) * 0.08, i)
    right.position.set(rightX, golfHeight(rightX, z + 4), z + 4)
    scene.add(right)
    if (i % 3 === 0) {
      const bush = makeBush(1.1 + (i % 2) * 0.2, i % 2 === 0 ? 0x1c8a34 : 0x146b2c)
      bush.position.set(leftX + 3, golfHeight(leftX + 3, z + 2), z + 2)
      scene.add(bush)
    }
  }

  const clubhouse = makeClubhouse()
  clubhouse.scale.setScalar(1.55)
  clubhouse.rotation.y = Math.PI + 0.35
  const clubZ = 58
  const clubX = fairwayCenter(clubZ) + 28
  clubhouse.position.set(clubX, golfHeight(clubX, clubZ), clubZ)
  scene.add(clubhouse)

  const stands = makeGrandstand()
  stands.position.set(fairwayCenter(pinZ) + 22, golfHeight(22, pinZ + 16), pinZ + 16)
  scene.add(stands)

  const grass = makeGrassField(5200, (i) => {
    const lane = i % 8
    const z = 2 + hash(i * 3.1) * 280
    let x = fairwayCenter(z)
    if (lane < 2) x += (lane === 0 ? -1 : 1) * (5.4 + hash(i) * 1.4)
    else if (lane < 4) x += (lane === 2 ? -1 : 1) * (18.5 + hash(i + 2) * 3.2)
    else if (lane < 6) {
      const bunker = bunkers[i % bunkers.length]
      const a = hash(i + 4) * Math.PI * 2
      x = bunker[0] + Math.cos(a) * (5.6 * bunker[2])
      return {
        x,
        y: golfHeight(x, bunker[1] + Math.sin(a) * 4.2 * bunker[2]),
        z: bunker[1] + Math.sin(a) * 4.2 * bunker[2],
        scale: 0.7 + hash(i + 8) * 0.55,
        yaw: hash(i + 9) * Math.PI,
      }
    } else {
      const a = hash(i + 5) * Math.PI * 2
      x = pondX + Math.cos(a) * (13.5 + hash(i) * 2)
      const pz = pondZ + Math.sin(a) * (12 + hash(i + 1) * 2)
      return { x, y: golfHeight(x, pz), z: pz, scale: 0.75 + hash(i + 6) * 0.5, yaw: a }
    }
    return { x, y: golfHeight(x, z) + 0.05, z, scale: 0.72 + hash(i + 7) * 0.6, yaw: hash(i) * Math.PI }
  })
  scene.add(grass.mesh)

  for (let i = 0; i < 36; i += 1) {
    const z = 8 + i * 7.4
    const side = i % 2 === 0 ? -1 : 1
    const x = fairwayCenter(z) + side * (20.2 + (i % 4))
    const flower = shadowed(new THREE.Mesh(
      new THREE.SphereGeometry(0.12, 12, 10),
      solid(i % 3 === 0 ? 0xffd15a : i % 3 === 1 ? 0xf06a7a : 0xf4f0ff, { roughness: 0.45 }),
    ), false, false)
    flower.position.set(x, golfHeight(x, z) + 0.28, z)
    scene.add(flower)
  }

  const clouds: THREE.Group[] = []
  const cloudData: Array<[number, number, number, number]> = [
    [-52, 46, 70, 1.7],
    [48, 50, 110, 1.9],
    [-16, 54, 180, 1.5],
    [62, 48, 240, 1.7],
    [-68, 52, 300, 1.9],
    [18, 56, 78, 1.35],
  ]
  cloudData.forEach(([x, y, z, s], i) => {
    const cloud = makeCloud(i + 1)
    cloud.position.set(x, y, z)
    cloud.scale.setScalar(s)
    scene.add(cloud)
    clouds.push(cloud)
  })

  const flag = new THREE.Group()
  const pole = shadowed(new THREE.Mesh(
    new THREE.CylinderGeometry(0.06, 0.06, 5.2, 14),
    surface('steel', 1, { color: 0xf4f1e4 }),
  ))
  pole.position.y = 2.6
  flag.add(pole)
  const cloth = shadowed(new THREE.Mesh(
    new THREE.PlaneGeometry(2.1, 1.2, 12, 6),
    solid(0xe24b45, { roughness: 0.7, side: THREE.DoubleSide }),
  ))
  cloth.position.set(1.1, 4.4, 0)
  flag.add(cloth)
  flag.position.set(fairwayCenter(pinZ), golfHeight(0, pinZ) + 0.4, pinZ)
  scene.add(flag)

  const ball = shadowed(new THREE.Mesh(
    new THREE.SphereGeometry(0.36, 32, 24),
    new THREE.MeshPhysicalMaterial({
      color: 0xfff8ee,
      roughness: 0.32,
      metalness: 0.02,
      clearcoat: 0.55,
      clearcoatRoughness: 0.25,
    }),
  ))
  ball.position.set(0, teeY + 0.72, 0.4)
  scene.add(ball)

  const teePeg = shadowed(new THREE.Mesh(
    new THREE.CylinderGeometry(0.035, 0.055, 0.28, 12),
    solid(0xf2d36b, { roughness: 0.5 }),
  ))
  teePeg.position.set(0, teeY + 0.56, 0.4)
  scene.add(teePeg)

  const tracer = new THREE.Group()
  scene.add(tracer)

  return { scene, ball, tracer, flag, clouds, water, ripples, rings, grass }
}

export function animateGolfWorld(world: GolfWorld, time: number): void {
  world.flag.children[1].rotation.y = Math.sin(time * 2.2) * 0.38
  world.clouds.forEach((cloud, i) => {
    cloud.position.x += Math.sin(time * 0.12 + i) * 0.006
  })
  const waterMat = world.water.material as THREE.ShaderMaterial
  if (waterMat.uniforms?.uTime) waterMat.uniforms.uTime.value = time
  world.ripples.forEach((ripple, i) => {
    const pulse = 1 + Math.sin(time * 2.1 + i) * 0.07
    ripple.scale.set(pulse, pulse, 1)
  })
  world.rings.forEach((ring, i) => {
    const pulse = 1 + Math.sin(time * 2.6 + i) * 0.05
    ring.scale.setScalar(pulse)
  })
  tickGrass(world.grass.material, time)
}
