import * as THREE from 'three'
import { PIN_YARDS } from '../physics/golf'
import { yardsToMeters } from '../physics/units'
import {
  ROUGH,
  SAND,
  addLights,
  gableRoof,
  makeBush,
  makeCloud,
  makeFanGeometry,
  makeMountainRange,
  makeOak,
  makePine,
  makeReed,
  makeRock,
  makeSkyDome,
  makeSun,
  makeTuft,
  makeWaterMaterial,
  mowedTexture,
  outlined,
  shadowed,
  toon,
  toonMap,
  yardSign,
} from './comic'

export interface GolfWorld {
  scene: THREE.Scene
  ball: THREE.Mesh
  tracer: THREE.Group
  flag: THREE.Group
  clouds: THREE.Group[]
  water: THREE.Mesh
  ripples: THREE.Mesh[]
  rings: THREE.Mesh[]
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
  const lip = outlined(new THREE.Mesh(new THREE.TorusGeometry(5.4 * scale, 0.48, 14, 36), toon(0x2f9a3c)), 1.02)
  lip.rotation.x = Math.PI / 2
  lip.position.y = 0.16
  group.add(lip)
  const sand = outlined(new THREE.Mesh(new THREE.SphereGeometry(4.9 * scale, 28, 18), toon(SAND)), 1.018)
  sand.scale.set(1.28, 0.14, 0.92)
  sand.position.y = -0.04
  group.add(sand)
  const rake = new THREE.Mesh(
    new THREE.RingGeometry(1.4 * scale, 4.4 * scale, 36),
    new THREE.MeshBasicMaterial({ color: 0xe8b84a, transparent: true, opacity: 0.28, side: THREE.DoubleSide }),
  )
  rake.rotation.x = -Math.PI / 2
  rake.position.y = 0.08
  group.add(rake)
  group.position.set(x, golfHeight(x, z), z)
  return group
}

function clubSign(): THREE.Mesh {
  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = 128
  const ctx = canvas.getContext('2d')
  if (ctx) {
    ctx.fillStyle = '#145c28'
    ctx.fillRect(0, 0, 512, 128)
    ctx.strokeStyle = '#141218'
    ctx.lineWidth = 12
    ctx.strokeRect(8, 8, 496, 112)
    ctx.fillStyle = '#ffe27a'
    ctx.font = 'bold 52px Bangers, Nunito, sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText('RANGE SHOT CLUB', 256, 68)
  }
  return new THREE.Mesh(
    new THREE.PlaneGeometry(7.4, 1.7),
    new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(canvas) }),
  )
}

function makeClubhouse(): THREE.Group {
  const group = new THREE.Group()
  const foundation = outlined(new THREE.Mesh(new THREE.BoxGeometry(20, 1.2, 12), toon(0x8d8a84)), 1.016)
  foundation.position.y = 0.6
  group.add(foundation)
  const body = outlined(new THREE.Mesh(new THREE.BoxGeometry(18.4, 6.6, 10.4), toon(0xf4e6c0)), 1.014)
  body.position.y = 4.4
  group.add(body)
  const timber = outlined(new THREE.Mesh(new THREE.BoxGeometry(18.6, 0.28, 10.6), toon(0x6d3b1c)), 1.02)
  timber.position.y = 7.6
  group.add(timber)
  const roof = gableRoof(21.2, 13.2, 6.2, 0xc4452d)
  roof.position.y = 7.7
  group.add(roof)
  const chimney = outlined(new THREE.Mesh(new THREE.BoxGeometry(1.3, 3.4, 1.3), toon(0x8a4b22)), 1.03)
  chimney.position.set(6.4, 11.2, -1.4)
  group.add(chimney)
  for (const x of [-4.4, 4.4]) {
    const dormer = outlined(new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.8, 2.2), toon(0xf4e6c0)), 1.02)
    dormer.position.set(x, 9.3, 3.4)
    group.add(dormer)
    const dormerRoof = gableRoof(2.8, 2.6, 1.1, 0xa33824)
    dormerRoof.position.set(x, 10.2, 3.4)
    group.add(dormerRoof)
  }
  const porch = outlined(new THREE.Mesh(new THREE.BoxGeometry(16.4, 0.28, 3.6), toon(0xd9c49a)), 1.02)
  porch.position.set(0, 1.15, 6.8)
  group.add(porch)
  const porchRoof = outlined(new THREE.Mesh(new THREE.BoxGeometry(16.8, 0.22, 3.8), toon(0xc4452d)), 1.02)
  porchRoof.position.set(0, 4.15, 6.8)
  group.add(porchRoof)
  for (const x of [-6.4, -3.2, 0, 3.2, 6.4]) {
    const column = outlined(new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 2.9, 12), toon(0xf4f1e4)), 1.04)
    column.position.set(x, 2.6, 8.2)
    group.add(column)
  }
  for (let i = 0; i < 8; i += 1) {
    const stripe = outlined(
      new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.1, 3.4), toon(i % 2 === 0 ? 0xc4452d : 0xf4f1e4)),
      1.02,
    )
    stripe.position.set(-6.65 + i * 1.9, 3.95, 6.85)
    group.add(stripe)
  }
  for (const x of [-5.4, 5.4]) {
    const frame = outlined(new THREE.Mesh(new THREE.BoxGeometry(2.6, 2.8, 0.16), toon(0x6d3b1c)), 1.03)
    frame.position.set(x, 4.5, 5.28)
    group.add(frame)
    const glass = new THREE.Mesh(
      new THREE.PlaneGeometry(2.2, 2.4),
      new THREE.MeshBasicMaterial({ color: 0xffd27a }),
    )
    glass.position.set(x, 4.5, 5.38)
    group.add(glass)
    const mullionV = outlined(new THREE.Mesh(new THREE.BoxGeometry(0.08, 2.4, 0.08), toon(0x6d3b1c)), 1.04)
    mullionV.position.set(x, 4.5, 5.4)
    group.add(mullionV)
    const mullionH = outlined(new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.08, 0.08), toon(0x6d3b1c)), 1.04)
    mullionH.position.set(x, 4.5, 5.4)
    group.add(mullionH)
  }
  const door = outlined(new THREE.Mesh(new THREE.BoxGeometry(2.2, 3.2, 0.18), toon(0x6d3b1c)), 1.03)
  door.position.set(0, 2.7, 5.28)
  group.add(door)
  for (let i = 0; i < 3; i += 1) {
    const step = outlined(new THREE.Mesh(new THREE.BoxGeometry(3.4 - i * 0.2, 0.22, 0.7), toon(0x8d8a84)), 1.03)
    step.position.set(0, 0.2 + i * 0.22, 8.9 - i * 0.35)
    group.add(step)
  }
  const signBoard = outlined(new THREE.Mesh(new THREE.BoxGeometry(8.0, 1.9, 0.18), toon(0x145c28)), 1.025)
  signBoard.position.set(0, 6.7, 5.35)
  group.add(signBoard)
  const sign = clubSign()
  sign.position.set(0, 6.7, 5.46)
  group.add(sign)
  return group
}

function makeGrandstand(): THREE.Group {
  const group = new THREE.Group()
  for (let tier = 0; tier < 5; tier += 1) {
    const row = outlined(new THREE.Mesh(new THREE.BoxGeometry(16.4, 0.55, 2.0), toon(0x2f5f96)), 1.016)
    row.position.set(0, 0.45 + tier * 0.78, tier * 1.45)
    group.add(row)
    for (let i = 0; i < 9; i += 1) {
      const fan = new THREE.Mesh(makeFanGeometry(), toon([0xfa4752, 0xffd638, 0x2f6fe0, 0xffffff, 0x38c752][i % 5]))
      fan.position.set(-6.4 + i * 1.6, 0.62 + tier * 0.78, tier * 1.45)
      fan.castShadow = true
      group.add(fan)
    }
  }
  const roof = outlined(new THREE.Mesh(new THREE.BoxGeometry(17.6, 0.28, 8.2), toon(0xc4452d)), 1.016)
  roof.position.set(0, 5.1, 2.8)
  group.add(roof)
  for (const x of [-8.2, 8.2]) {
    const post = outlined(new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 5.0, 10), toon(0xf4f1e4)), 1.04)
    post.position.set(x, 2.5, 6.4)
    group.add(post)
  }
  const rail = outlined(new THREE.Mesh(new THREE.BoxGeometry(16.6, 0.1, 0.1), toon(0xf4f1e4)), 1.04)
  rail.position.set(0, 1.35, -1.05)
  group.add(rail)
  return group
}

function makeGolfBag(): THREE.Group {
  const group = new THREE.Group()
  const bag = outlined(new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.52, 2.15, 16), toon(0xc4452d)), 1.03)
  bag.position.y = 1.08
  bag.rotation.z = 0.16
  group.add(bag)
  for (let i = 0; i < 5; i += 1) {
    const club = outlined(new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 2.35, 8), toon(0xd9dde3)), 1.08)
    club.position.set(-0.16 + i * 0.1, 2.15, 0)
    club.rotation.z = 0.16
    group.add(club)
  }
  const bench = outlined(new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.16, 0.72), toon(0x8a4b22)), 1.03)
  bench.position.set(1.9, 0.52, 0.15)
  group.add(bench)
  const legL = outlined(new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.5, 0.12), toon(0x6d3b1c)), 1.05)
  legL.position.set(0.9, 0.25, 0.15)
  group.add(legL)
  const legR = outlined(new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.5, 0.12), toon(0x6d3b1c)), 1.05)
  legR.position.set(2.9, 0.25, 0.15)
  group.add(legR)
  return group
}

function makeFairwayStrip(): THREE.Mesh {
  const length = 320
  const segments = 96
  const positions: number[] = []
  const uvs: number[] = []
  const indices: number[] = []
  for (let i = 0; i <= segments; i += 1) {
    const z = 4 + (i / segments) * length
    const cx = fairwayCenter(z)
    const width = 17.5 + Math.sin(z * 0.02) * 1.6
    const y = golfHeight(cx, z) + 0.18
    positions.push(cx - width, y, z, cx + width, y, z)
    uvs.push(0, i / segments, 1, i / segments)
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
  const tex = mowedTexture('#3dcc58', '#2eae46')
  tex.repeat.set(2.4, 18)
  return shadowed(new THREE.Mesh(geometry, toonMap(tex)), false, true)
}

function makeCartPath(): THREE.Mesh {
  const segments = 80
  const positions: number[] = []
  const indices: number[] = []
  for (let i = 0; i <= segments; i += 1) {
    const z = 6 + (i / segments) * 300
    const x = fairwayCenter(z) + 22.5 + Math.sin(z * 0.02) * 1.4
    const y = golfHeight(x, z) + 0.08
    positions.push(x - 1.5, y, z, x + 1.5, y, z)
    if (i < segments) {
      const a = i * 2
      indices.push(a, a + 2, a + 1, a + 1, a + 2, a + 3)
    }
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  return shadowed(new THREE.Mesh(geometry, toon(0xd2b48c)), false, true)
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

export function buildGolfWorld(): GolfWorld {
  const scene = new THREE.Scene()
  scene.fog = new THREE.Fog(0xcfe6ff, 280, 700)
  addLights(scene)
  scene.add(makeSkyDome(false))
  scene.add(makeSun())

  const terrainGeo = new THREE.PlaneGeometry(260, 360, 96, 120)
  const pos = terrainGeo.attributes.position
  for (let i = 0; i < pos.count; i += 1) {
    const x = pos.getX(i)
    const y = pos.getY(i)
    pos.setZ(i, golfHeight(x, y + 140))
  }
  terrainGeo.computeVertexNormals()
  const rough = shadowed(new THREE.Mesh(terrainGeo, toon(ROUGH)), false, true)
  rough.rotation.x = -Math.PI / 2
  rough.position.set(0, 0, 140)
  scene.add(rough)

  scene.add(makeFairwayStrip())
  scene.add(makeCartPath())

  const foothills = makeMountainRange(255, 0x1f5a38, 340, 36, 40, false, 1.2)
  scene.add(foothills)
  const ridges = makeMountainRange(278, 0x2c4a68, 370, 58, 46, false, 2.4)
  scene.add(ridges)
  const alps = makeMountainRange(304, 0x3d5674, 400, 84, 52, true, 3.6)
  scene.add(alps)

  const teeY = golfHeight(0, 0)
  const tee = outlined(new THREE.Mesh(new THREE.BoxGeometry(10.2, 0.42, 7.2), toon(0x34c24e)), 1.016)
  tee.position.set(0, teeY + 0.22, 0)
  scene.add(tee)
  const teeDeck = outlined(new THREE.Mesh(new THREE.BoxGeometry(8.4, 0.12, 5.4), toon(0x3dcc58)), 1.02)
  teeDeck.position.set(0, teeY + 0.46, 0.1)
  scene.add(teeDeck)
  const markers: Array<[number, number]> = [
    [0xc4452d, -2.4],
    [0xf4f1e4, 0],
    [0x2f6fe0, 2.4],
  ]
  for (const [color, x] of markers) {
    const marker = outlined(new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 0.22, 12), toon(color)), 1.05)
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
  const greenTex = mowedTexture('#7aef68', '#5edc52', false)
  greenTex.repeat.set(2, 2)
  const green = outlined(
    new THREE.Mesh(new THREE.CylinderGeometry(14.2, 15.2, 0.5, 48), toonMap(greenTex)),
    1.014,
  )
  green.position.set(fairwayCenter(pinZ), golfHeight(0, pinZ) + 0.22, pinZ)
  scene.add(green)

  const rings: THREE.Mesh[] = []
  for (const radius of [3.2, 5.4, 7.6]) {
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(radius, 0.1, 10, 40),
      new THREE.MeshBasicMaterial({ color: 0xfff1a0 }),
    )
    ring.rotation.x = Math.PI / 2
    ring.position.set(fairwayCenter(pinZ), golfHeight(0, pinZ) + 0.5, pinZ)
    scene.add(ring)
    rings.push(ring)
  }

  scene.add(makeBunker(fairwayCenter(yardsToMeters(152)) + 16.4, yardsToMeters(152), 1.05))
  scene.add(makeBunker(fairwayCenter(yardsToMeters(208)) - 17.2, yardsToMeters(208), 0.92))
  scene.add(makeBunker(fairwayCenter(yardsToMeters(118)) + 14.0, yardsToMeters(118), 0.78))

  const pondZ = yardsToMeters(62)
  const pondX = fairwayCenter(pondZ) - 12.4
  const waterMat = makeWaterMaterial()
  const water = new THREE.Mesh(new THREE.ShapeGeometry(pondShape(), 48), waterMat)
  water.rotation.x = -Math.PI / 2
  water.scale.set(1.25, -1.25, 1)
  water.position.set(pondX, golfHeight(pondX, pondZ) + 0.06, pondZ)
  water.receiveShadow = true
  scene.add(water)
  const foam = new THREE.Mesh(
    new THREE.TorusGeometry(11.4, 0.28, 12, 48),
    new THREE.MeshBasicMaterial({ color: 0xf4fbff }),
  )
  foam.rotation.x = Math.PI / 2
  foam.scale.set(1.12, 1.0, 1)
  foam.position.copy(water.position)
  foam.position.y += 0.04
  scene.add(foam)
  const ripples: THREE.Mesh[] = []
  for (const radius of [3.0, 5.4, 7.8]) {
    const ripple = new THREE.Mesh(
      new THREE.TorusGeometry(radius, 0.07, 8, 40),
      new THREE.MeshBasicMaterial({ color: 0xd7f3ff, transparent: true, opacity: 0.65 }),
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
  const deck = outlined(new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.16, 8.4), toon(0x8a4b22)), 1.02)
  deck.position.y = 0.7
  bridge.add(deck)
  for (const z of [-3.6, 3.6]) {
    const rail = outlined(new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.1, 0.1), toon(0xf4f1e4)), 1.04)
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
  clubhouse.scale.setScalar(1.7)
  clubhouse.position.set(fairwayCenter(pinZ + 26), golfHeight(0, pinZ + 26), pinZ + 26)
  scene.add(clubhouse)

  const stands = makeGrandstand()
  stands.position.set(fairwayCenter(pinZ) + 22, golfHeight(22, pinZ + 16), pinZ + 16)
  scene.add(stands)

  for (let i = 0; i < 30; i += 1) {
    const z = 12 + i * 9
    const side = i % 2 === 0 ? -1 : 1
    const x = fairwayCenter(z) + side * (21 + (i % 5))
    const tuft = makeTuft(i % 2 === 0 ? 0x2fbf4a : 0x24963c)
    tuft.position.set(x, golfHeight(x, z), z)
    scene.add(tuft)
    if (i % 4 === 0) {
      const flower = outlined(
        new THREE.Mesh(new THREE.SphereGeometry(0.15, 10, 8), toon(i % 8 === 0 ? 0xffd638 : 0xfa4752)),
        1.06,
      )
      flower.position.set(x + side * 1.2, golfHeight(x, z) + 0.32, z + 1)
      scene.add(flower)
    }
  }

  const clouds: THREE.Group[] = []
  const cloudData: Array<[number, number, number, number]> = [
    [-48, 32, 40, 1.35],
    [36, 36, 82, 1.55],
    [-14, 40, 154, 1.25],
    [54, 34, 214, 1.45],
    [-60, 38, 274, 1.65],
    [20, 42, 48, 1.15],
  ]
  cloudData.forEach(([x, y, z, s], i) => {
    const cloud = makeCloud(i + 1)
    cloud.position.set(x, y, z)
    cloud.scale.setScalar(s)
    scene.add(cloud)
    clouds.push(cloud)
  })

  const flag = new THREE.Group()
  const pole = outlined(new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 5.2, 12), toon(0xf4f1e4)), 1.06)
  pole.position.y = 2.6
  flag.add(pole)
  const cloth = outlined(new THREE.Mesh(new THREE.PlaneGeometry(2.1, 1.2, 8, 4), toon(0xf04a3a)), 1.03)
  cloth.position.set(1.1, 4.4, 0)
  flag.add(cloth)
  flag.position.set(fairwayCenter(pinZ), golfHeight(0, pinZ) + 0.4, pinZ)
  scene.add(flag)

  const ball = outlined(new THREE.Mesh(new THREE.SphereGeometry(0.36, 24, 18), toon(0xfff4a8)), 1.05)
  ball.position.set(0, teeY + 0.72, 0.4)
  scene.add(ball)

  const teePeg = outlined(new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.055, 0.28, 10), toon(0xf2d36b)), 1.08)
  teePeg.position.set(0, teeY + 0.56, 0.4)
  scene.add(teePeg)

  const tracer = new THREE.Group()
  scene.add(tracer)

  return { scene, ball, tracer, flag, clouds, water, ripples, rings }
}

export function animateGolfWorld(world: GolfWorld, time: number): void {
  world.flag.children[1].rotation.y = Math.sin(time * 2.2) * 0.38
  world.clouds.forEach((cloud, i) => {
    cloud.position.x += Math.sin(time * 0.12 + i) * 0.006
  })
  const waterMat = world.water.material as THREE.ShaderMaterial
  if (waterMat.uniforms?.uTime) waterMat.uniforms.uTime.value = time
  world.water.position.y += Math.sin(time * 1.8) * 0.0008
  world.ripples.forEach((ripple, i) => {
    const pulse = 1 + Math.sin(time * 2.1 + i) * 0.07
    ripple.scale.set(pulse, pulse, 1)
  })
  world.rings.forEach((ring, i) => {
    const pulse = 1 + Math.sin(time * 2.6 + i) * 0.05
    ring.scale.setScalar(pulse)
  })
}
