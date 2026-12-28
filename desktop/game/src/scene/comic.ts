import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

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

function smoothBand(t: number): number {
  const b0 = 0.34
  const b1 = 0.58
  const b2 = 0.82
  const w = 0.07
  const s0 = THREE.MathUtils.smoothstep(t, b0 - w, b0 + w)
  const s1 = THREE.MathUtils.smoothstep(t, b1 - w, b1 + w)
  const s2 = THREE.MathUtils.smoothstep(t, b2 - w, b2 + w)
  return 0.38 + s0 * 0.18 + s1 * 0.22 + s2 * 0.22
}

export function toonGradient(): THREE.DataTexture {
  if (gradientMap) return gradientMap
  const size = 64
  const data = new Uint8Array(size * 4)
  for (let i = 0; i < size; i += 1) {
    const value = Math.round(smoothBand(i / (size - 1)) * 255)
    data[i * 4] = value
    data[i * 4 + 1] = value
    data[i * 4 + 2] = value
    data[i * 4 + 3] = 255
  }
  gradientMap = new THREE.DataTexture(data, size, 1, THREE.RGBAFormat)
  gradientMap.minFilter = THREE.LinearFilter
  gradientMap.magFilter = THREE.LinearFilter
  gradientMap.needsUpdate = true
  return gradientMap
}

function injectHalftone(material: THREE.MeshToonMaterial): THREE.MeshToonMaterial {
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <dithering_fragment>',
      `
      float luma = dot(gl_FragColor.rgb, vec3(0.299, 0.587, 0.114));
      if (luma < 0.46) {
        vec2 grid = fract(gl_FragCoord.xy / 4.2) - 0.5;
        float dots = smoothstep(0.16, 0.38, length(grid));
        gl_FragColor.rgb *= mix(0.74, 1.0, dots);
      }
      float rim = pow(1.0 - abs(dot(normalize(normal), vec3(0.0, 0.0, 1.0))), 2.2);
      gl_FragColor.rgb += vec3(0.16, 0.14, 0.10) * rim * 0.28;
      #include <dithering_fragment>
      `,
    )
  }
  material.customProgramCacheKey = () => 'comic-halftone-rim-soft'
  return material
}

export function toon(color: number): THREE.MeshToonMaterial {
  return injectHalftone(new THREE.MeshToonMaterial({
    color,
    gradientMap: toonGradient(),
  }))
}

export function toonMap(map: THREE.Texture): THREE.MeshToonMaterial {
  return injectHalftone(new THREE.MeshToonMaterial({
    map,
    gradientMap: toonGradient(),
  }))
}

export function unlit(color: number): THREE.MeshBasicMaterial {
  return new THREE.MeshBasicMaterial({ color })
}

export function shadowed(mesh: THREE.Mesh, cast = true, receive = true): THREE.Mesh {
  mesh.castShadow = cast
  mesh.receiveShadow = receive
  return mesh
}

export function outlined(mesh: THREE.Mesh, scale = 1.022): THREE.Mesh {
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

export function addLights(scene: THREE.Scene, twilight = false): THREE.DirectionalLight {
  scene.add(new THREE.HemisphereLight(
    twilight ? 0x7d8cff : 0xc9b8ff,
    twilight ? 0x1a3324 : 0x3a6e30,
    twilight ? 0.42 : 0.38,
  ))
  scene.add(new THREE.AmbientLight(twilight ? 0xffc090 : 0xffe2b0, twilight ? 0.1 : 0.08))
  const sun = new THREE.DirectionalLight(twilight ? 0xffb070 : 0xffd27a, twilight ? 1.35 : 2.15)
  sun.position.set(twilight ? 48 : 54, twilight ? 62 : 78, twilight ? -36 : -18)
  sun.castShadow = true
  sun.shadow.mapSize.set(2048, 2048)
  sun.shadow.camera.near = 8
  sun.shadow.camera.far = twilight ? 260 : 340
  sun.shadow.camera.left = twilight ? -90 : -70
  sun.shadow.camera.right = twilight ? 90 : 70
  sun.shadow.camera.top = twilight ? 90 : 110
  sun.shadow.camera.bottom = twilight ? -70 : -40
  sun.shadow.bias = -0.00035
  sun.shadow.normalBias = 0.035
  sun.target.position.set(0, 0, twilight ? 70 : 90)
  scene.add(sun)
  scene.add(sun.target)
  const rim = new THREE.DirectionalLight(twilight ? 0xff8ab0 : 0x9fd4ff, twilight ? 0.42 : 0.32)
  rim.position.set(-46, 22, 70)
  scene.add(rim)
  return sun
}

export function makeSkyDome(twilight = false): THREE.Mesh {
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uTwilight: { value: twilight ? 1 : 0 },
    },
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      varying vec3 vDir;
      uniform float uTwilight;
      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
      }
      void main() {
        vec3 dir = normalize(vDir);
        float h = clamp(dir.y * 0.5 + 0.5, 0.0, 1.0);
        vec3 zenith = mix(vec3(0.10, 0.32, 0.78), vec3(0.05, 0.10, 0.32), uTwilight);
        vec3 mid = mix(vec3(0.28, 0.62, 0.96), vec3(0.18, 0.22, 0.55), uTwilight);
        vec3 horizon = mix(vec3(1.00, 0.74, 0.38), vec3(0.98, 0.48, 0.32), uTwilight);
        vec3 dusk = mix(horizon, vec3(0.86, 0.28, 0.46), uTwilight * 0.65);
        vec3 col = mix(dusk, mid, smoothstep(0.42, 0.62, h));
        col = mix(col, zenith, smoothstep(0.62, 0.96, h));

        vec3 sunDir = normalize(mix(vec3(0.42, 0.38, 0.82), vec3(-0.18, 0.16, 0.98), uTwilight));
        float sunDot = max(dot(dir, sunDir), 0.0);
        float sun = smoothstep(0.997, 0.9994, sunDot);
        float glow = pow(sunDot, 18.0);
        col += mix(vec3(1.0, 0.86, 0.42), vec3(1.0, 0.55, 0.28), uTwilight) * glow * 0.55;
        col = mix(col, vec3(1.0, 0.97, 0.82), sun);

        float beams = 0.0;
        vec3 up = vec3(0.0, 1.0, 0.0);
        vec3 tangent = normalize(cross(sunDir, up));
        vec3 bitan = normalize(cross(sunDir, tangent));
        vec2 polar = vec2(dot(dir, tangent), dot(dir, bitan));
        float ang = atan(polar.y, polar.x);
        beams = pow(max(cos(ang * 9.0), 0.0), 8.0) * pow(sunDot, 2.2) * (1.0 - sun);
        col += vec3(1.0, 0.90, 0.55) * beams * mix(0.22, 0.10, uTwilight);

        vec2 corner = abs(dir.xz);
        float cornerMask = smoothstep(0.35, 0.92, max(corner.x, corner.y)) * smoothstep(0.55, 0.95, h);
        vec2 grid = fract(gl_FragCoord.xy / 7.0) - 0.5;
        float benDay = step(0.28, length(grid));
        col *= mix(1.0, mix(0.78, 1.0, benDay), cornerMask * 0.55);

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  })
  return new THREE.Mesh(new THREE.SphereGeometry(480, 64, 40), material)
}

export function makeSun(): THREE.Group {
  return new THREE.Group()
}

export function makeCloud(seed = 1): THREE.Group {
  const group = new THREE.Group()
  const puff = (x: number, y: number, z: number, r: number, shade: number, outline = true) => {
    const mesh = outline
      ? outlined(new THREE.Mesh(new THREE.SphereGeometry(r, 22, 16), toon(shade)), 1.028)
      : shadowed(new THREE.Mesh(new THREE.SphereGeometry(r, 22, 16), toon(shade)), false, false)
    mesh.position.set(x, y, z)
    mesh.castShadow = false
    mesh.receiveShadow = false
    mesh.scale.set(1.18, 0.76, 1.04)
    group.add(mesh)
  }
  puff(0, 0.4, 0, 3.6, 0xfff8ee)
  puff(3.1, 0.2, 0.4, 2.6, 0xfff4e4)
  puff(-2.9, 0.15, -0.3, 2.4, 0xfffaf2)
  puff(0.6, 1.7, 0.2, 2.3, 0xffffff)
  puff(-1.1, 1.4, -0.4, 1.9, 0xfff7ea)
  puff(1.8, 1.2, -0.5, 1.7, 0xfff1dc)
  puff(-0.4, -0.7, 0.3, 2.2, 0xb7c4ea, true)
  puff(2.0, -0.55, -0.2, 1.8, 0xa9b6e0, true)
  puff(-2.2, -0.5, 0.1, 1.6, 0xc3ceee, true)
  group.rotation.y = seed * 0.4
  return group
}

function canopyBlob(radius: number, color: number, squash = 0.82): THREE.Mesh {
  const mesh = outlined(new THREE.Mesh(new THREE.SphereGeometry(radius, 20, 14), toon(color)), 1.024)
  mesh.scale.set(1.08, squash, 1.02)
  return mesh
}

export function makeOak(scale = 1, seed = 1): THREE.Group {
  const group = new THREE.Group()
  const trunk = outlined(
    new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.58, 3.8, 16), toon(0x7a431c)),
    1.04,
  )
  trunk.position.y = 1.9
  trunk.rotation.z = ((seed % 5) - 2) * 0.04
  group.add(trunk)
  const greens = [0x0f5424, 0x146b2c, 0x1c8a34, 0x2fbf4a, 0x4ad45c]
  const puffs: Array<[number, number, number, number]> = [
    [0, 4.3, 0, 2.5],
    [1.55, 4.6, 0.45, 1.7],
    [-1.45, 4.5, -0.35, 1.8],
    [0.25, 6.15, 0.15, 1.65],
    [-0.55, 5.55, 0.95, 1.4],
    [0.9, 5.35, -0.9, 1.35],
    [-0.2, 5.0, -1.15, 1.25],
    [0.15, 3.7, 1.2, 1.2],
  ]
  puffs.forEach(([x, y, z, r], i) => {
    const canopy = canopyBlob(r, greens[(i + seed) % greens.length], 0.78 + (i % 3) * 0.04)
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
    new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.34, 2.6, 14), toon(0x6d3b1c)),
    1.04,
  )
  trunk.position.y = 1.3
  group.add(trunk)
  const layers: Array<[number, number, number, number]> = [
    [2.15, 2.55, 1.7, 0x0f5424],
    [3.35, 2.15, 1.55, 0x146b2c],
    [4.45, 1.7, 1.4, 0x1c8a34],
    [5.4, 1.25, 1.25, 0x27a83f],
    [6.2, 0.78, 1.05, 0x34c24e],
  ]
  layers.forEach(([y, r, h, color], i) => {
    const bough = outlined(new THREE.Mesh(new THREE.ConeGeometry(r, h, 18), toon(color)), 1.022)
    bough.position.y = y
    bough.rotation.y = seed * 0.3 + i * 0.4
    group.add(bough)
    const underside = new THREE.Mesh(new THREE.ConeGeometry(r * 0.92, h * 0.35, 18), toon(0x0c3f1c))
    underside.position.y = y - h * 0.28
    underside.castShadow = true
    group.add(underside)
  })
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
    for (let i = 0; i < 2200; i += 1) {
      const x = (i * 47) % size
      const y = (i * 91) % size
      ctx.strokeStyle = i % 3 === 0 ? 'rgba(20,18,24,0.12)' : 'rgba(255,255,255,0.10)'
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
      ctx.fillStyle = ((x + y) / cell) % 2 === 0 ? '#3dcc58' : '#279a3c'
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
  texture.repeat.set(10, 10)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 8
  return texture
}

export function checkerTexture(a: string, b: string, _cells = 16): THREE.CanvasTexture {
  return mowedTexture(a, b, false)
}

export function makeHill(radius: number, height: number, color: number): THREE.Mesh {
  const hill = outlined(
    new THREE.Mesh(new THREE.SphereGeometry(radius, 28, 18), toon(color)),
    1.018,
  )
  hill.scale.set(1.55, height / radius, 1.2)
  hill.position.y = height * 0.12
  return hill
}

function ridgeHeight(x: number, seed: number, peak: number): number {
  const n =
    Math.abs(Math.sin(x * 0.045 + seed) * 0.52) +
    Math.abs(Math.sin(x * 0.11 + seed * 1.7) * 0.28) +
    Math.abs(Math.sin(x * 0.23 + seed * 0.6) * 0.14) +
    Math.abs(Math.cos(x * 0.017 + seed) * 0.18)
  return peak * (0.28 + n * 0.72)
}

export function makeMountainRange(
  z: number,
  color: number,
  span = 220,
  peak = 42,
  depth = 28,
  snow = false,
  seed = 1,
): THREE.Group {
  const group = new THREE.Group()
  const cols = 80
  const rows = 16
  const positions: number[] = []
  const indices: number[] = []
  for (let iz = 0; iz <= rows; iz += 1) {
    for (let ix = 0; ix <= cols; ix += 1) {
      const x = -span / 2 + (ix / cols) * span
      const zz = (iz / rows) * depth
      const ridge = ridgeHeight(x, seed, peak)
      const fall = 1 - iz / rows
      const y = ridge * fall * fall
      positions.push(x, y, -zz)
    }
  }
  for (let iz = 0; iz < rows; iz += 1) {
    for (let ix = 0; ix < cols; ix += 1) {
      const a = iz * (cols + 1) + ix
      const b = a + 1
      const c = a + (cols + 1)
      const d = c + 1
      indices.push(a, b, c, b, d, c)
    }
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  const ridgeMat = toon(color)
  ridgeMat.side = THREE.DoubleSide
  const ridge = shadowed(new THREE.Mesh(geometry, ridgeMat), true, true)
  group.add(ridge)

  if (snow) {
    const snowPos: number[] = []
    const snowIdx: number[] = []
    for (let iz = 0; iz <= 4; iz += 1) {
      for (let ix = 0; ix <= cols; ix += 1) {
        const x = -span / 2 + (ix / cols) * span
        const zz = (iz / 4) * depth * 0.35
        const ridgeH = ridgeHeight(x, seed, peak)
        const snowLine = peak * 0.62
        const y = Math.max(ridgeH * (1 - iz / 5), snowLine) + 0.4
        snowPos.push(x, ridgeH > snowLine ? y : ridgeH * 0.2, -zz)
      }
    }
    for (let iz = 0; iz < 4; iz += 1) {
      for (let ix = 0; ix < cols; ix += 1) {
        const a = iz * (cols + 1) + ix
        snowIdx.push(a, a + 1, a + cols + 1, a + 1, a + cols + 2, a + cols + 1)
      }
    }
    const snowGeo = new THREE.BufferGeometry()
    snowGeo.setAttribute('position', new THREE.Float32BufferAttribute(snowPos, 3))
    snowGeo.setIndex(snowIdx)
    snowGeo.computeVertexNormals()
    const snowMat = toon(0xf4f7ff)
    snowMat.side = THREE.DoubleSide
    group.add(shadowed(new THREE.Mesh(snowGeo, snowMat), false, true))
  }

  group.position.z = z
  return group
}

export function makeMountain(width: number, height: number, color: number): THREE.Group {
  return makeMountainRange(0, color, width, height)
}

export function makeFanGeometry(): THREE.BufferGeometry {
  const torso = new THREE.CylinderGeometry(0.18, 0.26, 0.58, 12)
  torso.translate(0, 0.38, 0)
  const head = new THREE.SphereGeometry(0.16, 14, 10)
  head.translate(0, 0.78, 0)
  const cap = new THREE.CylinderGeometry(0.17, 0.18, 0.08, 12)
  cap.translate(0, 0.92, 0)
  const brim = new THREE.CylinderGeometry(0.22, 0.22, 0.03, 12)
  brim.translate(0, 0.88, 0.04)
  const merged = mergeGeometries([torso, head, cap, brim], false)
  if (!merged) throw new Error('fan geometry')
  merged.computeVertexNormals()
  return merged
}

export function makeTuft(color = 0x2fbf4a): THREE.Group {
  const group = new THREE.Group()
  for (let i = 0; i < 6; i += 1) {
    const blade = outlined(new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.72 + (i % 3) * 0.16, 8), toon(color)), 1.04)
    blade.position.set((i - 2.5) * 0.11, 0.36, (i % 2) * 0.08)
    blade.rotation.z = (i - 2.5) * 0.16
    group.add(blade)
  }
  return group
}

export function makeRock(scale = 1): THREE.Mesh {
  const rock = outlined(new THREE.Mesh(new THREE.DodecahedronGeometry(0.7, 1), toon(0x8d8a84)), 1.03)
  rock.scale.set(scale * 1.15, scale * 0.62, scale * 0.95)
  rock.position.y = 0.28 * scale
  rock.rotation.y = scale
  return rock
}

export function makeReed(): THREE.Group {
  const group = new THREE.Group()
  const stalk = outlined(new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.05, 1.7, 8), toon(0x3d8a32)), 1.06)
  stalk.position.y = 0.85
  group.add(stalk)
  const head = outlined(new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 0.48, 10), toon(0x6b3a1c)), 1.05)
  head.position.y = 1.78
  group.add(head)
  return group
}

export function makeBush(scale = 1, color = 0x1c8a34): THREE.Group {
  const group = new THREE.Group()
  for (const [x, y, z, r] of [
    [0, 0.55, 0, 0.7],
    [0.45, 0.42, 0.15, 0.48],
    [-0.4, 0.4, -0.1, 0.5],
  ] as Array<[number, number, number, number]>) {
    const puff = outlined(new THREE.Mesh(new THREE.SphereGeometry(r, 16, 12), toon(color)), 1.03)
    puff.position.set(x, y, z)
    group.add(puff)
  }
  group.scale.setScalar(scale)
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

export function makeWaterMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uDeep: { value: new THREE.Color(0x0d6ec4) },
      uLite: { value: new THREE.Color(0x4ec4ff) },
    },
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vWorld;
      void main() {
        vUv = uv;
        vec4 world = modelMatrix * vec4(position, 1.0);
        vWorld = world.xyz;
        gl_Position = projectionMatrix * viewMatrix * world;
      }
    `,
    side: THREE.DoubleSide,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uDeep;
      uniform vec3 uLite;
      varying vec2 vUv;
      varying vec3 vWorld;
      void main() {
        float rings = sin(length(vUv - 0.5) * 42.0 - uTime * 3.2);
        float caustic = sin(vWorld.x * 1.8 + uTime * 1.6) * sin(vWorld.z * 1.5 - uTime * 1.3);
        vec3 col = mix(uDeep, uLite, 0.45 + rings * 0.18 + caustic * 0.12);
        float luma = dot(col, vec3(0.299, 0.587, 0.114));
        if (luma < 0.45) {
          vec2 grid = fract(gl_FragCoord.xy / 3.5) - 0.5;
          col *= mix(0.7, 1.0, step(0.26, length(grid)));
        }
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  })
}

export function gableRoof(width: number, depth: number, rise: number, color: number): THREE.Mesh {
  const hw = width / 2
  const hd = depth / 2
  const positions = new Float32Array([
    -hw, 0, hd, hw, 0, hd, 0, rise, hd,
    hw, 0, -hd, -hw, 0, -hd, 0, rise, -hd,
    -hw, 0, hd, 0, rise, hd, 0, rise, -hd,
    -hw, 0, hd, 0, rise, -hd, -hw, 0, -hd,
    hw, 0, hd, hw, 0, -hd, 0, rise, -hd,
    hw, 0, hd, 0, rise, -hd, 0, rise, hd,
  ])
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3))
  geometry.computeVertexNormals()
  return outlined(new THREE.Mesh(geometry, toon(color)), 1.03)
}

export function sparkTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = 64
  canvas.height = 64
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('canvas')
  const glow = ctx.createRadialGradient(32, 32, 2, 32, 32, 30)
  glow.addColorStop(0, 'rgba(255,255,255,1)')
  glow.addColorStop(0.35, 'rgba(255,230,140,0.9)')
  glow.addColorStop(1, 'rgba(255,180,40,0)')
  ctx.fillStyle = glow
  ctx.fillRect(0, 0, 64, 64)
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  return texture
}
