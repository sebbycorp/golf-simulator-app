import * as THREE from 'three'
import { PIN_YARDS } from '../physics/golf'
import { yardsToMeters } from '../physics/units'
import {
  ROUGH,
  SAND,
  addLights,
  makeCloud,
  makeHill,
  makeMountain,
  makeOak,
  makePine,
  makeReed,
  makeRock,
  makeSkyDome,
  makeSun,
  makeTuft,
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

function makeBunker(x: number, z: number, scale = 1): THREE.Group {
  const group = new THREE.Group()
  const lip = outlined(new THREE.Mesh(new THREE.TorusGeometry(5.2 * scale, 0.55, 8, 20), toon(0x2f9a3c)), 1.04)
  lip.rotation.x = Math.PI / 2
  lip.position.y = 0.18
  group.add(lip)
  const sand = outlined(new THREE.Mesh(new THREE.SphereGeometry(4.8 * scale, 16, 12), toon(SAND)), 1.04)
  sand.scale.set(1.25, 0.16, 0.9)
  sand.position.y = 0.02
  group.add(sand)
  group.position.set(x, 0, z)
  return group
}

function makeClubhouse(): THREE.Group {
  const group = new THREE.Group()
  const body = outlined(new THREE.Mesh(new THREE.BoxGeometry(18, 7, 10), toon(0xf4e6c0)), 1.025)
  body.position.y = 3.5
  group.add(body)
  const roof = outlined(new THREE.Mesh(new THREE.ConeGeometry(13.5, 5.2, 4), toon(0xc4452d)), 1.03)
  roof.position.y = 9.4
  roof.rotation.y = Math.PI / 4
  group.add(roof)
  const eave = outlined(new THREE.Mesh(new THREE.BoxGeometry(20, 0.35, 12), toon(0x8a2f22)), 1.03)
  eave.position.y = 7.1
  group.add(eave)
  for (const x of [-5.2, 0, 5.2]) {
    const window = outlined(new THREE.Mesh(new THREE.BoxGeometry(2.4, 2.6, 0.18), toon(0x8fd4ff)), 1.08)
    window.position.set(x, 4.1, 5.1)
    group.add(window)
    const arch = outlined(new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.2, 0.18, 12, 1, false, 0, Math.PI), toon(0x8fd4ff)), 1.08)
    arch.rotation.z = Math.PI / 2
    arch.rotation.y = Math.PI / 2
    arch.position.set(x, 5.4, 5.1)
    group.add(arch)
  }
  const door = outlined(new THREE.Mesh(new THREE.BoxGeometry(2.4, 3.4, 0.2), toon(0x6d3b1c)), 1.08)
  door.position.set(0, 1.7, 5.1)
  group.add(door)
  const porch = outlined(new THREE.Mesh(new THREE.BoxGeometry(12, 0.25, 3.2), toon(0xd9c49a)), 1.04)
  porch.position.set(0, 0.2, 6.4)
  group.add(porch)
  for (let i = 0; i < 6; i += 1) {
    const stripe = outlined(
      new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.12, 3.0), toon(i % 2 === 0 ? 0xc4452d : 0xf4f1e4)),
      1.04,
    )
    stripe.position.set(-4.5 + i * 1.8, 3.3, 6.5)
    group.add(stripe)
  }
  const rail = outlined(new THREE.Mesh(new THREE.BoxGeometry(16, 0.12, 0.12), toon(0xf4f1e4)), 1.1)
  rail.position.set(0, 6.4, 5.3)
  group.add(rail)
  const pole = outlined(new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 6, 6), toon(0xf4f1e4)), 1.15)
  pole.position.set(8.2, 3, 5.4)
  group.add(pole)
  const banner = outlined(new THREE.Mesh(new THREE.PlaneGeometry(1.6, 1.0), toon(0xffd638)), 1.06)
  banner.position.set(9.0, 5.4, 5.4)
  group.add(banner)
  return group
}

function makeGrandstand(): THREE.Group {
  const group = new THREE.Group()
  for (let tier = 0; tier < 4; tier += 1) {
    const row = outlined(new THREE.Mesh(new THREE.BoxGeometry(16, 0.7, 2.2), toon(0x2f5f96)), 1.03)
    row.position.set(0, 0.5 + tier * 0.85, tier * 1.5)
    group.add(row)
    for (let i = 0; i < 8; i += 1) {
      const fan = outlined(
        new THREE.Mesh(new THREE.SphereGeometry(0.28, 8, 6), toon([0xfa4752, 0xffd638, 0x2f6fe0, 0xffffff][i % 4])),
        1.1,
      )
      fan.position.set(-6 + i * 1.7, 1.05 + tier * 0.85, tier * 1.5)
      group.add(fan)
    }
  }
  return group
}

function makeGolfBag(): THREE.Group {
  const group = new THREE.Group()
  const bag = outlined(new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.55, 2.2, 10), toon(0xc4452d)), 1.08)
  bag.position.y = 1.1
  bag.rotation.z = 0.18
  group.add(bag)
  for (let i = 0; i < 4; i += 1) {
    const club = outlined(new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 2.4, 6), toon(0xd9dde3)), 1.2)
    club.position.set(-0.15 + i * 0.12, 2.2, 0)
    club.rotation.z = 0.18
    group.add(club)
  }
  const bench = outlined(new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.18, 0.7), toon(0x8a4b22)), 1.06)
  bench.position.set(1.8, 0.55, 0.2)
  group.add(bench)
  return group
}

export function buildGolfWorld(): GolfWorld {
  const scene = new THREE.Scene()
  scene.fog = new THREE.Fog(0xb7e0ff, 160, 430)
  addLights(scene)
  scene.add(makeSkyDome())
  scene.add(makeSun())

  const rough = shadowed(new THREE.Mesh(new THREE.PlaneGeometry(260, 460), toon(ROUGH)), false, true)
  rough.rotation.x = -Math.PI / 2
  rough.position.set(0, 0, 170)
  scene.add(rough)

  const fairwayTex = mowedTexture('#3dcc58', '#2eae46')
  fairwayTex.repeat.set(3, 16)
  const fairway = shadowed(
    new THREE.Mesh(new THREE.PlaneGeometry(40, 330), toonMap(fairwayTex)),
    false,
    true,
  )
  fairway.rotation.x = -Math.PI / 2
  fairway.position.set(0, 0.04, 155)
  scene.add(fairway)

  for (const [x, z, r, h, color] of [
    [-48, 40, 16, 7, 0x1f8a38],
    [50, 70, 18, 8, 0x187a32],
    [-52, 140, 20, 9, 0x239644],
    [54, 190, 17, 7.5, 0x1b8236],
    [-50, 250, 19, 8.5, 0x208c3c],
    [48, 300, 16, 7, 0x176e2c],
  ] as Array<[number, number, number, number, number]>) {
    const hill = makeHill(r, h, color)
    hill.position.x = x
    hill.position.z = z
    scene.add(hill)
  }

  for (const [x, z, w, h, color] of [
    [-90, 340, 28, 36, 0x3d6f8a],
    [-40, 360, 34, 44, 0x4a7f96],
    [20, 370, 30, 40, 0x35657e],
    [80, 350, 26, 34, 0x4d86a0],
  ] as Array<[number, number, number, number, number]>) {
    const mountain = makeMountain(w, h, color)
    mountain.position.set(x, 0, z)
    scene.add(mountain)
  }

  const tee = outlined(new THREE.Mesh(new THREE.BoxGeometry(9, 0.45, 6), toon(0x34c24e)), 1.04)
  tee.position.set(0, 0.22, 0)
  scene.add(tee)
  const markers: Array<[number, number]> = [
    [0xc4452d, -2.2],
    [0xf4f1e4, 0],
    [0x2f6fe0, 2.2],
  ]
  for (const [color, x] of markers) {
    const marker = outlined(new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.18, 0.35), toon(color)), 1.12)
    marker.position.set(x, 0.52, -1.6)
    scene.add(marker)
  }
  const bag = makeGolfBag()
  bag.position.set(5.4, 0, -1.2)
  scene.add(bag)

  const greenTex = mowedTexture('#7aef68', '#5edc52', false)
  greenTex.repeat.set(2, 2)
  const green = outlined(new THREE.Mesh(new THREE.CylinderGeometry(14, 15, 0.55, 32), toonMap(greenTex)), 1.03)
  green.position.set(0, 0.22, yardsToMeters(PIN_YARDS))
  scene.add(green)

  const rings: THREE.Mesh[] = []
  for (const radius of [3.2, 5.4, 7.6]) {
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(radius, 0.12, 8, 28),
      new THREE.MeshBasicMaterial({ color: 0xfff1a0 }),
    )
    ring.rotation.x = Math.PI / 2
    ring.position.set(0, 0.55, yardsToMeters(PIN_YARDS))
    scene.add(ring)
    rings.push(ring)
  }

  scene.add(makeBunker(16.8, yardsToMeters(152), 1.05))
  scene.add(makeBunker(-17.5, yardsToMeters(208), 0.9))
  scene.add(makeBunker(14.2, yardsToMeters(118), 0.75))

  const water = outlined(
    new THREE.Mesh(new THREE.CircleGeometry(11, 32), toon(0x2aa0ef)),
    1.02,
  )
  water.rotation.x = -Math.PI / 2
  water.position.set(-22, 0.08, yardsToMeters(132))
  scene.add(water)
  const foam = new THREE.Mesh(
    new THREE.TorusGeometry(11.1, 0.32, 8, 32),
    new THREE.MeshBasicMaterial({ color: 0xf4fbff }),
  )
  foam.rotation.x = Math.PI / 2
  foam.position.copy(water.position)
  foam.position.y = 0.12
  scene.add(foam)
  const ripples: THREE.Mesh[] = []
  for (const radius of [3.2, 5.6, 8.0]) {
    const ripple = new THREE.Mesh(
      new THREE.TorusGeometry(radius, 0.08, 6, 28),
      new THREE.MeshBasicMaterial({ color: 0xd7f3ff, transparent: true, opacity: 0.7 }),
    )
    ripple.rotation.x = Math.PI / 2
    ripple.position.copy(water.position)
    ripple.position.y = 0.14
    scene.add(ripple)
    ripples.push(ripple)
  }
  for (const [x, z, s] of [
    [-30, yardsToMeters(128), 1.1],
    [-14, yardsToMeters(136), 0.8],
    [-26, yardsToMeters(140), 0.7],
  ] as Array<[number, number, number]>) {
    const rock = makeRock(s)
    rock.position.x = x
    rock.position.z = z
    scene.add(rock)
  }
  for (let i = 0; i < 7; i += 1) {
    const reed = makeReed()
    reed.position.set(-32 + i * 1.1, 0, yardsToMeters(126) + (i % 2) * 1.4)
    scene.add(reed)
  }

  for (const yards of [100, 150, 200, 250, 300]) {
    const left = yardSign(String(yards))
    left.position.set(-23, 0, yardsToMeters(yards))
    scene.add(left)
    const right = yardSign(String(yards))
    right.position.set(23, 0, yardsToMeters(yards))
    scene.add(right)
  }

  for (let i = 0; i < 22; i += 1) {
    const z = 8 + i * 15
    const left = i % 2 === 0 ? makePine(1.15 + (i % 3) * 0.18, i) : makeOak(1.05 + (i % 4) * 0.12, i + 2)
    left.position.set(-32 - (i % 5) * 1.4, 0, z)
    scene.add(left)
    const right = i % 2 === 1 ? makePine(1.1 + ((i + 1) % 3) * 0.16, i + 3) : makeOak(1.2 + (i % 3) * 0.1, i)
    right.position.set(33 + (i % 4) * 1.5, 0, z + 5)
    scene.add(right)
  }

  const clubhouse = makeClubhouse()
  clubhouse.position.set(0, 0, yardsToMeters(PIN_YARDS) + 28)
  scene.add(clubhouse)

  const stands = makeGrandstand()
  stands.position.set(20, 0, yardsToMeters(PIN_YARDS) + 16)
  scene.add(stands)

  for (let i = 0; i < 28; i += 1) {
    const tuft = makeTuft(i % 2 === 0 ? 0x2fbf4a : 0x24963c)
    const side = i % 2 === 0 ? -1 : 1
    tuft.position.set(side * (22 + (i % 5)), 0, 10 + i * 10)
    scene.add(tuft)
    if (i % 4 === 0) {
      const flower = outlined(new THREE.Mesh(new THREE.SphereGeometry(0.16, 6, 5), toon(i % 8 === 0 ? 0xffd638 : 0xfa4752)), 1.15)
      flower.position.set(side * (23.5 + (i % 3)), 0.35, 12 + i * 10)
      scene.add(flower)
    }
  }
  for (const [x, z, s] of [
    [-28, 48, 1.2],
    [30, 90, 0.9],
    [-26, 180, 1.0],
  ] as Array<[number, number, number]>) {
    const rock = makeRock(s)
    rock.position.set(x, 0, z)
    scene.add(rock)
  }

  const clouds: THREE.Group[] = []
  const cloudData: Array<[number, number, number, number]> = [
    [-46, 30, 36, 1.3],
    [34, 34, 78, 1.5],
    [-12, 38, 150, 1.2],
    [52, 32, 210, 1.4],
    [-58, 36, 270, 1.6],
    [18, 40, 40, 1.1],
  ]
  for (const [x, y, z, s] of cloudData) {
    const cloud = makeCloud()
    cloud.position.set(x, y, z)
    cloud.scale.setScalar(s)
    scene.add(cloud)
    clouds.push(cloud)
  }

  const flag = new THREE.Group()
  const pole = outlined(new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 5.2, 8), toon(0xf4f1e4)), 1.18)
  pole.position.y = 2.6
  flag.add(pole)
  const cloth = outlined(new THREE.Mesh(new THREE.PlaneGeometry(2.1, 1.2), toon(0xf04a3a)), 1.05)
  cloth.position.set(1.1, 4.4, 0)
  flag.add(cloth)
  flag.position.set(0, 0.4, yardsToMeters(PIN_YARDS))
  scene.add(flag)

  const ball = outlined(new THREE.Mesh(new THREE.SphereGeometry(0.38, 16, 12), toon(0xfff4a8)), 1.12)
  ball.position.set(0, 0.55, 0.4)
  scene.add(ball)

  const teePeg = outlined(new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.06, 0.28, 8), toon(0xf2d36b)), 1.2)
  teePeg.position.set(0, 0.42, 0.4)
  scene.add(teePeg)

  const tracer = new THREE.Group()
  scene.add(tracer)

  return { scene, ball, tracer, flag, clouds, water, ripples, rings }
}

export function animateGolfWorld(world: GolfWorld, time: number): void {
  world.flag.children[1].rotation.y = Math.sin(time * 2.6) * 0.4
  world.clouds.forEach((cloud, i) => {
    cloud.position.x += Math.sin(time * 0.15 + i) * 0.004
  })
  world.water.position.y = 0.08 + Math.sin(time * 2.2) * 0.03
  world.ripples.forEach((ripple, i) => {
    const pulse = 1 + Math.sin(time * 2.4 + i) * 0.08
    ripple.scale.setScalar(pulse)
  })
  world.rings.forEach((ring, i) => {
    const pulse = 1 + Math.sin(time * 3 + i) * 0.06
    ring.scale.setScalar(pulse)
  })
}
