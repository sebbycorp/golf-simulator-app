import * as THREE from 'three'

export interface PbrMaps {
  map: THREE.CanvasTexture
  normalMap: THREE.CanvasTexture
  roughnessMap: THREE.CanvasTexture
}

const SIZE = 512

function canvas(): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const el = document.createElement('canvas')
  el.width = SIZE
  el.height = SIZE
  const ctx = el.getContext('2d')
  if (!ctx) throw new Error('canvas')
  return [el, ctx]
}

function hash(x: number, y: number): number {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453
  return n - Math.floor(n)
}

function noise(x: number, y: number): number {
  const x0 = Math.floor(x)
  const y0 = Math.floor(y)
  const fx = x - x0
  const fy = y - y0
  const sx = fx * fx * (3 - 2 * fx)
  const sy = fy * fy * (3 - 2 * fy)
  const a = hash(x0, y0)
  const b = hash(x0 + 1, y0)
  const c = hash(x0, y0 + 1)
  const d = hash(x0 + 1, y0 + 1)
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy
}

function fbm(x: number, y: number): number {
  return noise(x, y) * 0.55 + noise(x * 2.1, y * 2.1) * 0.28 + noise(x * 4.3, y * 4.3) * 0.17
}

function textureFrom(el: HTMLCanvasElement, srgb: boolean): THREE.CanvasTexture {
  const texture = new THREE.CanvasTexture(el)
  texture.wrapS = THREE.RepeatWrapping
  texture.wrapT = THREE.RepeatWrapping
  texture.anisotropy = 8
  texture.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace
  texture.needsUpdate = true
  return texture
}

function mapsFromHeight(
  albedo: HTMLCanvasElement,
  height: Float32Array,
  rough: Float32Array,
  strength: number,
): PbrMaps {
  const [normalCanvas, nctx] = canvas()
  const [roughCanvas, rctx] = canvas()
  const normal = nctx.createImageData(SIZE, SIZE)
  const roughness = rctx.createImageData(SIZE, SIZE)
  const at = (x: number, y: number) => height[((y + SIZE) % SIZE) * SIZE + ((x + SIZE) % SIZE)]
  for (let y = 0; y < SIZE; y += 1) {
    for (let x = 0; x < SIZE; x += 1) {
      const dx = (at(x + 1, y) - at(x - 1, y)) * strength
      const dy = (at(x, y + 1) - at(x, y - 1)) * strength
      const len = Math.hypot(dx, dy, 1)
      const i = (y * SIZE + x) * 4
      normal.data[i] = Math.round(((-dx / len) * 0.5 + 0.5) * 255)
      normal.data[i + 1] = Math.round(((-dy / len) * 0.5 + 0.5) * 255)
      normal.data[i + 2] = Math.round((1 / len) * 0.5 * 255 + 127)
      normal.data[i + 3] = 255
      const r = Math.round(THREE.MathUtils.clamp(rough[y * SIZE + x], 0, 1) * 255)
      roughness.data[i] = r
      roughness.data[i + 1] = r
      roughness.data[i + 2] = r
      roughness.data[i + 3] = 255
    }
  }
  nctx.putImageData(normal, 0, 0)
  rctx.putImageData(roughness, 0, 0)
  return {
    map: textureFrom(albedo, true),
    normalMap: textureFrom(normalCanvas, false),
    roughnessMap: textureFrom(roughCanvas, false),
  }
}

function paint(
  fill: (x: number, y: number) => { r: number; g: number; b: number; h: number; rough: number },
  strength: number,
): PbrMaps {
  const [albedo, ctx] = canvas()
  const image = ctx.createImageData(SIZE, SIZE)
  const height = new Float32Array(SIZE * SIZE)
  const rough = new Float32Array(SIZE * SIZE)
  for (let y = 0; y < SIZE; y += 1) {
    for (let x = 0; x < SIZE; x += 1) {
      const sample = fill(x, y)
      const i = (y * SIZE + x) * 4
      image.data[i] = sample.r
      image.data[i + 1] = sample.g
      image.data[i + 2] = sample.b
      image.data[i + 3] = 255
      height[y * SIZE + x] = sample.h
      rough[y * SIZE + x] = sample.rough
    }
  }
  ctx.putImageData(image, 0, 0)
  return mapsFromHeight(albedo, height, rough, strength)
}

export function grassMaps(stripe = true): PbrMaps {
  return paint((x, y) => {
    const n = fbm(x / 28, y / 28)
    const blade = fbm(x / 6, y / 18)
    const stripeBand = stripe ? (Math.floor(y / 64) % 2 === 0 ? 18 : -10) : 0
    const g = 118 + n * 46 + blade * 22 + stripeBand
    return {
      r: 42 + n * 28 + stripeBand * 0.3,
      g: Math.min(210, g),
      b: 48 + n * 18,
      h: n * 0.55 + blade * 0.45,
      rough: 0.78 + n * 0.12,
    }
  }, 3.4)
}

export function checkerGrassMaps(): PbrMaps {
  return paint((x, y) => {
    const n = fbm(x / 22, y / 22)
    const cell = (Math.floor(x / 64) + Math.floor(y / 64)) % 2
    const lift = cell === 0 ? 16 : -8
    return {
      r: 36 + n * 20,
      g: 128 + n * 40 + lift,
      b: 46 + n * 14,
      h: n * 0.7 + cell * 0.08,
      rough: 0.8,
    }
  }, 2.8)
}

export function sandMaps(): PbrMaps {
  return paint((x, y) => {
    const n = fbm(x / 14, y / 14)
    const grain = hash(x, y)
    const rake = Math.sin(y * 0.22 + n * 2) * 0.5 + 0.5
    return {
      r: 214 + n * 22,
      g: 176 + n * 18,
      b: 108 + n * 16,
      h: grain * 0.45 + rake * 0.35,
      rough: 0.92,
    }
  }, 2.2)
}

export function clayMaps(): PbrMaps {
  return paint((x, y) => {
    const n = fbm(x / 18, y / 18)
    const groom = Math.sin((x + y) * 0.08) * 0.5 + 0.5
    return {
      r: 168 + n * 28,
      g: 96 + n * 18,
      b: 52 + n * 12,
      h: n * 0.5 + groom * 0.25,
      rough: 0.88,
    }
  }, 2.6)
}

export function rockMaps(): PbrMaps {
  return paint((x, y) => {
    const n = fbm(x / 36, y / 20)
    const strata = Math.sin(y * 0.09 + n * 4) * 0.5 + 0.5
    const crack = Math.abs(fbm(x / 10, y / 40) - 0.5)
    const shade = 78 + n * 50 + strata * 28 - crack * 30
    return {
      r: shade + 8,
      g: shade + 4,
      b: shade - 4,
      h: n * 0.6 + strata * 0.4,
      rough: 0.74 + crack * 0.2,
    }
  }, 4.2)
}

export function woodMaps(): PbrMaps {
  return paint((x, y) => {
    const plank = Math.floor(y / 42)
    const grain = fbm(x / 8, y / 40 + plank)
    const seam = y % 42 < 2 ? 0.2 : 1
    return {
      r: (118 + grain * 40) * seam,
      g: (74 + grain * 24) * seam,
      b: (38 + grain * 12) * seam,
      h: grain * 0.6 + (1 - seam),
      rough: 0.62 + grain * 0.15,
    }
  }, 2.4)
}

export function stoneMaps(): PbrMaps {
  return paint((x, y) => {
    const bx = Math.floor(x / 64)
    const by = Math.floor(y / 36)
    const mortar = x % 64 < 3 || y % 36 < 3
    const n = fbm(x / 16 + bx, y / 16 + by)
    const base = mortar ? 92 : 148 + n * 30
    return {
      r: base,
      g: base - 4,
      b: base - 10,
      h: mortar ? 0.15 : 0.55 + n * 0.3,
      rough: mortar ? 0.95 : 0.78,
    }
  }, 3.6)
}

export function shingleMaps(): PbrMaps {
  return paint((x, y) => {
    const row = Math.floor(y / 28)
    const offset = (row % 2) * 22
    const col = Math.floor((x + offset) / 44)
    const n = hash(col, row)
    const edge = (x + offset) % 44 < 2 || y % 28 < 2
    return {
      r: edge ? 70 : 118 + n * 36,
      g: edge ? 42 : 62 + n * 18,
      b: edge ? 32 : 42 + n * 10,
      h: edge ? 0.2 : 0.55 + n * 0.2,
      rough: 0.7,
    }
  }, 3.2)
}

export function steelMaps(): PbrMaps {
  return paint((x, y) => {
    const brush = fbm(x / 4, y / 48)
    const v = 150 + brush * 40
    return { r: v, g: v + 4, b: v + 10, h: brush, rough: 0.32 + brush * 0.12 }
  }, 1.4)
}

export function foliageMaps(): PbrMaps {
  return paint((x, y) => {
    const n = fbm(x / 16, y / 16)
    const leaf = fbm(x / 5, y / 7)
    return {
      r: 28 + n * 30,
      g: 110 + n * 50 + leaf * 24,
      b: 42 + n * 20,
      h: n * 0.5 + leaf * 0.5,
      rough: 0.72,
    }
  }, 3.8)
}

export function waterNormalMap(): THREE.CanvasTexture {
  const maps = paint((x, y) => {
    const n = fbm(x / 18, y / 18)
    const ripple = Math.sin(x * 0.08 + y * 0.03) * 0.5 + 0.5
    return { r: 40, g: 120, b: 160, h: n * 0.6 + ripple * 0.4, rough: 0.2 }
  }, 5)
  maps.normalMap.repeat.set(4, 4)
  return maps.normalMap
}
