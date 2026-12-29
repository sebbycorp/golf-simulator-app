import * as THREE from 'three'
import { cloneCharacter, placeModel } from './assetLibrary'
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
    const x = fairwayCenter(z) + side * (16 + hash(i + 4) * 6)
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

  const pondZ = 28
  const pondX = fairwayCenter(pondZ) - 16
  for (let i = 0; i < 10; i += 1) {
    const a = (i / 10) * Math.PI * 2
    const x = pondX + Math.cos(a) * 12
    const z = pondZ + Math.sin(a) * 9
    root.add(placeModel(i % 2 === 0 ? 'rockLarge' : 'stoneLarge', 0.9 + hash(i) * 0.6, new THREE.Vector3(x, golfHeight(x, z), z), a))
  }

  const clubZ = 62
  const clubX = fairwayCenter(clubZ) + 30
  const clubhouse = placeModel('clubhouse', 14, new THREE.Vector3(clubX - 4, golfHeight(clubX, clubZ), clubZ - 6), Math.PI + 0.15)
  root.add(clubhouse)
  root.add(placeModel('lodge', 8, new THREE.Vector3(clubX + 16, golfHeight(clubX + 16, clubZ + 8), clubZ + 8), Math.PI + 0.2))
  root.add(placeModel('bench', 0.9, new THREE.Vector3(6.5, golfHeight(6.5, -2), -2), -0.4))
  root.add(placeModel('kart', 1.7, new THREE.Vector3(9.5, golfHeight(9.5, -4.5), -4.5), -0.8))
  root.add(placeModel('club', 1.1, new THREE.Vector3(7.4, golfHeight(7.4, -3.2), -3.2), 0.5))

  scene.add(root)
  return root
}

export interface CrowdRig {
  group: THREE.Group
  mixers: THREE.AnimationMixer[]
}

export function dressBaseball(scene: THREE.Scene): CrowdRig {
  const root = new THREE.Group()
  const mixers: THREE.AnimationMixer[] = []
  const thetaStart = -Math.PI / 2.15
  const thetaLength = Math.PI / 1.075

  const wallRadius = feetToMeters(365)
  for (let tier = 0; tier < 4; tier += 1) {
    for (let i = 0; i < 16; i += 1) {
      const angle = thetaStart + 0.08 + (i / 15) * (thetaLength - 0.16)
      const radius = wallRadius + 8 + tier * 7.5
      const stand = placeModel(tier % 2 === 0 ? 'grandstandCovered' : 'grandstand', 9.5, new THREE.Vector3(Math.sin(angle) * radius, 0, Math.cos(angle) * radius), angle + Math.PI)
      root.add(stand)
    }
  }

  for (let tier = 0; tier < 6; tier += 1) {
    for (let row = 0; row < 28; row += 1) {
      const angle = thetaStart + 0.1 + (row / 27) * (thetaLength - 0.2)
      const radius = wallRadius + 6.5 + tier * 2.4
      const fan = cloneCharacter(tier * 28 + row)
      const y = 3.7 + tier * 1.15
      fan.root.position.set(Math.sin(angle) * radius, y, Math.cos(angle) * radius)
      fan.root.lookAt(0, y + 1.1, 0)
      const clip = fan.clips.find((item) => /idle|sit/i.test(item.name)) ?? fan.clips[0]
      if (clip) fan.mixer.clipAction(clip).play()
      root.add(fan.root)
      mixers.push(fan.mixer)
    }
  }

  const skylineZ = feetToMeters(CF_FENCE_FT) + 48
  const towers = ['towerA', 'towerC', 'cityA', 'cityE', 'towerA', 'cityE', 'towerC', 'cityA']
  towers.forEach((key, i) => {
    const building = placeModel(key, 22 + (i % 4) * 8, new THREE.Vector3(-70 + i * 20, 0, skylineZ + (i % 2) * 6), Math.PI)
    root.add(building)
  })

  for (const [x, z] of [[-62, 40], [62, 40], [-70, 110], [70, 110]] as Array<[number, number]>) {
    root.add(placeModel('floodlight', 22, new THREE.Vector3(x, 0, z), Math.atan2(-x, -z)))
  }

  scene.add(root)
  return { group: root, mixers }
}

export function cheerCrowd(mixers: THREE.AnimationMixer[], characters: THREE.Object3D[]): void {
  mixers.forEach((mixer, i) => {
    const root = characters[i]
    const clips = (root.userData.clips as THREE.AnimationClip[] | undefined) ?? []
    void clips
    mixer.timeScale = 1.4
  })
}
