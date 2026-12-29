import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import {
  checkerGrassMaps,
  clayMaps,
  foliageMaps,
  grassMaps,
  rockMaps,
  sandMaps,
  shingleMaps,
  steelMaps,
  stoneMaps,
  waterNormalMap,
  woodMaps,
  type PbrMaps,
} from './pbrTextures'
import { textureSet } from './assetLibrary'

export const GOLD = 0xffd638

let cache: Record<string, PbrMaps> | null = null
let waterNormal: THREE.CanvasTexture | null = null

function maps(): Record<string, PbrMaps> {
  if (cache) return cache
  cache = {
    grass: grassMaps(true),
    rough: grassMaps(false),
    checker: checkerGrassMaps(),
    sand: sandMaps(),
    clay: clayMaps(),
    rock: rockMaps(),
    wood: woodMaps(),
    stone: stoneMaps(),
    shingle: shingleMaps(),
    steel: steelMaps(),
    foliage: foliageMaps(),
  }
  return cache
}

const REAL_TEXTURE: Partial<Record<string, string>> = {
  grass: 'grass001',
  rough: 'grass001',
  checker: 'grass001',
  sand: 'park_sand',
  clay: 'park_dirt',
  rock: 'rock_face',
  wood: 'wood_planks',
  stone: 'rock_face',
  shingle: 'roof_tiles_14',
}

export function surface(
  kind: keyof ReturnType<typeof maps>,
  repeat = 1,
  extras: THREE.MeshStandardMaterialParameters = {},
): THREE.MeshStandardMaterial {
  const realId = REAL_TEXTURE[kind]
  const real = realId ? textureSet(realId) : undefined
  if (real) {
    const map = real.map.clone()
    const normalMap = real.normalMap.clone()
    const roughnessMap = real.roughnessMap.clone()
    const aoMap = real.aoMap.clone()
    for (const texture of [map, normalMap, roughnessMap, aoMap]) {
      texture.repeat.set(repeat, repeat)
      texture.needsUpdate = true
    }
    return new THREE.MeshStandardMaterial({
      map,
      normalMap,
      roughnessMap,
      aoMap,
      roughness: 1,
      metalness: 0.02,
      envMapIntensity: 0.85,
      ...extras,
    })
  }
  const set = maps()[kind]
  const map = set.map.clone()
  const normalMap = set.normalMap.clone()
  const roughnessMap = set.roughnessMap.clone()
  for (const texture of [map, normalMap, roughnessMap]) {
    texture.repeat.set(repeat, repeat)
    texture.needsUpdate = true
  }
  return new THREE.MeshStandardMaterial({
    map,
    normalMap,
    roughnessMap,
    roughness: 1,
    metalness: kind === 'steel' ? 0.72 : 0.04,
    envMapIntensity: kind === 'steel' ? 1.15 : 0.7,
    ...extras,
  })
}

export function solid(
  color: number,
  extras: THREE.MeshStandardMaterialParameters = {},
): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color,
    roughness: 0.62,
    metalness: 0.04,
    envMapIntensity: 0.75,
    ...extras,
  })
}

export function glow(color: number, intensity = 1.4): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color,
    emissive: color,
    emissiveIntensity: intensity,
    roughness: 0.35,
    metalness: 0.1,
  })
}

export function shadowed(mesh: THREE.Mesh, cast = true, receive = true): THREE.Mesh {
  mesh.castShadow = cast
  mesh.receiveShadow = receive
  return mesh
}

export function addLights(scene: THREE.Scene, twilight = false): THREE.DirectionalLight {
  scene.add(new THREE.HemisphereLight(
    twilight ? 0x8aa4ff : 0x9fd4ff,
    twilight ? 0x2a2418 : 0x3d6a32,
    twilight ? 0.55 : 0.62,
  ))
  scene.add(new THREE.AmbientLight(twilight ? 0xffc8a0 : 0xffe6c4, twilight ? 0.16 : 0.18))
  const sun = new THREE.DirectionalLight(twilight ? 0xffb070 : 0xffd09a, twilight ? 2.4 : 3.4)
  sun.position.set(twilight ? 48 : -46, twilight ? 58 : 72, twilight ? -28 : -22)
  sun.castShadow = true
  sun.shadow.mapSize.set(2048, 2048)
  sun.shadow.camera.near = 8
  sun.shadow.camera.far = twilight ? 280 : 360
  sun.shadow.camera.left = twilight ? -100 : -80
  sun.shadow.camera.right = twilight ? 100 : 80
  sun.shadow.camera.top = twilight ? 100 : 120
  sun.shadow.camera.bottom = twilight ? -80 : -50
  sun.shadow.bias = -0.00028
  sun.shadow.normalBias = 0.03
  sun.target.position.set(0, 0, twilight ? 70 : 90)
  scene.add(sun)
  scene.add(sun.target)
  const rim = new THREE.DirectionalLight(twilight ? 0xff8ab8 : 0xb9dcff, twilight ? 0.55 : 0.42)
  rim.position.set(40, 24, 80)
  scene.add(rim)
  return sun
}

export function makeSkyDome(twilight = false): THREE.Mesh {
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: { uTwilight: { value: twilight ? 1 : 0 } },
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
      void main() {
        vec3 dir = normalize(vDir);
        float h = clamp(dir.y * 0.5 + 0.5, 0.0, 1.0);
        vec3 zenith = mix(vec3(0.08, 0.42, 0.78), vec3(0.08, 0.10, 0.38), uTwilight);
        vec3 mid = mix(vec3(0.28, 0.68, 0.92), vec3(0.42, 0.22, 0.62), uTwilight);
        vec3 horizon = mix(vec3(1.00, 0.62, 0.32), vec3(1.00, 0.42, 0.30), uTwilight);
        vec3 col = mix(horizon, mid, smoothstep(0.34, 0.58, h));
        col = mix(col, zenith, smoothstep(0.58, 0.96, h));
        vec3 sunDir = normalize(mix(vec3(-0.46, 0.42, -0.28), vec3(0.62, 0.28, 0.55), uTwilight));
        float sunDot = max(dot(dir, sunDir), 0.0);
        float sun = smoothstep(0.9965, 0.9992, sunDot);
        float glow = pow(sunDot, 16.0);
        col += mix(vec3(1.0, 0.84, 0.48), vec3(1.0, 0.52, 0.28), uTwilight) * glow * 0.7;
        col = mix(col, vec3(1.0, 0.97, 0.88), sun);
        vec3 up = vec3(0.0, 1.0, 0.0);
        vec3 tangent = normalize(cross(sunDir, up));
        vec3 bitan = normalize(cross(sunDir, tangent));
        float ang = atan(dot(dir, bitan), dot(dir, tangent));
        float beams = pow(max(cos(ang * 8.0), 0.0), 10.0) * pow(sunDot, 2.0) * (1.0 - sun);
        col += vec3(1.0, 0.90, 0.62) * beams * mix(0.28, 0.08, uTwilight);
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  })
  return new THREE.Mesh(new THREE.SphereGeometry(480, 64, 40), material)
}

export function makeCloud(seed = 1): THREE.Group {
  const group = new THREE.Group()
  const puff = (x: number, y: number, z: number, r: number, top: boolean) => {
    const material = new THREE.MeshStandardMaterial({
      color: top ? 0xfff6ea : 0xc5d4f4,
      emissive: top ? 0xffe7c8 : 0x8aa4d8,
      emissiveIntensity: top ? 0.28 : 0.12,
      roughness: 1,
      metalness: 0,
    })
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(r, 28, 20), material)
    mesh.position.set(x, y, z)
    mesh.scale.set(1.22, 0.74, 1.05)
    mesh.castShadow = false
    mesh.receiveShadow = false
    group.add(mesh)
  }
  puff(0, 0.5, 0, 3.8, true)
  puff(3.2, 0.25, 0.4, 2.7, true)
  puff(-3.0, 0.2, -0.3, 2.5, true)
  puff(0.5, 1.8, 0.2, 2.4, true)
  puff(-1.0, 1.5, -0.4, 2.0, true)
  puff(1.9, 1.25, -0.5, 1.8, true)
  puff(-0.3, -0.85, 0.3, 2.3, false)
  puff(2.1, -0.7, -0.2, 1.9, false)
  puff(-2.3, -0.65, 0.1, 1.7, false)
  group.rotation.y = seed * 0.4
  return group
}

function foliage(radius: number, color: number, squash = 0.82): THREE.Mesh {
  const material = surface('foliage', 1.4, { color, roughness: 0.78 })
  const mesh = shadowed(new THREE.Mesh(new THREE.SphereGeometry(radius, 24, 16), material))
  mesh.scale.set(1.08, squash, 1.02)
  return mesh
}

export function makeOak(scale = 1, seed = 1): THREE.Group {
  const group = new THREE.Group()
  const trunk = shadowed(new THREE.Mesh(
    new THREE.CylinderGeometry(0.28, 0.62, 3.8, 18),
    surface('wood', 1.2, { color: 0xc48a52 }),
  ))
  trunk.position.y = 1.9
  trunk.rotation.z = ((seed % 5) - 2) * 0.04
  group.add(trunk)
  for (let i = 0; i < 4; i += 1) {
    const root = shadowed(new THREE.Mesh(
      new THREE.SphereGeometry(0.28, 12, 8),
      surface('wood', 1, { color: 0xa56b3c }),
    ))
    const a = (i / 4) * Math.PI * 2 + seed
    root.position.set(Math.cos(a) * 0.42, 0.16, Math.sin(a) * 0.42)
    root.scale.set(1.3, 0.45, 1.1)
    group.add(root)
  }
  const greens = [0x1f7a38, 0x2f9a44, 0x3cb85a, 0x57c96a, 0x1a8f62]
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
    const canopy = foliage(r, greens[(i + seed) % greens.length], 0.78 + (i % 3) * 0.04)
    canopy.position.set(x, y, z)
    group.add(canopy)
  })
  group.scale.setScalar(scale)
  group.rotation.y = seed * 0.7
  return group
}

export function makePine(scale = 1, seed = 1): THREE.Group {
  const group = new THREE.Group()
  const trunk = shadowed(new THREE.Mesh(
    new THREE.CylinderGeometry(0.18, 0.36, 2.6, 16),
    surface('wood', 1, { color: 0xb57a45 }),
  ))
  trunk.position.y = 1.3
  group.add(trunk)
  const layers: Array<[number, number, number, number]> = [
    [2.15, 2.55, 1.7, 0x1a6b34],
    [3.35, 2.15, 1.55, 0x228244],
    [4.45, 1.7, 1.4, 0x2c9a4c],
    [5.4, 1.25, 1.25, 0x38b058],
    [6.2, 0.78, 1.05, 0x4cc468],
  ]
  layers.forEach(([y, r, h, color], i) => {
    const bough = shadowed(new THREE.Mesh(
      new THREE.ConeGeometry(r, h, 22),
      surface('foliage', 1.2, { color }),
    ))
    bough.position.y = y
    bough.rotation.y = seed * 0.3 + i * 0.4
    group.add(bough)
  })
  group.scale.setScalar(scale)
  group.rotation.y = seed * 0.9
  return group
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
  const cols = 96
  const rows = 20
  const positions: number[] = []
  const uvs: number[] = []
  const indices: number[] = []
  for (let iz = 0; iz <= rows; iz += 1) {
    for (let ix = 0; ix <= cols; ix += 1) {
      const x = -span / 2 + (ix / cols) * span
      const zz = (iz / rows) * depth
      const ridge = ridgeHeight(x, seed, peak)
      const fall = 1 - iz / rows
      positions.push(x, ridge * fall * fall, -zz)
      uvs.push(ix / cols * 6, iz / rows * 3)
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
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  const ridgeMat = surface('rock', 1, { color, roughness: 0.92 })
  ridgeMat.side = THREE.DoubleSide
  group.add(shadowed(new THREE.Mesh(geometry, ridgeMat), true, true))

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
    const snowMat = solid(0xf7fbff, { roughness: 0.55 })
    snowMat.side = THREE.DoubleSide
    group.add(shadowed(new THREE.Mesh(snowGeo, snowMat), false, true))
  }

  group.position.z = z
  return group
}

export function makeFanGeometry(): THREE.BufferGeometry {
  const hips = new THREE.SphereGeometry(0.22, 12, 10)
  hips.scale(1.15, 0.7, 0.9)
  hips.translate(0, 0.28, 0.04)
  const torso = new THREE.CylinderGeometry(0.2, 0.24, 0.42, 12)
  torso.translate(0, 0.58, 0)
  const shoulders = new THREE.SphereGeometry(0.2, 12, 8)
  shoulders.scale(1.35, 0.55, 0.8)
  shoulders.translate(0, 0.78, 0)
  const head = new THREE.SphereGeometry(0.15, 14, 10)
  head.translate(0, 1.02, 0.02)
  const cap = new THREE.CylinderGeometry(0.16, 0.17, 0.07, 12)
  cap.translate(0, 1.14, 0.02)
  const brim = new THREE.CylinderGeometry(0.2, 0.2, 0.025, 12)
  brim.translate(0, 1.1, 0.08)
  const merged = mergeGeometries([hips, torso, shoulders, head, cap, brim], false)
  if (!merged) throw new Error('fan geometry')
  merged.computeVertexNormals()
  return merged
}

export function makeRock(scale = 1): THREE.Mesh {
  const rock = shadowed(new THREE.Mesh(
    new THREE.DodecahedronGeometry(0.7, 1),
    surface('rock', 1.4, { color: 0xb7b1a6 }),
  ))
  rock.scale.set(scale * 1.15, scale * 0.62, scale * 0.95)
  rock.position.y = 0.28 * scale
  rock.rotation.y = scale
  return rock
}

export function makeReed(): THREE.Group {
  const group = new THREE.Group()
  const stalk = shadowed(new THREE.Mesh(
    new THREE.CylinderGeometry(0.035, 0.05, 1.7, 8),
    solid(0x3d8a32, { roughness: 0.8 }),
  ))
  stalk.position.y = 0.85
  group.add(stalk)
  const head = shadowed(new THREE.Mesh(
    new THREE.CylinderGeometry(0.07, 0.09, 0.48, 10),
    solid(0x6b3a1c, { roughness: 0.85 }),
  ))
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
    const puff = foliage(r, color, 0.86)
    puff.position.set(x, y, z)
    group.add(puff)
  }
  group.scale.setScalar(scale)
  return group
}

export function yardSign(text: string): THREE.Group {
  const group = new THREE.Group()
  const post = shadowed(new THREE.Mesh(
    new THREE.CylinderGeometry(0.08, 0.1, 1.4, 8),
    surface('wood', 1, { color: 0xc49a62 }),
  ))
  post.position.y = 0.7
  group.add(post)
  const board = shadowed(new THREE.Mesh(
    new THREE.BoxGeometry(3.4, 1.7, 0.22),
    surface('wood', 1, { color: 0x2f7a45 }),
  ))
  board.position.y = 1.7
  group.add(board)
  const canvas = document.createElement('canvas')
  canvas.width = 256
  canvas.height = 128
  const ctx = canvas.getContext('2d')
  if (ctx) {
    ctx.fillStyle = '#1d6a38'
    ctx.fillRect(0, 0, 256, 128)
    ctx.fillStyle = '#ffe7a0'
    ctx.font = 'bold 78px "Barlow Condensed", Nunito, sans-serif'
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
    ctx.fillStyle = '#fff7e8'
    ctx.font = 'italic 800 54px "Barlow Condensed", Nunito, sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(text, 256, 68)
  }
  const material = new THREE.MeshStandardMaterial({
    map: new THREE.CanvasTexture(canvas),
    emissive: 0xffffff,
    emissiveMap: new THREE.CanvasTexture(canvas),
    emissiveIntensity: 0.55,
    roughness: 0.4,
  })
  material.map!.colorSpace = THREE.SRGBColorSpace
  return new THREE.Mesh(new THREE.PlaneGeometry(8.4, 2.1), material)
}

export function makeWaterMaterial(): THREE.ShaderMaterial {
  if (!waterNormal) waterNormal = waterNormalMap()
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uNormal: { value: waterNormal },
      uDeep: { value: new THREE.Color(0x06344f) },
      uLite: { value: new THREE.Color(0x1a7f96) },
      uSun: { value: new THREE.Vector3(-0.46, 0.55, -0.28).normalize() },
    },
    transparent: true,
    side: THREE.DoubleSide,
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vWorld;
      varying vec3 vNormalW;
      void main() {
        vUv = uv;
        vec4 world = modelMatrix * vec4(position, 1.0);
        vWorld = world.xyz;
        vNormalW = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * world;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform sampler2D uNormal;
      uniform vec3 uDeep;
      uniform vec3 uLite;
      uniform vec3 uSun;
      varying vec2 vUv;
      varying vec3 vWorld;
      varying vec3 vNormalW;
      void main() {
        vec2 uvA = vUv * 3.0 + vec2(uTime * 0.03, uTime * 0.02);
        vec2 uvB = vUv * 5.0 - vec2(uTime * 0.025, -uTime * 0.018);
        vec3 n1 = texture2D(uNormal, uvA).xyz * 2.0 - 1.0;
        vec3 n2 = texture2D(uNormal, uvB).xyz * 2.0 - 1.0;
        vec3 n = normalize(vNormalW + vec3(n1.x + n2.x, 0.0, n1.y + n2.y) * 0.45);
        vec3 viewDir = normalize(cameraPosition - vWorld);
        float fresnel = pow(1.0 - max(dot(viewDir, n), 0.0), 2.4);
        float depth = smoothstep(0.15, 0.85, length(vUv - 0.5) * 1.4);
        vec3 water = mix(uLite, uDeep, depth) * 0.85;
        vec3 sky = mix(vec3(0.35, 0.55, 0.72), vec3(0.85, 0.62, 0.38), 0.35);
        vec3 col = mix(water, sky, fresnel * 0.55);
        float spec = pow(max(dot(reflect(-uSun, n), viewDir), 0.0), 80.0);
        col += vec3(1.0, 0.92, 0.7) * spec * 0.6;
        float foam = smoothstep(0.42, 0.5, length(vUv - 0.5)) * (0.55 + 0.45 * sin(uTime * 2.0 + vUv.x * 20.0));
        col = mix(col, vec3(0.92, 0.97, 1.0), foam * 0.55);
        gl_FragColor = vec4(col, 0.92);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  })
}

export function gableRoof(width: number, depth: number, rise: number): THREE.Mesh {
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
  const uvs = new Float32Array([
    0, 0, 1, 0, 0.5, 1,
    0, 0, 1, 0, 0.5, 1,
    0, 0, 1, 0, 1, 1,
    0, 0, 1, 0, 1, 1,
    0, 0, 1, 0, 1, 1,
    0, 0, 1, 0, 1, 1,
  ])
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3))
  geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2))
  geometry.computeVertexNormals()
  const material = surface('shingle', 2.4)
  material.side = THREE.DoubleSide
  return shadowed(new THREE.Mesh(geometry, material))
}

export function sparkTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = 64
  canvas.height = 64
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('canvas')
  const glow = ctx.createRadialGradient(32, 32, 2, 32, 32, 30)
  glow.addColorStop(0, 'rgba(255,255,255,1)')
  glow.addColorStop(0.35, 'rgba(180,240,255,0.9)')
  glow.addColorStop(1, 'rgba(80,180,255,0)')
  ctx.fillStyle = glow
  ctx.fillRect(0, 0, 64, 64)
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  return texture
}

function bladeGeometry(): THREE.BufferGeometry {
  const geometry = new THREE.BufferGeometry()
  const positions = new Float32Array([
    -0.09, 0, 0,
    0.09, 0, 0,
    0.03, 0.62, 0.02,
    -0.03, 0.62, 0.02,
    0, 1.15, 0.06,
  ])
  const uvs = new Float32Array([0, 0, 1, 0, 1, 0.55, 0, 0.55, 0.5, 1])
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3))
  geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2))
  geometry.setIndex([0, 1, 2, 0, 2, 3, 3, 2, 4])
  geometry.computeVertexNormals()
  return geometry
}

export interface GrassField {
  mesh: THREE.InstancedMesh
  material: THREE.MeshStandardMaterial
}

export function makeGrassField(
  count: number,
  place: (index: number) => { x: number; y: number; z: number; scale: number; yaw: number },
): GrassField {
  const material = new THREE.MeshStandardMaterial({
    color: 0x3fbf55,
    roughness: 0.78,
    metalness: 0,
    side: THREE.DoubleSide,
  })
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = { value: 0 }
    material.userData.shader = shader
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uTime;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        float sway = sin(uTime * 1.7 + instanceMatrix[3].x * 0.31 + instanceMatrix[3].z * 0.19);
        transformed.x += sway * 0.16 * uv.y;
        transformed.z += cos(uTime * 1.3 + instanceMatrix[3].z * 0.27) * 0.08 * uv.y;`,
      )
  }
  material.customProgramCacheKey = () => 'grass-wind'
  const mesh = new THREE.InstancedMesh(bladeGeometry(), material, count)
  const dummy = new THREE.Object3D()
  const palette = [0x2f9a44, 0x3cb85a, 0x57c96a, 0x248a62, 0x6ad36a]
  for (let i = 0; i < count; i += 1) {
    const spot = place(i)
    dummy.position.set(spot.x, spot.y, spot.z)
    dummy.rotation.set(0, spot.yaw, 0)
    dummy.scale.setScalar(spot.scale)
    dummy.updateMatrix()
    mesh.setMatrixAt(i, dummy.matrix)
    mesh.setColorAt(i, new THREE.Color(palette[i % palette.length]))
  }
  mesh.instanceMatrix.needsUpdate = true
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
  mesh.castShadow = true
  mesh.receiveShadow = true
  mesh.frustumCulled = false
  return { mesh, material }
}

export function tickGrass(material: THREE.MeshStandardMaterial, time: number): void {
  const shader = material.userData.shader as { uniforms: { uTime: { value: number } } } | undefined
  if (shader) shader.uniforms.uTime.value = time
}
