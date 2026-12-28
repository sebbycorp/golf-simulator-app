import * as THREE from 'three'

export const INK = 0x141218
export const SKY = 0x54b8fa
export const FAIRWAY = 0x38c752
export const FAIRWAY_DARK = 0x2aad46
export const ROUGH = 0x1a7a38
export const GREEN = 0x73eb61
export const SAND = 0xfad161
export const GOLD = 0xffd638
export const DIRT = 0xc4843a
export const WALL = 0x1f8a3a

let gradientMap: THREE.DataTexture | null = null

export function toonGradient(): THREE.DataTexture {
  if (gradientMap) return gradientMap
  const data = new Uint8Array([
    28, 28, 28, 255,
    92, 92, 92, 255,
    168, 168, 168, 255,
    255, 255, 255, 255,
  ])
  gradientMap = new THREE.DataTexture(data, 4, 1, THREE.RGBAFormat)
  gradientMap.minFilter = THREE.NearestFilter
  gradientMap.magFilter = THREE.NearestFilter
  gradientMap.needsUpdate = true
  return gradientMap
}

export function toon(color: number): THREE.MeshToonMaterial {
  return new THREE.MeshToonMaterial({
    color,
    gradientMap: toonGradient(),
  })
}

export function toonMap(map: THREE.Texture): THREE.MeshToonMaterial {
  return new THREE.MeshToonMaterial({
    map,
    gradientMap: toonGradient(),
  })
}

export function unlit(color: number): THREE.MeshBasicMaterial {
  return new THREE.MeshBasicMaterial({ color })
}

export function shadowed(mesh: THREE.Mesh, cast = true, receive = true): THREE.Mesh {
  mesh.castShadow = cast
  mesh.receiveShadow = receive
  return mesh
}

export function outlined(mesh: THREE.Mesh, scale = 1.045): THREE.Mesh {
  const outline = new THREE.Mesh(
    mesh.geometry,
    new THREE.MeshBasicMaterial({ color: INK, side: THREE.BackSide }),
  )
  outline.scale.setScalar(scale)
  outline.raycast = () => {}
  mesh.add(outline)
  shadowed(mesh)
  return mesh
}

export function addLights(scene: THREE.Scene): THREE.DirectionalLight {
  scene.add(new THREE.HemisphereLight(0x9fd4ff, 0x3d7a32, 0.72))
  scene.add(new THREE.AmbientLight(0xfff1cc, 0.28))
  const sun = new THREE.DirectionalLight(0xffe0a0, 1.55)
  sun.position.set(48, 72, -18)
  sun.castShadow = true
  sun.shadow.mapSize.set(2048, 2048)
  sun.shadow.camera.near = 4
  sun.shadow.camera.far = 280
  sun.shadow.camera.left = -140
  sun.shadow.camera.right = 140
  sun.shadow.camera.top = 140
  sun.shadow.camera.bottom = -140
  sun.shadow.bias = -0.0008
  scene.add(sun)
  const rim = new THREE.DirectionalLight(0x8ec8ff, 0.35)
  rim.position.set(-40, 24, 60)
  scene.add(rim)
  return sun
}

export function makeSkyDome(): THREE.Mesh {
  const canvas = document.createElement('canvas')
  canvas.width = 1024
  canvas.height = 512
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('canvas')
  const gradient = ctx.createLinearGradient(0, 0, 0, 512)
  gradient.addColorStop(0, '#1a4fbf')
  gradient.addColorStop(0.32, '#2f86e8')
  gradient.addColorStop(0.62, '#6ec4ff')
  gradient.addColorStop(0.84, '#ffd27a')
  gradient.addColorStop(1, '#ffb36a')
  ctx.fillStyle = gradient
  ctx.fillRect(0, 0, 1024, 512)

  const sunX = 760
  const sunY = 128
  for (let i = 0; i < 16; i += 1) {
    const angle = (i / 16) * Math.PI * 2
    ctx.beginPath()
    ctx.moveTo(sunX, sunY)
    ctx.lineTo(sunX + Math.cos(angle) * 460, sunY + Math.sin(angle) * 300)
    ctx.strokeStyle = i % 2 === 0 ? 'rgba(255, 244, 180, 0.28)' : 'rgba(255, 210, 90, 0.16)'
    ctx.lineWidth = i % 2 === 0 ? 10 : 6
    ctx.stroke()
  }
  const sunGlow = ctx.createRadialGradient(sunX, sunY, 6, sunX, sunY, 78)
  sunGlow.addColorStop(0, '#fffbe0')
  sunGlow.addColorStop(0.4, '#ffd24a')
  sunGlow.addColorStop(1, 'rgba(255, 210, 74, 0)')
  ctx.fillStyle = sunGlow
  ctx.beginPath()
  ctx.arc(sunX, sunY, 78, 0, Math.PI * 2)
  ctx.fill()

  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(420, 32, 20),
    new THREE.MeshBasicMaterial({ map: texture, side: THREE.BackSide, fog: false }),
  )
  return dome
}

export function makeSun(): THREE.Group {
  const group = new THREE.Group()
  const glow = new THREE.Mesh(
    new THREE.SphereGeometry(16, 16, 12),
    new THREE.MeshBasicMaterial({ color: 0xffe27a, transparent: true, opacity: 0.35 }),
  )
  const core = outlined(new THREE.Mesh(new THREE.SphereGeometry(9, 16, 12), unlit(0xfff1a0)), 1.06)
  group.add(glow)
  group.add(core)
  group.position.set(70, 58, 40)
  return group
}

export function makeCloud(): THREE.Group {
  const group = new THREE.Group()
  const puff = (x: number, y: number, z: number, r: number, shade: number) => {
    const mesh = outlined(new THREE.Mesh(new THREE.SphereGeometry(r, 12, 10), unlit(shade)), 1.07)
    mesh.position.set(x, y, z)
    mesh.castShadow = false
    group.add(mesh)
  }
  puff(0, 0.2, 0, 3.4, 0xffffff)
  puff(2.8, 0.4, 0.3, 2.5, 0xf4f7ff)
  puff(-2.6, 0.2, -0.2, 2.3, 0xf7fbff)
  puff(0.5, 1.5, 0.1, 2.1, 0xffffff)
  puff(-0.8, -0.7, 0.2, 2.0, 0xd5e4f2)
  puff(1.6, -0.5, -0.3, 1.7, 0xc9d8ea)
  return group
}

export function makeOak(scale = 1, seed = 1): THREE.Group {
  const group = new THREE.Group()
  const trunk = outlined(
    new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.62, 3.6, 8), toon(0x8a4b22)),
    1.1,
  )
  trunk.position.y = 1.8
  group.add(trunk)
  const greens = [0x146b2c, 0x1c8a34, 0x2fbf4a, 0x4ad45c, 0x0f5424]
  const puffs: Array<[number, number, number, number]> = [
    [0, 4.1, 0, 2.6],
    [1.4, 4.7, 0.5, 1.8],
    [-1.3, 4.5, -0.4, 1.9],
    [0.2, 6.1, 0.1, 1.7],
    [-0.5, 5.5, 0.9, 1.45],
    [0.8, 5.2, -0.8, 1.35],
  ]
  puffs.forEach(([x, y, z, r], i) => {
    const canopy = outlined(
      new THREE.Mesh(new THREE.SphereGeometry(r, 10, 8), toon(greens[(i + seed) % greens.length])),
      1.06,
    )
    canopy.position.set(x, y, z)
    group.add(canopy)
  })
  group.scale.setScalar(scale)
  group.rotation.y = seed * 0.7
  return group
}

export function makePine(scale = 1, seed = 1): THREE.Group {
  const group = new THREE.Group()
  const trunk = outlined(
    new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.38, 2.4, 7), toon(0x6d3b1c)),
    1.12,
  )
  trunk.position.y = 1.2
  group.add(trunk)
  const layers = [
    [2.4, 2.6, 0x146b2c],
    [3.8, 2.1, 0x1c8a34],
    [5.0, 1.5, 0x27a83f],
    [6.0, 1.0, 0x34c24e],
  ] as Array<[number, number, number]>
  for (const [y, r, color] of layers) {
    const cone = outlined(new THREE.Mesh(new THREE.ConeGeometry(r, 2.1, 8), toon(color)), 1.05)
    cone.position.y = y
    group.add(cone)
  }
  group.scale.setScalar(scale)
  group.rotation.y = seed * 0.9
  return group
}

export function makeTree(scale = 1): THREE.Group {
  return makeOak(scale)
}

export function mowedTexture(light: string, dark: string, blades = true): THREE.CanvasTexture {
  const size = 1024
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('canvas')
  const lane = 64
  for (let y = 0; y < size; y += lane) {
    ctx.fillStyle = (y / lane) % 2 === 0 ? light : dark
    ctx.fillRect(0, y, size, lane)
  }
  if (blades) {
    for (let i = 0; i < 1800; i += 1) {
      const x = (i * 47) % size
      const y = (i * 91) % size
      ctx.strokeStyle = i % 3 === 0 ? 'rgba(20,18,24,0.10)' : 'rgba(255,255,255,0.08)'
      ctx.beginPath()
      ctx.moveTo(x, y)
      ctx.lineTo(x + 2, y - 7)
      ctx.stroke()
    }
  }
  const texture = new THREE.CanvasTexture(canvas)
  texture.wrapS = THREE.RepeatWrapping
  texture.wrapT = THREE.RepeatWrapping
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 8
  return texture
}

export function diamondGrassTexture(): THREE.CanvasTexture {
  const size = 1024
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('canvas')
  ctx.fillStyle = '#2fb348'
  ctx.fillRect(0, 0, size, size)
  const cell = 64
  for (let y = 0; y < size; y += cell) {
    for (let x = 0; x < size; x += cell) {
      ctx.fillStyle = ((x + y) / cell) % 2 === 0 ? '#38c752' : '#279a3c'
      ctx.beginPath()
      ctx.moveTo(x + cell / 2, y)
      ctx.lineTo(x + cell, y + cell / 2)
      ctx.lineTo(x + cell / 2, y + cell)
      ctx.lineTo(x, y + cell / 2)
      ctx.closePath()
      ctx.fill()
    }
  }
  const texture = new THREE.CanvasTexture(canvas)
  texture.wrapS = THREE.RepeatWrapping
  texture.wrapT = THREE.RepeatWrapping
  texture.repeat.set(8, 8)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 8
  return texture
}

export function checkerTexture(a: string, b: string, _cells = 16): THREE.CanvasTexture {
  return mowedTexture(a, b, false)
}

export function makeHill(radius: number, height: number, color: number): THREE.Mesh {
  const hill = outlined(
    new THREE.Mesh(new THREE.SphereGeometry(radius, 16, 12), toon(color)),
    1.03,
  )
  hill.scale.set(1.4, height / radius, 1.1)
  hill.position.y = height * 0.15
  return hill
}

export function makeMountain(width: number, height: number, color: number): THREE.Group {
  const group = new THREE.Group()
  const ridge = outlined(new THREE.Mesh(new THREE.ConeGeometry(width, height, 7), toon(color)), 1.025)
  ridge.position.y = height / 2
  ridge.scale.set(1.15, 1, 0.72)
  group.add(ridge)
  const peak = outlined(new THREE.Mesh(new THREE.ConeGeometry(width * 0.42, height * 0.38, 6), toon(0xf4f7ff)), 1.04)
  peak.position.y = height * 0.78
  group.add(peak)
  const side = outlined(new THREE.Mesh(new THREE.ConeGeometry(width * 0.55, height * 0.62, 6), toon(color)), 1.03)
  side.position.set(width * 0.45, height * 0.31, 2)
  side.scale.set(1, 1, 0.7)
  group.add(side)
  return group
}

export function makeTuft(color = 0x2fbf4a): THREE.Group {
  const group = new THREE.Group()
  for (let i = 0; i < 5; i += 1) {
    const blade = outlined(new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.7 + (i % 3) * 0.15, 5), toon(color)), 1.12)
    blade.position.set((i - 2) * 0.12, 0.35, (i % 2) * 0.08)
    blade.rotation.z = (i - 2) * 0.18
    group.add(blade)
  }
  return group
}

export function makeRock(scale = 1): THREE.Mesh {
  const rock = outlined(new THREE.Mesh(new THREE.DodecahedronGeometry(0.7, 0), toon(0x8d8a84)), 1.06)
  rock.scale.set(scale, scale * 0.7, scale * 0.9)
  rock.position.y = 0.3 * scale
  return rock
}

export function makeReed(): THREE.Group {
  const group = new THREE.Group()
  const stalk = outlined(new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 1.6, 5), toon(0x3d8a32)), 1.15)
  stalk.position.y = 0.8
  group.add(stalk)
  const head = outlined(new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.45, 6), toon(0x6b3a1c)), 1.12)
  head.position.y = 1.7
  group.add(head)
  return group
}

export function yardSign(text: string): THREE.Group {
  const group = new THREE.Group()
  const post = outlined(new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 1.4, 6), toon(0x5a3a1c)), 1.15)
  post.position.y = 0.7
  group.add(post)
  const board = outlined(new THREE.Mesh(new THREE.BoxGeometry(3.4, 1.7, 0.22), toon(0x145c28)), 1.08)
  board.position.y = 1.7
  group.add(board)
  const canvas = document.createElement('canvas')
  canvas.width = 256
  canvas.height = 128
  const ctx = canvas.getContext('2d')
  if (ctx) {
    ctx.fillStyle = '#145c28'
    ctx.fillRect(0, 0, 256, 128)
    ctx.strokeStyle = '#141218'
    ctx.lineWidth = 10
    ctx.strokeRect(6, 6, 244, 116)
    ctx.fillStyle = '#ffe27a'
    ctx.font = 'bold 78px Nunito, sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(text, 128, 70)
  }
  const label = new THREE.Mesh(
    new THREE.PlaneGeometry(3.0, 1.4),
    new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(canvas), transparent: true }),
  )
  label.position.set(0, 1.7, 0.14)
  group.add(label)
  const back = label.clone()
  back.position.set(0, 1.7, -0.14)
  back.rotation.y = Math.PI
  group.add(back)
  return group
}

export function adBoard(text: string, color: string): THREE.Mesh {
  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = 128
  const ctx = canvas.getContext('2d')
  if (ctx) {
    ctx.fillStyle = color
    ctx.fillRect(0, 0, 512, 128)
    ctx.strokeStyle = '#141218'
    ctx.lineWidth = 14
    ctx.strokeRect(8, 8, 496, 112)
    ctx.fillStyle = '#fff7e0'
    ctx.font = 'bold 54px Bangers, Nunito, sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(text, 256, 68)
  }
  return new THREE.Mesh(
    new THREE.PlaneGeometry(8.4, 2.1),
    new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(canvas) }),
  )
}
