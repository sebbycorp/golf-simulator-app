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
  const data = new Uint8Array([40, 40, 40, 255, 110, 110, 110, 255, 190, 190, 190, 255, 255, 255, 255, 255])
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

export function unlit(color: number): THREE.MeshBasicMaterial {
  return new THREE.MeshBasicMaterial({ color })
}

export function outlined(mesh: THREE.Mesh, scale = 1.045): THREE.Mesh {
  const outline = new THREE.Mesh(
    mesh.geometry,
    new THREE.MeshBasicMaterial({ color: INK, side: THREE.BackSide }),
  )
  outline.scale.setScalar(scale)
  outline.raycast = () => {}
  mesh.add(outline)
  return mesh
}

export function addLights(scene: THREE.Scene): void {
  scene.add(new THREE.AmbientLight(0xfff6dc, 0.85))
  const sun = new THREE.DirectionalLight(0xfff1c2, 1.15)
  sun.position.set(40, 80, 20)
  scene.add(sun)
}

export function makeCloud(): THREE.Group {
  const group = new THREE.Group()
  const puff = (x: number, y: number, z: number, r: number) => {
    const mesh = outlined(new THREE.Mesh(new THREE.SphereGeometry(r, 12, 10), unlit(0xffffff)), 1.08)
    mesh.position.set(x, y, z)
    group.add(mesh)
  }
  puff(0, 0, 0, 3.2)
  puff(2.6, 0.3, 0.2, 2.4)
  puff(-2.4, 0.1, -0.3, 2.2)
  puff(0.6, 1.3, 0, 2.0)
  return group
}

export function makeTree(scale = 1): THREE.Group {
  const group = new THREE.Group()
  const trunk = outlined(new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.5, 3.2, 8), toon(0x8a4b22)), 1.12)
  trunk.position.y = 1.6
  group.add(trunk)
  const canopy = outlined(new THREE.Mesh(new THREE.SphereGeometry(2.3, 12, 10), toon(0x1f9a3c)), 1.06)
  canopy.position.y = 4.1
  group.add(canopy)
  const top = outlined(new THREE.Mesh(new THREE.SphereGeometry(1.5, 10, 8), toon(0x2fbf4a)), 1.08)
  top.position.set(0.4, 5.5, 0.1)
  group.add(top)
  group.scale.setScalar(scale)
  return group
}

export function checkerTexture(a: string, b: string, cells = 16): THREE.CanvasTexture {
  const size = 512
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('canvas')
  const cell = size / cells
  for (let y = 0; y < cells; y += 1) {
    for (let x = 0; x < cells; x += 1) {
      ctx.fillStyle = (x + y) % 2 === 0 ? a : b
      ctx.fillRect(x * cell, y * cell, cell, cell)
    }
  }
  ctx.strokeStyle = 'rgba(20,18,24,0.35)'
  ctx.lineWidth = 4
  for (let i = 0; i <= cells; i += 1) {
    ctx.beginPath()
    ctx.moveTo(i * cell, 0)
    ctx.lineTo(i * cell, size)
    ctx.stroke()
    ctx.beginPath()
    ctx.moveTo(0, i * cell)
    ctx.lineTo(size, i * cell)
    ctx.stroke()
  }
  const texture = new THREE.CanvasTexture(canvas)
  texture.wrapS = THREE.RepeatWrapping
  texture.wrapT = THREE.RepeatWrapping
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 8
  return texture
}

export function yardSign(text: string): THREE.Group {
  const group = new THREE.Group()
  const board = outlined(new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.6, 0.18), toon(0x145c28)), 1.08)
  board.position.y = 1.5
  group.add(board)
  const canvas = document.createElement('canvas')
  canvas.width = 256
  canvas.height = 128
  const ctx = canvas.getContext('2d')
  if (ctx) {
    ctx.fillStyle = '#145c28'
    ctx.fillRect(0, 0, 256, 128)
    ctx.fillStyle = '#ffe27a'
    ctx.font = 'bold 72px Nunito, sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(text, 128, 68)
  }
  const label = new THREE.Mesh(
    new THREE.PlaneGeometry(2.8, 1.3),
    new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(canvas), transparent: true }),
  )
  label.position.set(0, 1.5, 0.12)
  group.add(label)
  const back = label.clone()
  back.position.set(0, 1.5, -0.12)
  back.rotation.y = Math.PI
  group.add(back)
  return group
}
