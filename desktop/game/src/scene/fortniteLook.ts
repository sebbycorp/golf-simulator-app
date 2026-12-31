import * as THREE from 'three'
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js'
import { cloneCharacter, placeModel, textureSet } from './assetLibrary'

export interface GrassPatch {
  mesh: THREE.InstancedMesh
  material: THREE.MeshBasicMaterial
}

export interface Athlete {
  root: THREE.Object3D
  mixer: THREE.AnimationMixer
  idle: THREE.AnimationAction | null
  swing: THREE.AnimationAction | null
}

function bladeGeometry(): THREE.BufferGeometry {
  const geometry = new THREE.BufferGeometry()
  const positions: number[] = []
  const uvs: number[] = []
  const colors: number[] = []
  const indices: number[] = []
  const blades = 10
  for (let blade = 0; blade < blades; blade += 1) {
    const ox = ((blade % 5) - 2) * 0.18
    const oz = (Math.floor(blade / 5) - 0.5) * 0.2
    const lean = ((blade % 3) - 1) * 0.08
    const height = 1.45 + (blade % 4) * 0.16
    const base = blade * 5
    positions.push(
      ox - 0.2, 0, oz,
      ox + 0.2, 0, oz,
      ox + 0.07 + lean, height * 0.52, oz + 0.04,
      ox - 0.07 + lean, height * 0.52, oz + 0.04,
      ox + lean * 1.4, height, oz + 0.08,
    )
    uvs.push(0, 0, 1, 0, 1, 0.55, 0, 0.55, 0.5, 1)
    colors.push(
      0.16, 0.38, 0.12,
      0.16, 0.38, 0.12,
      0.28, 0.52, 0.18,
      0.28, 0.52, 0.18,
      0.38, 0.58, 0.24,
    )
    indices.push(base, base + 1, base + 2, base, base + 2, base + 3, base + 3, base + 2, base + 4)
  }
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  return geometry
}

export function makeTallGrass(
  count: number,
  place: (index: number) => { x: number; y: number; z: number; scale: number; yaw: number },
): GrassPatch {
  const material = new THREE.MeshBasicMaterial({
    vertexColors: true,
    side: THREE.DoubleSide,
  })
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = { value: 0 }
    material.userData.shader = shader
    shader.uniforms.uBall = { value: new THREE.Vector3(999, 0, 999) }
    shader.uniforms.uClear = { value: 0 }
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uTime;\nuniform vec3 uBall;\nuniform float uClear;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        float sway = sin(uTime * 1.8 + instanceMatrix[3].x * 0.35 + instanceMatrix[3].z * 0.21);
        transformed.x += sway * 0.28 * uv.y;
        transformed.z += cos(uTime * 1.35 + instanceMatrix[3].z * 0.27) * 0.16 * uv.y;
        float clear = uClear * (1.0 - smoothstep(0.7, 2.8, distance(vec2(instanceMatrix[3].x, instanceMatrix[3].z), uBall.xz)));
        transformed.y *= mix(1.0, 0.06, clear);`,
      )
  }
  material.customProgramCacheKey = () => 'fortnite-grass-clear'
  const mesh = new THREE.InstancedMesh(bladeGeometry(), material, count)
  const dummy = new THREE.Object3D()
  for (let i = 0; i < count; i += 1) {
    const spot = place(i)
    dummy.position.set(spot.x, spot.y, spot.z)
    dummy.rotation.set((i % 5) * 0.05, spot.yaw, ((i % 7) - 3) * 0.04)
    dummy.scale.set(1.05 + (i % 4) * 0.12, spot.scale, 1.05 + (i % 3) * 0.1)
    dummy.updateMatrix()
    mesh.setMatrixAt(i, dummy.matrix)
  }
  mesh.instanceMatrix.needsUpdate = true
  mesh.computeBoundingSphere()
  mesh.frustumCulled = true
  mesh.castShadow = false
  mesh.receiveShadow = false
  return { mesh, material }
}

export function tickTallGrass(patch: GrassPatch, time: number): void {
  const shader = patch.material.userData.shader as { uniforms: { uTime: { value: number } } } | undefined
  if (shader) shader.uniforms.uTime.value = time
}

export function clearGrassNearBall(patch: GrassPatch, x: number, z: number, active: boolean): void {
  const shader = patch.material.userData.shader as {
    uniforms: { uBall: { value: THREE.Vector3 }; uClear: { value: number } }
  } | undefined
  if (!shader) return
  shader.uniforms.uBall.value.set(x, 0, z)
  shader.uniforms.uClear.value = active ? 1 : 0
}

export function makeBlobTree(height: number, pine: boolean): THREE.Group {
  const group = new THREE.Group()
  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(height * 0.05, height * 0.085, height * 0.46, 8),
    new THREE.MeshLambertMaterial({ color: 0x4a3426 }),
  )
  trunk.position.y = height * 0.23
  trunk.castShadow = true
  group.add(trunk)
  if (pine) {
    const greens = [0x1c8a38, 0x27a844, 0x146e2c, 0x34b84c]
    for (let i = 0; i < 5; i += 1) {
      const radius = height * (0.34 - i * 0.045)
      const leaf = new THREE.Mesh(
        new THREE.SphereGeometry(radius, 10, 8),
        new THREE.MeshLambertMaterial({ color: greens[i % greens.length] }),
      )
      leaf.position.y = height * (0.4 + i * 0.13)
      leaf.scale.set(1.15, 0.62, 1.15)
      leaf.castShadow = true
      group.add(leaf)
    }
    return group
  }
  const greens = [0x2fbf4a, 0x49d45c, 0x1f9a3c, 0x67e06a, 0x3dcc52]
  for (let i = 0; i < 14; i += 1) {
    const radius = height * (0.2 + (i % 4) * 0.035)
    const top = i < 5
    const leaf = new THREE.Mesh(
      new THREE.SphereGeometry(radius, 10, 8),
      new THREE.MeshLambertMaterial({ color: top ? 0x7be85a : greens[i % greens.length] }),
    )
    const angle = (i / 14) * Math.PI * 2
    const ring = i < 6 ? 0.16 : 0.08
    leaf.position.set(
      Math.cos(angle) * height * ring,
      height * (0.58 + (i % 3) * 0.1 + (top ? 0.08 : 0)),
      Math.sin(angle) * height * ring,
    )
    leaf.scale.set(1.15, 0.9, 1.15)
    leaf.castShadow = true
    group.add(leaf)
  }
  return group
}

export function makeClubhouseSign(): THREE.Group {
  const group = new THREE.Group()
  const tee = new THREE.Mesh(
    new THREE.CylinderGeometry(0.22, 0.38, 2.1, 10),
    new THREE.MeshLambertMaterial({ color: 0xf2d36b }),
  )
  tee.position.y = 1.05
  group.add(tee)
  const ball = new THREE.Mesh(
    new THREE.SphereGeometry(1.85, 24, 18),
    new THREE.MeshLambertMaterial({ color: 0xf7f4ea }),
  )
  ball.position.y = 3.55
  group.add(ball)
  const dimpleMat = new THREE.MeshLambertMaterial({ color: 0xe7e2d4 })
  for (let i = 0; i < 10; i += 1) {
    const dimple = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 6), dimpleMat)
    const angle = (i / 10) * Math.PI * 2
    dimple.position.set(Math.cos(angle) * 1.55, 3.55 + Math.sin(i) * 0.35, Math.sin(angle) * 1.55)
    group.add(dimple)
  }
  return group
}

export function makeAwning(width: number): THREE.Mesh {
  const canvas = document.createElement('canvas')
  canvas.width = 256
  canvas.height = 64
  const ctx = canvas.getContext('2d')
  if (ctx) {
    for (let i = 0; i < 8; i += 1) {
      ctx.fillStyle = i % 2 === 0 ? '#e23b32' : '#fff6e8'
      ctx.fillRect(i * 32, 0, 32, 64)
    }
  }
  const map = new THREE.CanvasTexture(canvas)
  map.colorSpace = THREE.SRGBColorSpace
  const awning = new THREE.Mesh(
    new THREE.BoxGeometry(width, 0.16, 2.2),
    new THREE.MeshLambertMaterial({ map }),
  )
  awning.rotation.x = -0.35
  return awning
}

export function makePatio(width: number): THREE.Group {
  const group = new THREE.Group()
  const roof = new THREE.Mesh(
    new THREE.BoxGeometry(width, 0.22, 4.2),
    new THREE.MeshLambertMaterial({ color: 0x1f8a8a }),
  )
  roof.position.y = 3.4
  group.add(roof)
  for (const x of [-width * 0.42, width * 0.42]) {
    const post = new THREE.Mesh(
      new THREE.CylinderGeometry(0.16, 0.18, 3.3, 8),
      new THREE.MeshLambertMaterial({ color: 0xf4f1e4 }),
    )
    post.position.set(x, 1.65, 1.6)
    group.add(post)
  }
  return group
}

function keepCharacterMaterial(source: THREE.Material): THREE.MeshStandardMaterial {
  const color = 'color' in source && source.color instanceof THREE.Color
    ? source.color.clone()
    : new THREE.Color(0xd8b08a)
  const map = 'map' in source && source.map instanceof THREE.Texture ? source.map : null
  const next = new THREE.MeshStandardMaterial({
    color,
    map,
    roughness: 0.58,
    metalness: 0.02,
  })
  next.name = source.name
  return next
}

const GOLFER_COLORS: Record<string, number> = {
  Skin: 0xe0b089,
  Shirt: 0x2f8cff,
  Pants: 0xc4a46a,
  Belt: 0x5a3a22,
  Face: 0xfff4ea,
  Hair: 0x3a2416,
}

export function dressGolfer(athlete: Athlete): void {
  athlete.root.scale.multiplyScalar(1.82 / 2.45)
  athlete.root.traverse((child) => {
    if (!(child instanceof THREE.Mesh)) return
    const materials = Array.isArray(child.material) ? child.material : [child.material]
    for (const material of materials) {
      if (!(material instanceof THREE.MeshStandardMaterial)) continue
      const next = GOLFER_COLORS[material.name]
      if (next !== undefined) material.color.set(next)
      material.roughness = 0.55
      material.metalness = 0.02
    }
  })
  const cap = new THREE.Group()
  cap.name = 'golferCap'
  const crown = new THREE.Mesh(
    new THREE.SphereGeometry(0.28, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.62),
    new THREE.MeshStandardMaterial({ color: 0xf7fbff, roughness: 0.42 }),
  )
  const band = new THREE.Mesh(
    new THREE.CylinderGeometry(0.285, 0.285, 0.055, 16),
    new THREE.MeshStandardMaterial({ color: 0x1f6fe0, roughness: 0.4 }),
  )
  band.position.y = 0.01
  const brim = new THREE.Mesh(
    new THREE.CylinderGeometry(0.32, 0.32, 0.03, 16),
    new THREE.MeshStandardMaterial({ color: 0x1a5fd0, roughness: 0.4 }),
  )
  brim.position.set(0, -0.01, 0.12)
  brim.scale.z = 1.4
  cap.add(crown, band, brim)
  cap.traverse((child) => {
    child.frustumCulled = false
  })
  cap.scale.setScalar(1 / Math.max(athlete.root.scale.x, 0.0001))
  athlete.root.add(cap)
  placeGolferCap(athlete)
}

export function placeGolferCap(athlete: Athlete): void {
  const cap = athlete.root.getObjectByName('golferCap')
  const head = athlete.root.getObjectByName('Head')
  if (!cap || !head) return
  athlete.root.updateWorldMatrix(true, true)
  const anchor = new THREE.Vector3()
  head.getWorldPosition(anchor)
  anchor.y += 0.34
  athlete.root.worldToLocal(anchor)
  cap.position.copy(anchor)
  cap.quaternion.identity()
}

export function poseGolferAddress(athlete: Athlete): void {
  const bend = (name: string, axis: 'x' | 'y' | 'z', delta: number) => {
    const bone = athlete.root.getObjectByName(name)
    if (bone) bone.rotation[axis] += delta
  }
  bend('Torso', 'x', 0.34)
  bend('Abdomen', 'x', 0.22)
  bend('UpperArmL', 'y', 0.95)
  bend('UpperArmR', 'y', -0.95)
  bend('LowerArmL', 'y', 0.35)
  bend('LowerArmR', 'y', -0.35)
  bend('UpperLegL', 'x', 0.18)
  bend('UpperLegR', 'x', 0.18)
  placeGolferCap(athlete)
}

const BATTER_COLORS: Record<string, number> = {
  Skin: 0xe0b089,
  Shirt: 0xd62828,
  Pants: 0xf4f1e4,
  Belt: 0x1d3557,
  Face: 0xfff4ea,
  Hair: 0x3a2416,
}

export function dressBatter(athlete: Athlete): void {
  athlete.root.scale.multiplyScalar(1.82 / 2.45)
  athlete.root.traverse((child) => {
    if (!(child instanceof THREE.Mesh)) return
    const materials = Array.isArray(child.material) ? child.material : [child.material]
    for (const material of materials) {
      if (!(material instanceof THREE.MeshStandardMaterial)) continue
      const key = Object.keys(BATTER_COLORS).find((name) => material.name.toLowerCase().includes(name.toLowerCase()))
      const next = key ? BATTER_COLORS[key] : undefined
      if (next !== undefined) material.color.set(next)
      else if (/shirt|jersey|top|cloth/i.test(`${material.name} ${child.name}`)) material.color.set(0xd62828)
      material.roughness = 0.52
      material.metalness = 0.02
    }
  })
  const helmet = new THREE.Group()
  helmet.name = 'batterHelmet'
  const shell = new THREE.Mesh(
    new THREE.SphereGeometry(0.3, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.62),
    new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.38 }),
  )
  const brim = new THREE.Mesh(
    new THREE.CylinderGeometry(0.22, 0.22, 0.03, 16),
    new THREE.MeshStandardMaterial({ color: 0x1e40af, roughness: 0.4 }),
  )
  brim.position.set(0, -0.02, 0.16)
  brim.scale.set(1.15, 1, 1.35)
  const flap = new THREE.Mesh(
    new THREE.SphereGeometry(0.12, 10, 8),
    new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.4 }),
  )
  flap.position.set(-0.22, -0.08, 0.02)
  flap.scale.set(0.7, 1.1, 0.8)
  helmet.add(shell, brim, flap)
  helmet.traverse((child) => {
    child.frustumCulled = false
  })
  helmet.scale.setScalar(1 / Math.max(athlete.root.scale.x, 0.0001))
  athlete.root.add(helmet)
  const number = makeJerseyNumber()
  number.scale.setScalar(1 / Math.max(athlete.root.scale.x, 0.0001))
  athlete.root.add(number)
  placeBatterHelmet(athlete)
  placeBatterNumber(athlete)
}

function makeJerseyNumber(): THREE.Group {
  const canvas = document.createElement('canvas')
  canvas.width = 128
  canvas.height = 128
  const ctx = canvas.getContext('2d')
  if (ctx) {
    ctx.clearRect(0, 0, 128, 128)
    ctx.fillStyle = '#fff8ee'
    ctx.font = 'bold 92px sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText('7', 64, 70)
  }
  const map = new THREE.CanvasTexture(canvas)
  map.colorSpace = THREE.SRGBColorSpace
  const group = new THREE.Group()
  group.name = 'batterNumber'
  const plate = new THREE.Mesh(
    new THREE.PlaneGeometry(0.28, 0.28),
    new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false }),
  )
  group.add(plate)
  group.traverse((child) => {
    child.frustumCulled = false
  })
  return group
}

export function placeBatterNumber(athlete: Athlete): void {
  const plate = athlete.root.getObjectByName('batterNumber')
  const torso = athlete.root.getObjectByName('Torso') ?? athlete.root.getObjectByName('Abdomen')
  if (!plate || !torso) return
  athlete.root.updateWorldMatrix(true, true)
  const anchor = new THREE.Vector3()
  torso.getWorldPosition(anchor)
  const back = new THREE.Vector3(0, 0, -1).applyQuaternion(athlete.root.getWorldQuaternion(new THREE.Quaternion()))
  anchor.addScaledVector(back, 0.16)
  anchor.y += 0.08
  athlete.root.worldToLocal(anchor)
  plate.position.copy(anchor)
  plate.quaternion.identity()
  plate.rotation.y = Math.PI
}

export function placeBatterHelmet(athlete: Athlete): void {
  const helmet = athlete.root.getObjectByName('batterHelmet')
  const head = athlete.root.getObjectByName('Head')
  if (!helmet || !head) return
  athlete.root.updateWorldMatrix(true, true)
  const anchor = new THREE.Vector3()
  head.getWorldPosition(anchor)
  anchor.y += 0.32
  athlete.root.worldToLocal(anchor)
  helmet.position.copy(anchor)
  helmet.quaternion.identity()
}

const BATTER_STANCE_BONES = [
  'Torso',
  'Abdomen',
  'UpperArmL',
  'UpperArmR',
  'LowerArmL',
  'LowerArmR',
  'UpperLegL',
  'UpperLegR',
  'LowerLegL',
  'LowerLegR',
] as const

export function poseBatterStance(athlete: Athlete): void {
  let snap = athlete.root.userData.stanceSnap as Map<string, THREE.Quaternion> | undefined
  if (!snap) {
    snap = new Map()
    for (const name of BATTER_STANCE_BONES) {
      const bone = athlete.root.getObjectByName(name)
      if (bone) snap.set(name, bone.quaternion.clone())
    }
    athlete.root.userData.stanceSnap = snap
  } else {
    for (const [name, quat] of snap) athlete.root.getObjectByName(name)?.quaternion.copy(quat)
  }
  const bend = (name: string, axis: 'x' | 'y' | 'z', delta: number) => {
    const bone = athlete.root.getObjectByName(name)
    if (bone) bone.rotation[axis] += delta
  }
  bend('Torso', 'x', 0.18)
  bend('Abdomen', 'x', 0.1)
  bend('UpperArmL', 'y', 1.35)
  bend('UpperArmR', 'y', -1.45)
  bend('LowerArmL', 'y', 0.85)
  bend('LowerArmR', 'y', -0.7)
  bend('UpperArmL', 'x', -0.55)
  bend('UpperArmR', 'x', -0.7)
  bend('UpperArmL', 'z', 0.35)
  bend('UpperArmR', 'z', -0.25)
  bend('UpperLegL', 'x', 0.2)
  bend('UpperLegR', 'x', 0.16)
  bend('LowerLegL', 'x', -0.16)
  bend('LowerLegR', 'x', -0.12)
  placeBatterHelmet(athlete)
  placeBatterNumber(athlete)
}

export function makeAthlete(index: number): Athlete {
  const cloned = cloneCharacter(index)
  cloned.root.scale.multiplyScalar(2.45 / 2.6)
  cloned.root.traverse((child) => {
    if (!(child instanceof THREE.Mesh)) return
    const source = child.material
    if (Array.isArray(source)) child.material = source.map((item) => keepCharacterMaterial(item))
    else child.material = keepCharacterMaterial(source)
    child.castShadow = true
  })
  const idleClip = cloned.clips.find((clip) => /idle/i.test(clip.name)) ?? cloned.clips[0]
  const swingClip = cloned.clips.find((clip) => /punch|attack|slash/i.test(clip.name)) ?? idleClip
  const idle = idleClip ? cloned.mixer.clipAction(idleClip) : null
  const swing = swingClip ? cloned.mixer.clipAction(swingClip) : null
  idle?.play()
  return { root: cloned.root, mixer: cloned.mixer, idle, swing }
}

export function swingAthlete(athlete: Athlete): void {
  if (!athlete.swing || !athlete.idle) return
  athlete.swing.reset()
  athlete.swing.setLoop(THREE.LoopOnce, 1)
  athlete.swing.clampWhenFinished = true
  athlete.idle.crossFadeTo(athlete.swing, 0.08, false)
  athlete.swing.play()
  window.setTimeout(() => {
    athlete.swing?.crossFadeTo(athlete.idle!, 0.15, false)
    athlete.idle?.play()
  }, 700)
}

export function makeHeldClub(): THREE.Group {
  const group = new THREE.Group()
  const shaft = new THREE.Mesh(
    new THREE.CylinderGeometry(0.025, 0.03, 1.15, 8),
    new THREE.MeshLambertMaterial({ color: 0xd9dde3 }),
  )
  shaft.position.y = 0.55
  group.add(shaft)
  const head = new THREE.Mesh(
    new THREE.BoxGeometry(0.22, 0.08, 0.1),
    new THREE.MeshLambertMaterial({ color: 0x2a2f36 }),
  )
  head.position.set(0.08, 0.04, 0)
  group.add(head)
  group.rotation.z = 0.35
  return group
}

export function placeBatterBat(athlete: Athlete): void {
  const bat = athlete.root.getObjectByName('heldBat')
  const hand = athlete.root.getObjectByName('FistR')
  if (!bat || !hand) return
  athlete.root.updateWorldMatrix(true, true)
  const grip = new THREE.Vector3()
  hand.getWorldPosition(grip)
  athlete.root.worldToLocal(grip)
  bat.position.copy(grip)
  bat.position.y += 0.02
  bat.quaternion.identity()
  bat.rotation.set(-0.2, 0.55, -0.28)
}

export function makeHeldBat(): THREE.Group {
  const group = new THREE.Group()
  group.name = 'heldBat'
  const bat = new THREE.Mesh(
    new THREE.CylinderGeometry(0.045, 0.028, 1.05, 10),
    new THREE.MeshLambertMaterial({ color: 0xe0b15a }),
  )
  bat.position.y = 0.78
  bat.scale.set(1.35, 1.15, 1.35)
  group.add(bat)
  const grip = new THREE.Mesh(
    new THREE.CylinderGeometry(0.03, 0.032, 0.22, 8),
    new THREE.MeshLambertMaterial({ color: 0x3a2416 }),
  )
  grip.position.y = 0.12
  group.add(grip)
  group.rotation.z = -0.55
  group.rotation.x = 0.15
  return group
}

export function makeLayeredCliff(height: number): THREE.Group {
  const group = new THREE.Group()
  const rock = new THREE.MeshStandardMaterial({
    color: 0xd5dbe2,
    map: null,
    roughness: 0.92,
    metalness: 0,
  })
  const dark = new THREE.MeshStandardMaterial({
    color: 0xb7c0c8,
    map: null,
    roughness: 0.94,
    metalness: 0,
  })
  const grass = new THREE.MeshStandardMaterial({ color: 0x5fbf45, roughness: 0.86, metalness: 0 })
  const layers = 5
  for (let i = 0; i < layers; i += 1) {
    const width = height * (1.15 - i * 0.12)
    const depth = height * (0.72 - i * 0.06)
    const slab = new THREE.Mesh(new THREE.BoxGeometry(width, height * 0.26, depth), i % 2 === 0 ? rock : dark)
    slab.position.set((i % 2 === 0 ? -1 : 1) * height * 0.04, height * (0.12 + i * 0.18), (i % 3 - 1) * height * 0.03)
    slab.rotation.y = (i - 2) * 0.08
    slab.castShadow = true
    slab.receiveShadow = true
    group.add(slab)
  }
  const cap = new THREE.Mesh(new THREE.SphereGeometry(height * 0.42, 12, 8), grass)
  cap.scale.set(1.35, 0.28, 1.05)
  cap.position.y = height * 0.98
  group.add(cap)
  return group
}

export function placeCliff(x: number, y: number, z: number, height: number, yaw: number): THREE.Object3D {
  const cliff = placeModel(height > 16 ? 'cliffLarge' : 'cliffBlock', height, new THREE.Vector3(x, y, z), yaw)
  cliff.traverse((child) => {
    if (!(child instanceof THREE.Mesh)) return
    const materials = Array.isArray(child.material) ? child.material : [child.material]
    for (const material of materials) {
      if (material && 'color' in material && material.color instanceof THREE.Color) {
        material.color.lerp(new THREE.Color(0xc5c8cc), 0.45)
      }
    }
  })
  return cliff
}

export function placeGolfCliff(x: number, y: number, z: number, height: number, yaw: number): THREE.Object3D {
  const cliff = placeModel(height > 12 ? 'cliffLarge' : 'cliffTop', height, new THREE.Vector3(x, y, z), yaw)
  const rock = textureSetSafe()
  cliff.traverse((child) => {
    if (!(child instanceof THREE.Mesh)) return
    const grassCap = /grass/i.test(child.material instanceof THREE.Material ? child.material.name : '')
    child.material = new THREE.MeshStandardMaterial({
      color: grassCap ? 0x6fbf45 : 0xb4b8be,
      map: grassCap ? null : rock,
      roughness: 0.9,
      metalness: 0,
    })
    child.castShadow = true
    child.receiveShadow = true
  })
  return cliff
}

function textureSetSafe(): THREE.Texture | null {
  try {
    const rock = textureSet('rock_face')
    if (!rock) return null
    const map = rock.map.clone()
    map.repeat.set(2, 2)
    map.needsUpdate = true
    return map
  } catch {
    return null
  }
}

export function paintBuilding(root: THREE.Object3D, wall: number, roof: number): void {
  let index = 0
  root.traverse((child) => {
    if (!(child instanceof THREE.Mesh)) return
    const source = child.material
    const materials = Array.isArray(source) ? source : [source]
    const painted = materials.map((material) => {
      const next = material.clone()
      if ('color' in next && next.color instanceof THREE.Color) {
        const name = `${child.name} ${material.name}`.toLowerCase()
        const useRoof = /roof|shingle|top/.test(name) || (index > 0 && index % 5 === 0)
        next.color.set(useRoof ? roof : wall)
        next.color.multiplyScalar(0.9)
        if ('roughness' in next) next.roughness = Math.max(Number(next.roughness) || 0.7, 0.72)
        if ('emissive' in next && next.emissive instanceof THREE.Color) {
          next.emissive.set(0x000000)
          if ('emissiveIntensity' in next) next.emissiveIntensity = 0
        }
        if ('map' in next) next.map = null
      }
      index += 1
      return next
    })
    child.material = Array.isArray(source) ? painted : painted[0]
  })
}

export function makeGradePass(): ShaderPass {
  return new ShaderPass({
    uniforms: {
      tDiffuse: { value: null },
      uSat: { value: 1.08 },
      uContrast: { value: 1.12 },
      uCool: { value: 1 },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform sampler2D tDiffuse;
      uniform float uSat;
      uniform float uContrast;
      uniform float uCool;
      varying vec2 vUv;
      void main() {
        vec4 color = texture2D(tDiffuse, vUv);
        color.rgb *= mix(vec3(1.0), vec3(0.96, 0.985, 1.035), uCool);
        float yellow = max(min(color.r, color.g) - color.b, 0.0);
        color.r -= yellow * 0.16;
        color.g -= yellow * 0.08;
        float green = max(color.g - max(color.r, color.b), 0.0);
        color.g -= green * 0.1;
        float luma = dot(color.rgb, vec3(0.2126, 0.7152, 0.0722));
        color.rgb = mix(vec3(luma), color.rgb, uSat);
        color.rgb = (color.rgb - 0.5) * uContrast + 0.5;
        gl_FragColor = color;
      }
    `,
  })
}
