import * as THREE from 'three'
import { getLibrary, placeModel } from './assetLibrary'
import { paintBuilding } from './fortniteLook'
import { feetToMeters } from '../physics/units'
import { CF_FENCE_FT } from '../physics/baseball'

function hash(i: number): number {
  const n = Math.sin(i * 127.1) * 43758.5453
  return n - Math.floor(n)
}

function golfHeight(x: number, z: number): number {
  const bank = Math.max(0, Math.abs(x) - 18) * 0.085
  const roll =
    Math.sin(z * 0.026) * 0.72 +
    Math.cos(x * 0.032) * 0.38 +
    Math.sin((x * 0.7 + z) * 0.018) * 0.28
  return bank + roll
}

function fairwayCenter(z: number): number {
  return Math.sin(z * 0.011) * 7.2
}

export function dressGolf(scene: THREE.Scene): THREE.Group {
  const root = new THREE.Group()
  const trees = ['treeDefault', 'treeDetailed', 'treeOak', 'treePineTall', 'treePineRound', 'treeTall', 'treeLarge']
  for (let i = 0; i < 36; i += 1) {
    const z = 8 + i * 8.5
    const side = i % 2 === 0 ? -1 : 1
    const x = fairwayCenter(z) + side * (26 + hash(i) * 8)
    const tree = placeModel(trees[i % trees.length], 7.5 + hash(i + 3) * 4.5, new THREE.Vector3(x, golfHeight(x, z), z), hash(i) * Math.PI * 2)
    root.add(tree)
    if (i % 2 === 0) {
      const bush = placeModel(i % 4 === 0 ? 'bushLarge' : 'bush', 1.4 + hash(i + 5), new THREE.Vector3(x - side * 3, golfHeight(x, z), z + 2), hash(i + 2) * 6)
      root.add(bush)
    }
  }

  const frameL = placeModel('treeOak', 11, new THREE.Vector3(-15, golfHeight(-15, 8), 8), 0.4)
  const frameR = placeModel('treePineTall', 12, new THREE.Vector3(16, golfHeight(16, 10), 10), -0.3)
  root.add(frameL, frameR)

  for (let i = 0; i < 48; i += 1) {
    const z = 4 + hash(i * 2.2) * 220
    const side = i % 2 === 0 ? -1 : 1
    const x = fairwayCenter(z) + side * (20.5 + hash(i + 4) * 5)
    const clump = placeModel(i % 3 === 0 ? 'grassLarge' : i % 3 === 1 ? 'grassLeafs' : 'grass', 0.55 + hash(i) * 0.35, new THREE.Vector3(x, golfHeight(x, z), z), hash(i + 1) * 6)
    root.add(clump)
  }

  for (let i = 0; i < 18; i += 1) {
    const z = 10 + i * 12
    const side = i % 2 === 0 ? -1 : 1
    const x = fairwayCenter(z) + side * (20 + (i % 3))
    const flower = placeModel(['flowerRed', 'flowerPurple', 'flowerYellow'][i % 3], 0.45, new THREE.Vector3(x, golfHeight(x, z), z), hash(i) * 4)
    root.add(flower)
  }

  const pondZ = 36
  const pondX = fairwayCenter(pondZ) - 32
  for (let i = 0; i < 10; i += 1) {
    const a = (i / 10) * Math.PI * 2
    const x = pondX + Math.cos(a) * 12
    const z = pondZ + Math.sin(a) * 9
    root.add(placeModel(i % 2 === 0 ? 'rockLarge' : 'stoneLarge', 0.9 + hash(i) * 0.6, new THREE.Vector3(x, golfHeight(x, z), z), a))
  }

  const clubZ = 62
  const clubX = fairwayCenter(clubZ) + 30
  const clubhouse = placeModel('clubhouse', 14, new THREE.Vector3(clubX - 4, golfHeight(clubX, clubZ), clubZ - 6), Math.PI + 0.15)
  paintBuilding(clubhouse, 0xb7b1a6, 0x3e4752)
  root.add(clubhouse)
  const lodge = placeModel('lodge', 8, new THREE.Vector3(clubX + 16, golfHeight(clubX + 16, clubZ + 8), clubZ + 8), Math.PI + 0.2)
  paintBuilding(lodge, 0xe85d4c, 0x2f6fe0)
  root.add(lodge)
  root.add(placeModel('bench', 0.9, new THREE.Vector3(6.5, golfHeight(6.5, -2), -2), -0.4))
  root.add(placeModel('kart', 1.7, new THREE.Vector3(9.5, golfHeight(9.5, -4.5), -4.5), -0.8))
  root.add(placeModel('club', 1.1, new THREE.Vector3(7.4, golfHeight(7.4, -3.2), -3.2), 0.5))

  scene.add(root)
  return root
}

export interface CrowdRig {
  group: THREE.Group
  mixers: THREE.AnimationMixer[]
  crowds: THREE.InstancedMesh[]
  bases: THREE.Matrix4[][]
}

const SEAT_COLORS = [0x1b3a5f, 0x8d2f2a, 0x4d5560, 0x243044, 0x6d7380, 0x1f4f86]
const SHIRT_COLORS = [0xf4f6f8, 0xb42332, 0x1b3a5f, 0x6d7380, 0x2f5f9a, 0x2a3038, 0xd9dee6, 0x8d2f3a]

function placeArc(
  mesh: THREE.InstancedMesh,
  index: number,
  angle: number,
  radius: number,
  y: number,
  yaw: number,
  scale = 1,
): void {
  const matrix = new THREE.Matrix4()
  const position = new THREE.Vector3(Math.sin(angle) * radius, y, Math.cos(angle) * radius)
  const quaternion = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, yaw, 0))
  matrix.compose(position, quaternion, new THREE.Vector3(scale, scale, scale))
  mesh.setMatrixAt(index, matrix)
}

export function dressBaseball(scene: THREE.Scene): CrowdRig {
  const root = new THREE.Group()
  const thetaStart = -Math.PI / 2.35
  const thetaLength = Math.PI / 1.12
  const wallRadius = feetToMeters(365)
  const library = getLibrary()

  const decks = [
    { rows: 6, radius: wallRadius + 5.2, y: 1.15, rise: 0.68, depth: 1.2 },
    { rows: 4, radius: wallRadius + 16.5, y: 7.6, rise: 0.74, depth: 1.25 },
  ]

  let seatCount = 0
  const seatSlots: Array<{ angle: number; radius: number; y: number; color: number }> = []
  for (const deck of decks) {
    for (let row = 0; row < deck.rows; row += 1) {
      const radius = deck.radius + row * deck.depth
      const y = deck.y + row * deck.rise
      const spacing = 1.35
      const count = Math.floor((thetaLength * radius) / spacing)
      for (let i = 0; i < count; i += 1) {
        const angle = thetaStart + ((i + 0.5) / count) * thetaLength
        if (i % 18 === 0) continue
        const section = Math.floor(((angle - thetaStart) / thetaLength) * 8)
        seatSlots.push({ angle, radius, y, color: SEAT_COLORS[section % SEAT_COLORS.length] })
        seatCount += 1
      }
      const tread = new THREE.Mesh(
        new THREE.RingGeometry(radius - 0.48, radius + 0.52, 96, 1, thetaStart + Math.PI / 2, thetaLength),
        new THREE.MeshStandardMaterial({ color: SEAT_COLORS[row % SEAT_COLORS.length], roughness: 0.7 }),
      )
      tread.rotation.x = -Math.PI / 2
      tread.position.y = y - 0.02
      tread.receiveShadow = true
      root.add(tread)
      const riser = new THREE.Mesh(
        new THREE.CylinderGeometry(radius - 0.5, radius - 0.5, deck.rise, 96, 1, true, thetaStart, thetaLength),
        new THREE.MeshStandardMaterial({ color: 0x3e4754, roughness: 0.78, side: THREE.DoubleSide }),
      )
      riser.position.y = y - deck.rise * 0.5
      root.add(riser)
    }
  }

  const seats = new THREE.InstancedMesh(
    library.seat,
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.45 }),
    seatCount,
  )
  seats.castShadow = false
  seats.receiveShadow = true
  seatSlots.forEach((slot, index) => {
    placeArc(seats, index, slot.angle, slot.radius, slot.y, slot.angle + Math.PI)
    seats.setColorAt(index, new THREE.Color(slot.color))
  })
  seats.instanceMatrix.needsUpdate = true
  if (seats.instanceColor) seats.instanceColor.needsUpdate = true
  root.add(seats)

  const crowds: THREE.InstancedMesh[] = []
  const bases: THREE.Matrix4[][] = []
  library.crowds.forEach((geometry, variant) => {
    const slots = seatSlots.filter((_, index) => index % library.crowds.length === variant)
    const mesh = new THREE.InstancedMesh(
      geometry,
      new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.62 }),
      slots.length,
    )
    mesh.castShadow = false
    const matrices: THREE.Matrix4[] = []
    slots.forEach((slot, index) => {
      placeArc(mesh, index, slot.angle, slot.radius - 0.08, slot.y + 0.42, slot.angle + Math.PI, 1.25)
      mesh.setColorAt(index, new THREE.Color(SHIRT_COLORS[(index + variant * 3) % SHIRT_COLORS.length]))
      matrices.push(new THREE.Matrix4().fromArray(mesh.instanceMatrix.array, index * 16))
    })
    mesh.instanceMatrix.needsUpdate = true
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    root.add(mesh)
    crowds.push(mesh)
    bases.push(matrices)
  })

  for (let i = 0; i <= 14; i += 1) {
    const angle = thetaStart + (i / 14) * thetaLength
    const radius = wallRadius + 10.5
    root.add(placeModel('arenaStairs', 2.4, new THREE.Vector3(Math.sin(angle) * radius, 1.1, Math.cos(angle) * radius), angle + Math.PI))
    root.add(placeModel('arenaColumn', 7.5, new THREE.Vector3(Math.sin(angle) * (wallRadius + 28), 0, Math.cos(angle) * (wallRadius + 28)), angle))
    if (i % 2 === 0) {
      root.add(placeModel('arenaBanner', 3.2, new THREE.Vector3(Math.sin(angle) * (wallRadius + 3.4), 3.6, Math.cos(angle) * (wallRadius + 3.4)), angle + Math.PI))
    }
  }

  const rail = new THREE.Mesh(
    new THREE.TorusGeometry(wallRadius + 4.6, 0.07, 8, 120, thetaLength),
    new THREE.MeshStandardMaterial({ color: 0xf2f4f7, metalness: 0.7, roughness: 0.28 }),
  )
  rail.rotation.x = Math.PI / 2
  rail.rotation.z = thetaStart
  rail.position.y = 1.35
  root.add(rail)
  const upperRail = rail.clone()
  upperRail.scale.setScalar((wallRadius + 18) / (wallRadius + 4.6))
  upperRail.position.y = 8.6
  root.add(upperRail)

  const roof = new THREE.Mesh(
    new THREE.RingGeometry(wallRadius + 17, wallRadius + 30, 80, 1, thetaStart + Math.PI / 2, thetaLength),
    new THREE.MeshStandardMaterial({ color: 0x8d2f2a, roughness: 0.55, side: THREE.DoubleSide }),
  )
  roof.rotation.x = -Math.PI / 2
  roof.position.y = 15.2
  root.add(roof)

  const skyline = ['towerA', 'towerB', 'cityB', 'towerD', 'cityF', 'cityJ', 'towerC', 'cityC', 'towerE', 'cityG', 'cityA', 'cityH', 'cityD', 'cityE']
  const walls = [0x8b9096, 0x8a4e42, 0x6d8494, 0x5c636c, 0x9aa1a8, 0x7a5348, 0x748898]
  const roofs = [0x2c333c, 0x3e4752, 0x5a4038, 0x24303a]
  skyline.forEach((key, i) => {
    const angle = -0.72 + (i / (skyline.length - 1)) * 1.44
    const radius = feetToMeters(CF_FENCE_FT) + 62 + (i % 3) * 8
    const building = placeModel(key, 28 + (i % 5) * 7, new THREE.Vector3(Math.sin(angle) * radius, 0, Math.cos(angle) * radius), angle + Math.PI)
    paintBuilding(building, walls[i % walls.length], roofs[i % roofs.length])
    root.add(building)
  })

  scene.add(root)
  return { group: root, mixers: [], crowds, bases }
}

export function bounceCrowd(rig: CrowdRig, time: number, celebrating: boolean): void {
  if (!celebrating) return
  const lift = 0.32
  const speed = 7.5
  rig.crowds.forEach((mesh, variant) => {
    rig.bases[variant].forEach((base, index) => {
      const matrix = base.clone()
      const position = new THREE.Vector3().setFromMatrixPosition(matrix)
      position.y += Math.abs(Math.sin(time * speed + index * 0.37 + variant)) * lift
      matrix.setPosition(position)
      mesh.setMatrixAt(index, matrix)
    })
    mesh.instanceMatrix.needsUpdate = true
  })
}

export function cheerCrowd(mixers: THREE.AnimationMixer[], characters: THREE.Object3D[]): void {
  mixers.forEach((mixer, i) => {
    const root = characters[i]
    const clips = (root.userData.clips as THREE.AnimationClip[] | undefined) ?? []
    void clips
    mixer.timeScale = 1.4
  })
}
