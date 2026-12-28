import * as THREE from 'three'
import { PIN_YARDS } from '../physics/golf'
import { yardsToMeters } from '../physics/units'
import {
  GREEN,
  ROUGH,
  SAND,
  SKY,
  addLights,
  checkerTexture,
  makeCloud,
  makeTree,
  outlined,
  toon,
  yardSign,
} from './comic'

export interface GolfWorld {
  scene: THREE.Scene
  ball: THREE.Mesh
  tracer: THREE.Group
  flag: THREE.Group
  clouds: THREE.Group[]
}

export function buildGolfWorld(): GolfWorld {
  const scene = new THREE.Scene()
  scene.background = new THREE.Color(SKY)
  scene.fog = new THREE.Fog(0x8fd0fa, 180, 420)
  addLights(scene)

  const rough = new THREE.Mesh(new THREE.PlaneGeometry(220, 420), toon(ROUGH))
  rough.rotation.x = -Math.PI / 2
  rough.position.set(0, 0, 160)
  scene.add(rough)

  const fairwayTex = checkerTexture('#38c752', '#2fb348', 18)
  fairwayTex.repeat.set(4, 18)
  const fairway = outlined(
    new THREE.Mesh(
      new THREE.PlaneGeometry(42, 340),
      new THREE.MeshToonMaterial({ map: fairwayTex, gradientMap: undefined }),
    ),
    1.002,
  )
  fairway.rotation.x = -Math.PI / 2
  fairway.position.set(0, 0.03, 155)
  scene.add(fairway)

  const tee = outlined(new THREE.Mesh(new THREE.BoxGeometry(8, 0.18, 5), toon(0x2fbf4a)), 1.04)
  tee.position.set(0, 0.09, 0)
  scene.add(tee)

  const green = outlined(new THREE.Mesh(new THREE.CylinderGeometry(13, 13, 0.12, 28), toon(GREEN)), 1.03)
  green.position.set(0, 0.06, yardsToMeters(PIN_YARDS))
  scene.add(green)

  const bunker = outlined(new THREE.Mesh(new THREE.SphereGeometry(5.4, 16, 12), toon(SAND)), 1.05)
  bunker.scale.set(1.35, 0.18, 0.9)
  bunker.position.set(16.5, 0.08, yardsToMeters(155))
  scene.add(bunker)

  const bunker2 = outlined(new THREE.Mesh(new THREE.SphereGeometry(4.2, 14, 10), toon(SAND)), 1.05)
  bunker2.scale.set(1.2, 0.16, 0.85)
  bunker2.position.set(-18, 0.08, yardsToMeters(210))
  scene.add(bunker2)

  for (const yards of [50, 100, 150, 200, 250, 300, 350]) {
    const left = yardSign(String(yards))
    left.position.set(-24, 0, yardsToMeters(yards))
    scene.add(left)
    const right = yardSign(String(yards))
    right.position.set(24, 0, yardsToMeters(yards))
    scene.add(right)
  }

  for (let i = 0; i < 18; i += 1) {
    const z = 12 + i * 18
    const left = makeTree(1.1 + (i % 3) * 0.15)
    left.position.set(-34 - (i % 4), 0, z)
    scene.add(left)
    const right = makeTree(1.05 + ((i + 1) % 3) * 0.18)
    right.position.set(34 + (i % 5), 0, z + 4)
    scene.add(right)
  }

  const clouds: THREE.Group[] = []
  const cloudData: Array<[number, number, number, number]> = [
    [-40, 28, 40, 1.2],
    [30, 32, 80, 1.4],
    [-10, 36, 150, 1.1],
    [50, 30, 210, 1.3],
    [-55, 34, 260, 1.5],
  ]
  for (const [x, y, z, s] of cloudData) {
    const cloud = makeCloud()
    cloud.position.set(x, y, z)
    cloud.scale.setScalar(s)
    scene.add(cloud)
    clouds.push(cloud)
  }

  const flag = new THREE.Group()
  const pole = outlined(new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 4.4, 8), toon(0xf4f1e4)), 1.2)
  pole.position.y = 2.2
  flag.add(pole)
  const cloth = outlined(new THREE.Mesh(new THREE.PlaneGeometry(1.8, 1.05), toon(0xf04a3a)), 1.04)
  cloth.position.set(0.95, 3.7, 0)
  flag.add(cloth)
  flag.position.set(0, 0, yardsToMeters(PIN_YARDS))
  scene.add(flag)

  const ball = outlined(new THREE.Mesh(new THREE.SphereGeometry(0.38, 16, 12), toon(0xfff4a8)), 1.12)
  ball.position.set(0, 0.28, 0.4)
  scene.add(ball)

  const teePeg = outlined(new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.06, 0.22, 8), toon(0xf2d36b)), 1.2)
  teePeg.position.set(0, 0.12, 0.4)
  scene.add(teePeg)

  const tracer = new THREE.Group()
  scene.add(tracer)

  return { scene, ball, tracer, flag, clouds }
}

export function animateGolfWorld(world: GolfWorld, time: number): void {
  world.flag.children[1].rotation.y = Math.sin(time * 2.4) * 0.35
  world.clouds.forEach((cloud, i) => {
    cloud.position.x += Math.sin(time * 0.15 + i) * 0.004
  })
}
