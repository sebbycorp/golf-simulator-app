import * as THREE from 'three'
import { dressGolf } from './dressScenery'
import { PIN_YARDS } from '../physics/golf'
import { yardsToMeters } from '../physics/units'
import {
  addLights,
  glow,
  makeGrassField,
  makeReed,
  makeRock,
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
  return shadowed(new THREE.Mesh(geometry, surface('grass', 10, { color: 0xb7e08a })), false, true)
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


export function buildGolfWorld(): GolfWorld {
  const scene = new THREE.Scene()
  scene.fog = new THREE.Fog(0xf6d7b0, 380, 980)
  addLights(scene)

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
  const rough = shadowed(new THREE.Mesh(terrainGeo, surface('rough', 18, { color: 0x8fbf78 })), false, true)
  rough.rotation.x = -Math.PI / 2
  rough.position.set(0, 0, 140)
  scene.add(rough)

  scene.add(makeFairwayStrip())
  scene.add(makeCartPath())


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

  dressGolf(scene)
  const clouds: THREE.Group[] = []
  const grass = makeGrassField(1, () => ({ x: 0, y: -20, z: 0, scale: 0.01, yaw: 0 }))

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
    new THREE.SphereGeometry(0.11, 32, 24),
    new THREE.MeshPhysicalMaterial({
      color: 0xf2d200,
      roughness: 0.32,
      metalness: 0.02,
      clearcoat: 0.55,
      clearcoatRoughness: 0.25,
    }),
  ))
  ball.position.set(0, teeY + 0.48, 0.4)
  scene.add(ball)

  const teePeg = shadowed(new THREE.Mesh(
    new THREE.CylinderGeometry(0.035, 0.055, 0.28, 12),
    solid(0xf2d36b, { roughness: 0.5 }),
  ))
  teePeg.position.set(0, teeY + 0.28, 0.4)
  scene.add(teePeg)

  const tracer = new THREE.Group()
  scene.add(tracer)

  return { scene, ball, tracer, flag, clouds, water, ripples, rings, grass }
}

export function animateGolfWorld(world: GolfWorld, time: number): void {
  world.flag.rotation.y = Math.sin(time * 2.2) * 0.18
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
