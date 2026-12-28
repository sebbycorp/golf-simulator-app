import * as THREE from 'three'
import { CF_FENCE_FT, LF_FENCE_FT, RF_FENCE_FT } from '../physics/baseball'
import { feetToMeters } from '../physics/units'
import {
  DIRT,
  GOLD,
  SKY,
  WALL,
  addLights,
  checkerTexture,
  makeCloud,
  outlined,
  toon,
  unlit,
  yardSign,
} from './comic'

export interface BaseballWorld {
  scene: THREE.Scene
  ball: THREE.Mesh
  tracer: THREE.Group
  scoreboard: THREE.Mesh
  clouds: THREE.Group[]
}

function stripeTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = 256
  canvas.height = 256
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('canvas')
  for (let i = 0; i < 8; i += 1) {
    ctx.fillStyle = i % 2 === 0 ? '#34c24e' : '#2aa843'
    ctx.fillRect(0, i * 32, 256, 32)
  }
  const texture = new THREE.CanvasTexture(canvas)
  texture.wrapS = THREE.RepeatWrapping
  texture.wrapT = THREE.RepeatWrapping
  texture.repeat.set(10, 10)
  texture.colorSpace = THREE.SRGBColorSpace
  return texture
}

export function updateScoreboard(mesh: THREE.Mesh, text: string): void {
  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = 256
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  ctx.fillStyle = '#102016'
  ctx.fillRect(0, 0, 512, 256)
  ctx.strokeStyle = '#ffd638'
  ctx.lineWidth = 16
  ctx.strokeRect(8, 8, 496, 240)
  ctx.fillStyle = '#ffe27a'
  ctx.font = 'bold 54px Nunito, sans-serif'
  ctx.textAlign = 'center'
  ctx.fillText('HOME RUN DERBY', 256, 70)
  ctx.fillStyle = '#ffffff'
  ctx.font = 'bold 42px Nunito, sans-serif'
  const lines = text.split('\n')
  lines.forEach((line, i) => ctx.fillText(line, 256, 130 + i * 48))
  const material = mesh.material as THREE.MeshBasicMaterial
  material.map?.dispose()
  material.map = new THREE.CanvasTexture(canvas)
  material.needsUpdate = true
}

export function buildBaseballWorld(): BaseballWorld {
  const scene = new THREE.Scene()
  scene.background = new THREE.Color(SKY)
  scene.fog = new THREE.Fog(0x8fd0fa, 160, 380)
  addLights(scene)

  const grass = new THREE.Mesh(
    new THREE.CircleGeometry(feetToMeters(430), 64),
    new THREE.MeshToonMaterial({ map: stripeTexture() }),
  )
  grass.rotation.x = -Math.PI / 2
  grass.position.y = 0
  scene.add(grass)

  const dirt = outlined(new THREE.Mesh(new THREE.CircleGeometry(feetToMeters(95), 40), toon(DIRT)), 1.01)
  dirt.rotation.x = -Math.PI / 2
  dirt.position.y = 0.03
  scene.add(dirt)

  const mound = outlined(new THREE.Mesh(new THREE.CylinderGeometry(2.7, 2.7, 0.28, 20), toon(0xb56d32)), 1.05)
  mound.position.set(0, 0.14, feetToMeters(60.5))
  scene.add(mound)

  const plate = outlined(new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.06, 0.5), toon(0xf4f1e4)), 1.1)
  plate.position.set(0, 0.05, 0)
  scene.add(plate)

  const wallRadius = feetToMeters(365)
  for (let i = 0; i <= 24; i += 1) {
    const angle = -Math.PI / 4 + (i / 24) * (Math.PI / 2)
    const panel = outlined(new THREE.Mesh(new THREE.BoxGeometry(9.2, 7.2, 1.1), toon(WALL)), 1.03)
    panel.position.set(Math.sin(angle) * wallRadius, 3.6, Math.cos(angle) * wallRadius)
    panel.lookAt(0, 3.6, 0)
    scene.add(panel)
  }

  const poleGeo = new THREE.CylinderGeometry(0.12, 0.12, 12, 8)
  const lfPole = outlined(new THREE.Mesh(poleGeo, toon(GOLD)), 1.2)
  lfPole.position.set(-feetToMeters(LF_FENCE_FT) * Math.sin(Math.PI / 4), 6, feetToMeters(LF_FENCE_FT) * Math.cos(Math.PI / 4))
  scene.add(lfPole)
  const rfPole = outlined(new THREE.Mesh(poleGeo, toon(GOLD)), 1.2)
  rfPole.position.set(feetToMeters(RF_FENCE_FT) * Math.sin(Math.PI / 4), 6, feetToMeters(RF_FENCE_FT) * Math.cos(Math.PI / 4))
  scene.add(rfPole)

  const markers: Array<[string, number, number]> = [
    ['330', -feetToMeters(LF_FENCE_FT) * 0.72, feetToMeters(LF_FENCE_FT) * 0.72],
    ['400', 0, feetToMeters(CF_FENCE_FT) - 4],
    ['330', feetToMeters(RF_FENCE_FT) * 0.72, feetToMeters(RF_FENCE_FT) * 0.72],
  ]
  for (const [label, x, z] of markers) {
    const sign = yardSign(label)
    sign.position.set(x, 2.2, z)
    scene.add(sign)
  }

  const bleacherMat = toon(0x3a6ea5)
  for (let i = 0; i < 5; i += 1) {
    const row = outlined(new THREE.Mesh(new THREE.BoxGeometry(70, 1.1, 3.2), bleacherMat), 1.02)
    row.position.set(0, 1.2 + i * 1.15, feetToMeters(CF_FENCE_FT) + 10 + i * 3.1)
    scene.add(row)
  }

  const boardCanvas = checkerTexture('#102016', '#102016', 2)
  const scoreboard = new THREE.Mesh(
    new THREE.PlaneGeometry(18, 9),
    new THREE.MeshBasicMaterial({ map: boardCanvas }),
  )
  scoreboard.position.set(0, 16, feetToMeters(CF_FENCE_FT) + 6)
  scoreboard.scale.set(1.8, 1.8, 1)
  scene.add(scoreboard)
  updateScoreboard(scoreboard, 'HR 0   OUTS 0\nLONGEST --')

  const clouds: THREE.Group[] = []
  for (const [x, y, z] of [
    [-40, 30, 40],
    [36, 34, 70],
    [0, 38, 120],
  ] as Array<[number, number, number]>) {
    const cloud = makeCloud()
    cloud.position.set(x, y, z)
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

  const sun = new THREE.Mesh(new THREE.SphereGeometry(6, 16, 12), unlit(0xfff1a0))
  sun.position.set(-50, 48, 30)
  scene.add(sun)

  return { scene, ball, tracer, scoreboard, clouds }
}

export function animateBaseballWorld(world: BaseballWorld, time: number): void {
  world.clouds.forEach((cloud, i) => {
    cloud.position.x += Math.sin(time * 0.12 + i) * 0.004
  })
}
