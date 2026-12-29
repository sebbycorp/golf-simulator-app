import * as THREE from 'three'
import { textureSet } from './assetLibrary'
import { dressGolf } from './dressScenery'
import { makeAwning, makeBlobTree, makeClubhouseSign, makeLayeredCliff, makePatio, makeTallGrass, tickTallGrass, type GrassPatch } from './fortniteLook'
import { PIN_YARDS } from '../physics/golf'
import { yardsToMeters } from '../physics/units'
import {
  addLights,
  glow,
  makeReed,
  makeRock,
  makeWaterMaterial,
  shadowed,
  solid,
  surface,
  yardSign,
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
  grass: GrassPatch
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
    const z = -1 + (i / segments) * length
    const cx = fairwayCenter(z)
    const width = 17.5 + Math.sin(z * 0.02) * 1.6
    const leftY = golfHeight(cx - width, z) + 0.08
    const rightY = golfHeight(cx + width, z) + 0.08
    positions.push(cx - width, leftY, z, cx + width, rightY, z)
    uvs.push((cx - width) / 3.2, z / 3.2, (cx + width) / 3.2, z / 3.2)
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
  return shadowed(new THREE.Mesh(geometry, makeFairwayMaterial()), false, true)
}

function prepGrassTexture(texture: THREE.Texture, srgb: boolean): THREE.Texture {
  texture.wrapS = THREE.RepeatWrapping
  texture.wrapT = THREE.RepeatWrapping
  texture.anisotropy = 16
  texture.generateMipmaps = true
  texture.minFilter = THREE.LinearMipmapLinearFilter
  texture.magFilter = THREE.LinearFilter
  texture.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace
  texture.needsUpdate = true
  return texture
}

function makeFairwayMaterial(): THREE.MeshStandardMaterial {
  const grass = textureSet('grass001')
  const material = grass
    ? new THREE.MeshStandardMaterial({
        map: prepGrassTexture(grass.map.clone(), true),
        normalMap: prepGrassTexture(grass.normalMap.clone(), false),
        roughnessMap: prepGrassTexture(grass.roughnessMap.clone(), false),
        color: 0xd7efc4,
        roughness: 0.88,
        metalness: 0,
      })
    : new THREE.MeshStandardMaterial({ color: 0x5aaa4e, roughness: 0.9, metalness: 0 })
  material.normalScale = new THREE.Vector2(1.45, 1.45)
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vFairwayWorld;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvFairwayWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;')
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vFairwayWorld;')
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
        float stripe = step(0.5, fract(vFairwayWorld.z / 7.5));
        float macro = sin(vFairwayWorld.x * 0.18) * cos(vFairwayWorld.z * 0.055);
        float grain = sin(vFairwayWorld.x * 1.35 + vFairwayWorld.z * 0.42) * cos(vFairwayWorld.z * 1.15);
        float lateral = abs(vFairwayWorld.x - sin(vFairwayWorld.z * 0.011) * 7.2);
        float edge = 1.0 - smoothstep(13.6, 17.6, lateral);
        diffuseColor.rgb *= mix(vec3(0.58, 0.74, 0.46), vec3(1.05, 1.12, 0.82), stripe);
        diffuseColor.rgb *= 0.97 + macro * 0.06 + grain * 0.03;
        diffuseColor.rgb *= mix(0.8, 1.0, edge);`,
      )
  }
  material.customProgramCacheKey = () => 'fairway-stripes'
  return material
}

function makeFirstCut(): THREE.Group {
  const group = new THREE.Group()
  const material = surface('rough', 10, { color: 0x2f7434 })
  for (const side of [-1, 1]) {
    const segments = 96
    const positions: number[] = []
    const uvs: number[] = []
    const indices: number[] = []
    for (let i = 0; i <= segments; i += 1) {
      const z = -1 + (i / segments) * 320
      const cx = fairwayCenter(z)
      const inner = 17.5 + Math.sin(z * 0.02) * 1.6
      const outer = inner + 3.4
      const x0 = cx + side * inner
      const x1 = cx + side * outer
      positions.push(x0, golfHeight(x0, z) + 0.05, z, x1, golfHeight(x1, z) + 0.04, z)
      uvs.push(0, z / 4, 1, z / 4)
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
    group.add(shadowed(new THREE.Mesh(geometry, material), false, true))
  }
  return group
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
  scene.fog = new THREE.Fog(0xc8e7ff, 280, 820)
  addLights(scene)

  const terrainGeo = new THREE.PlaneGeometry(260, 360, 128, 160)
  const pos = terrainGeo.attributes.position
  const uv = terrainGeo.attributes.uv
  for (let i = 0; i < pos.count; i += 1) {
    const x = pos.getX(i)
    const y = pos.getY(i)
    pos.setZ(i, golfHeight(x, 140 - y))
    uv.setXY(i, x / 18, (140 - y) / 18)
  }
  terrainGeo.computeVertexNormals()
  const rough = shadowed(new THREE.Mesh(terrainGeo, surface('rough', 18, { color: 0x2c6830 })), false, true)
  rough.rotation.x = -Math.PI / 2
  rough.position.set(0, 0, 140)
  scene.add(rough)

  scene.add(makeFairwayStrip())
  scene.add(makeFirstCut())
  scene.add(makeCartPath())


  const teeY = golfHeight(0, 0)
  const tee = shadowed(new THREE.Mesh(new THREE.BoxGeometry(10.2, 0.42, 7.2), surface('grass', 2, { color: 0x62c448 })))
  tee.position.set(0, teeY + 0.22, 0)
  scene.add(tee)
  const teeDeck = shadowed(new THREE.Mesh(new THREE.BoxGeometry(8.4, 0.12, 5.4), surface('grass', 1.6, { color: 0x74d056 })))
  teeDeck.position.set(0, teeY + 0.46, 0.1)
  scene.add(teeDeck)
  const markers: Array<[number, number]> = [
    [0xc4452d, -2.4],
    [0xf4f1e4, 0],
    [0x2f6fe0, 2.4],
  ]
  for (const [color, x] of markers) {
    const marker = shadowed(new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.08, 0.1, 12), solid(color)))
    marker.position.set(x * 1.35, teeY + 0.54, -2.6)
    scene.add(marker)
  }
  const plaque = yardSign('165')
  plaque.scale.setScalar(0.28)
  plaque.position.set(-6.6, teeY, -3.4)
  scene.add(plaque)
  const bag = makeGolfBag()
  bag.position.set(7.8, teeY, -3.6)
  bag.rotation.y = -0.4
  scene.add(bag)

  const pinZ = yardsToMeters(PIN_YARDS)
  const green = shadowed(new THREE.Mesh(
    new THREE.CylinderGeometry(14.2, 15.2, 0.5, 64),
    surface('grass', 6, { color: 0x5cb85a }),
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

  const pondZ = 36
  const pondX = fairwayCenter(pondZ) - 32
  const water = new THREE.Mesh(new THREE.ShapeGeometry(pondShape(), 64), makeWaterMaterial())
  water.rotation.x = -Math.PI / 2
  water.scale.set(1.05, -1.05, 1)
  water.position.set(pondX, golfHeight(pondX, pondZ) - 0.12, pondZ)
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
    [pondX - 8, pondZ - 4, 1.15],
    [pondX + 7, pondZ + 3, 0.85],
    [pondX - 4, pondZ + 7, 0.72],
    [pondX + 5, pondZ - 6, 0.64],
  ] as Array<[number, number, number]>) {
    const rock = makeRock(s)
    rock.position.set(x, golfHeight(x, z), z)
    scene.add(rock)
  }
  for (let i = 0; i < 9; i += 1) {
    const reed = makeReed()
    const x = pondX - 8 + i * 1.05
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
  bridge.position.set(pondX + 12, golfHeight(pondX + 12, pondZ), pondZ)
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
  dressFortniteGolf(scene)
  const clouds: THREE.Group[] = []
  const grass = makeTallGrass(1800, (i) => {
    const side = i % 2 === 0 ? -1 : 1
    const z = -5 + (i % 150) * 1.05
    const x = fairwayCenter(Math.max(z, 0)) + side * (19.5 + (i % 8) * 0.85)
    return { x, y: golfHeight(x, z), z, scale: 0.95 + (i % 5) * 0.06, yaw: i * 1.1 }
  })
  scene.add(grass.mesh)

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
  flag.scale.setScalar(1.8)
  flag.position.set(fairwayCenter(pinZ), golfHeight(0, pinZ) + 0.4, pinZ)
  scene.add(flag)

  const ball = shadowed(new THREE.Mesh(
    new THREE.SphereGeometry(0.11, 32, 24),
    new THREE.MeshPhysicalMaterial({
      color: 0xf7fbff,
      emissive: 0x1a2430,
      emissiveIntensity: 0.18,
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
  tickTallGrass(world.grass, time)
}

function dressFortniteGolf(scene: THREE.Scene): void {
  for (let i = 0; i < 28; i += 1) {
    const z = 8 + i * 9
    const side = i % 2 === 0 ? -1 : 1
    const x = fairwayCenter(z) + side * (18 + (i % 4) * 2.4)
    const tree = makeBlobTree(11 + (i % 5), i % 3 === 0)
    tree.position.set(x, golfHeight(x, z), z)
    scene.add(tree)
  }
  const nearTrees: Array<[number, number, number, boolean]> = [
    [-16, 6, 14, false],
    [17, 8, 13, true],
    [-20, 16, 15, false],
    [21, 18, 12, true],
  ]
  for (const [x, z, height, pine] of nearTrees) {
    const tree = makeBlobTree(height, pine)
    tree.position.set(x, golfHeight(x, z), z)
    scene.add(tree)
  }
  for (let i = 0; i < 10; i += 1) {
    const hill = new THREE.Mesh(
      new THREE.SphereGeometry(18 + (i % 3) * 5, 18, 12),
      new THREE.MeshLambertMaterial({ color: i % 2 === 0 ? 0x4caf3c : 0x6bc24a }),
    )
    const side = i < 5 ? -1 : 1
    const x = side * (52 + (i % 5) * 10)
    hill.scale.set(1.55, 0.38, 1.15)
    hill.position.set(x, golfHeight(x, 88 + (i % 5) * 16) - 4, 88 + (i % 5) * 16)
    scene.add(hill)
  }
  const cliffs: Array<[number, number, number]> = [
    [-58, 16, 14],
    [60, 20, 13],
    [-62, 42, 15],
    [64, 48, 14],
    [-60, 72, 14],
    [66, 82, 13],
  ]
  for (const [x, z, height] of cliffs) {
    const cliff = makeLayeredCliff(height)
    cliff.position.set(x, golfHeight(x, z) - 1.2, z)
    cliff.rotation.y = x < 0 ? 0.55 : -0.45
    scene.add(cliff)
  }
  const clubX = fairwayCenter(62) + 26
  const clubY = golfHeight(clubX, 56)
  const sign = makeClubhouseSign()
  sign.scale.setScalar(2.4)
  sign.position.set(clubX - 4, clubY + 14.2, 54)
  scene.add(sign)
  const awning = makeAwning(10)
  awning.position.set(clubX - 2, clubY + 4.6, 51.2)
  scene.add(awning)
  const patio = makePatio(9)
  patio.position.set(clubX - 1, clubY, 50)
  scene.add(patio)
}
