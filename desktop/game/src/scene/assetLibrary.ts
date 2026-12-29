import * as THREE from 'three'
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { HDRLoader } from 'three/examples/jsm/loaders/HDRLoader.js'
import { OBJLoader } from 'three/examples/jsm/loaders/OBJLoader.js'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js'

export interface TextureSet {
  map: THREE.Texture
  normalMap: THREE.Texture
  roughnessMap: THREE.Texture
  aoMap: THREE.Texture
}

export interface CharacterAsset {
  scene: THREE.Group
  animations: THREE.AnimationClip[]
}

export interface AssetLibrary {
  golfHdri: THREE.DataTexture
  derbyHdri: THREE.DataTexture
  textures: Record<string, TextureSet>
  models: Record<string, THREE.Object3D>
  characters: CharacterAsset[]
  seat: THREE.BufferGeometry
  crowds: THREE.BufferGeometry[]
}

let library: AssetLibrary | null = null

export function getLibrary(): AssetLibrary {
  if (!library) throw new Error('assets not loaded')
  return library
}

export function textureSet(name: string): TextureSet | undefined {
  return library?.textures[name]
}

const MODEL_URLS: Record<string, string> = {
  treeDefault: '/assets/models/nature/tree_default.glb',
  treeDetailed: '/assets/models/nature/tree_detailed.glb',
  treeOak: '/assets/models/nature/tree_oak.glb',
  treePineTall: '/assets/models/nature/tree_pineTallA.glb',
  treePineRound: '/assets/models/nature/tree_pineRoundA.glb',
  treePineSmall: '/assets/models/nature/tree_pineSmallA.glb',
  treeTall: '/assets/models/nature/tree_tall.glb',
  treeLarge: '/assets/models/suburban/tree-large.glb',
  bush: '/assets/models/nature/plant_bush.glb',
  bushLarge: '/assets/models/nature/plant_bushLarge.glb',
  grass: '/assets/models/nature/grass.glb',
  grassLarge: '/assets/models/nature/grass_large.glb',
  grassLeafs: '/assets/models/nature/grass_leafs.glb',
  flowerRed: '/assets/models/nature/flower_redA.glb',
  flowerPurple: '/assets/models/nature/flower_purpleA.glb',
  flowerYellow: '/assets/models/nature/flower_yellowA.glb',
  rockLarge: '/assets/models/nature/rock_largeA.glb',
  rockTall: '/assets/models/nature/rock_tallA.glb',
  rockSmall: '/assets/models/nature/rock_smallA.glb',
  stoneLarge: '/assets/models/nature/stone_largeA.glb',
  cliffLarge: '/assets/models/nature/cliff_large_rock.glb',
  cliffBlock: '/assets/models/nature/cliff_block_rock.glb',
  cliffTop: '/assets/models/nature/cliff_top_rock.glb',
  bridge: '/assets/models/nature/bridge_wood.glb',
  flag: '/assets/models/minigolf/flag-red.glb',
  club: '/assets/models/minigolf/club-red.glb',
  grandstand: '/assets/models/racing/grandStand.gltf',
  grandstandCovered: '/assets/models/racing/grandStandCovered.gltf',
  floodlight: '/assets/models/racing/lightColored.gltf',
  clubhouse: '/assets/models/suburban/building-type-a.glb',
  lodge: '/assets/models/suburban/building-type-e.glb',
  towerA: '/assets/models/commercial/building-skyscraper-a.glb',
  towerC: '/assets/models/commercial/building-skyscraper-c.glb',
  cityA: '/assets/models/commercial/building-a.glb',
  cityE: '/assets/models/commercial/building-e.glb',
  kart: '/assets/models/cars/kart-oobi.glb',
  arenaStairs: '/assets/models/arena/stairs.glb',
  arenaStairsCorner: '/assets/models/arena/stairs-corner.glb',
  arenaWall: '/assets/models/arena/wall.glb',
  arenaColumn: '/assets/models/arena/column.glb',
  arenaBanner: '/assets/models/arena/banner.glb',
  arenaBorder: '/assets/models/arena/border-straight.glb',
  cityB: '/assets/models/commercial/building-b.glb',
  cityC: '/assets/models/commercial/building-c.glb',
  cityD: '/assets/models/commercial/building-d.glb',
  cityF: '/assets/models/commercial/building-f.glb',
  cityG: '/assets/models/commercial/building-g.glb',
  cityH: '/assets/models/commercial/building-h.glb',
  cityJ: '/assets/models/commercial/building-j.glb',
  towerB: '/assets/models/commercial/building-skyscraper-b.glb',
  towerD: '/assets/models/commercial/building-skyscraper-d.glb',
  towerE: '/assets/models/commercial/building-skyscraper-e.glb',
}

const TEXTURE_IDS = [
  'grass001',
  'leafy_grass',
  'sparse_grass',
  'park_sand',
  'park_dirt',
  'clay_floor_001',
  'rock_face',
  'wood_planks',
  'roof_tiles_14',
] as const

function prep(texture: THREE.Texture, srgb: boolean): THREE.Texture {
  texture.wrapS = THREE.RepeatWrapping
  texture.wrapT = THREE.RepeatWrapping
  texture.anisotropy = 16
  texture.generateMipmaps = true
  texture.minFilter = THREE.LinearMipmapLinearFilter
  texture.magFilter = THREE.LinearFilter
  texture.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace
  texture.needsUpdate = true
  return texture
}

export async function loadAssets(onProgress: (ratio: number, label: string) => void): Promise<AssetLibrary> {
  const manager = new THREE.LoadingManager()
  const gltf = new GLTFLoader(manager)
  const fbx = new FBXLoader(manager)
  const tex = new THREE.TextureLoader(manager)
  const rgbe = new HDRLoader(manager)
  const obj = new OBJLoader(manager)
  manager.onProgress = (_url, loaded, total) => onProgress(total ? loaded / total : 0, 'Loading course assets')

  const models: Record<string, THREE.Object3D> = {}
  await Promise.all(Object.entries(MODEL_URLS).map(async ([key, url]) => {
    const loaded = await gltf.loadAsync(url)
    loaded.scene.traverse((child) => {
      if (child instanceof THREE.Mesh) {
        child.castShadow = true
        child.receiveShadow = true
        if (key.startsWith('grandstand') && child.material instanceof THREE.MeshStandardMaterial) {
          child.material.color.multiplyScalar(0.45)
          child.material.roughness = 0.72
        }
      }
    })
    models[key] = loaded.scene
  }))

  const characters: CharacterAsset[] = []
  for (const file of ['Casual_Male.fbx', 'Casual_Female.fbx', 'Casual2_Male.fbx', 'Casual3_Female.fbx']) {
    const scene = await fbx.loadAsync(`/assets/models/characters/${file}`)
    scene.traverse((child) => {
      if (child instanceof THREE.Mesh) {
        child.castShadow = true
        child.receiveShadow = true
      }
    })
    characters.push({ scene, animations: scene.animations })
  }

  const bench = await obj.loadAsync('/assets/models/furniture/bench.obj')
  bench.traverse((child) => {
    if (child instanceof THREE.Mesh) {
      child.castShadow = true
      child.receiveShadow = true
      child.material = new THREE.MeshStandardMaterial({ color: 0xc4a06a, roughness: 0.7 })
    }
  })
  models.bench = bench

  const textures: Record<string, TextureSet> = {}
  await Promise.all(TEXTURE_IDS.map(async (id) => {
    const base = `/assets/textures/${id}`
    const [map, normalMap, roughnessMap, aoMap] = await Promise.all([
      tex.loadAsync(`${base}/diff.jpg`),
      tex.loadAsync(`${base}/nor_gl.jpg`),
      tex.loadAsync(`${base}/rough.jpg`),
      tex.loadAsync(`${base}/ao.jpg`),
    ])
    textures[id] = {
      map: prep(map, true),
      normalMap: prep(normalMap, false),
      roughnessMap: prep(roughnessMap, false),
      aoMap: prep(aoMap, false),
    }
  }))

  const chair = await obj.loadAsync('/assets/models/furniture/chair.obj')
  const seatParts: THREE.BufferGeometry[] = []
  chair.updateMatrixWorld(true)
  chair.traverse((child) => {
    if (!(child instanceof THREE.Mesh)) return
    const geometry = child.geometry.clone()
    geometry.applyMatrix4(child.matrixWorld)
    seatParts.push(geometry)
  })
  const seat = mergeGeometries(seatParts, false)
  if (!seat) throw new Error('seat geometry failed to merge')
  seat.computeBoundingBox()
  const seatSize = seat.boundingBox!.getSize(new THREE.Vector3())
  seat.scale(0.52 / Math.max(seatSize.y, 0.001), 0.52 / Math.max(seatSize.y, 0.001), 0.52 / Math.max(seatSize.y, 0.001))
  seat.computeBoundingBox()
  seat.translate(0, -seat.boundingBox!.min.y, 0)

  const crowds = characters.map((character) => bakeCrowd(character))

  const golfHdri = await rgbe.loadAsync('/assets/hdri/sunny_clouds_2k.hdr')
  const derbyHdri = await rgbe.loadAsync('/assets/hdri/sunny_clouds_2k.hdr')
  golfHdri.mapping = THREE.EquirectangularReflectionMapping
  derbyHdri.mapping = THREE.EquirectangularReflectionMapping

  library = { golfHdri, derbyHdri, textures, models, characters, seat, crowds }
  onProgress(1, 'Ready')
  return library
}

export function cloneModel(key: string): THREE.Object3D {
  return getLibrary().models[key].clone(true)
}

export function placeModel(
  key: string,
  height: number,
  position: THREE.Vector3,
  yaw = 0,
): THREE.Object3D {
  const object = cloneModel(key)
  const box = new THREE.Box3().setFromObject(object)
  const size = box.getSize(new THREE.Vector3())
  const scale = height / Math.max(size.y, 0.001)
  object.scale.multiplyScalar(scale)
  object.rotation.y = yaw
  object.position.copy(position)
  const grounded = new THREE.Box3().setFromObject(object)
  object.position.y += position.y - grounded.min.y
  return object
}

function bakeCrowd(character: CharacterAsset): THREE.BufferGeometry {
  const root = SkeletonUtils.clone(character.scene)
  const mixer = new THREE.AnimationMixer(root)
  const clip = character.animations.find((item) => /sit|idle/i.test(item.name)) ?? character.animations[0]
  if (clip) mixer.clipAction(clip).play()
  mixer.update(0.35)
  root.updateMatrixWorld(true)
  const parts: THREE.BufferGeometry[] = []
  root.traverse((child) => {
    if (!(child instanceof THREE.SkinnedMesh)) return
    child.skeleton.update()
    const geometry = child.geometry.clone()
    const position = geometry.getAttribute('position')
    const vertex = new THREE.Vector3()
    for (let i = 0; i < position.count; i += 1) {
      vertex.fromBufferAttribute(position, i)
      child.applyBoneTransform(i, vertex)
      vertex.applyMatrix4(child.matrixWorld)
      position.setXYZ(i, vertex.x, vertex.y, vertex.z)
    }
    geometry.deleteAttribute('skinIndex')
    geometry.deleteAttribute('skinWeight')
    parts.push(geometry)
  })
  const merged = mergeGeometries(parts, false)
  if (!merged) throw new Error('crowd geometry failed to merge')
  merged.computeBoundingBox()
  const size = merged.boundingBox!.getSize(new THREE.Vector3())
  const scale = 1.55 / Math.max(size.y, 0.001)
  merged.scale(scale, scale, scale)
  merged.computeBoundingBox()
  const center = merged.boundingBox!.getCenter(new THREE.Vector3())
  merged.translate(-center.x, -merged.boundingBox!.min.y, -center.z)
  merged.computeVertexNormals()
  return merged
}

export function cloneCharacter(index: number): { root: THREE.Object3D; mixer: THREE.AnimationMixer; clips: THREE.AnimationClip[] } {
  const source = getLibrary().characters[index % getLibrary().characters.length]
  const root = SkeletonUtils.clone(source.scene)
  root.updateMatrixWorld(true)
  const box = new THREE.Box3().setFromObject(root)
  const size = box.getSize(new THREE.Vector3())
  root.scale.multiplyScalar(2.6 / Math.max(size.y, 0.001))
  root.traverse((child) => {
    if (child instanceof THREE.Mesh) {
      child.frustumCulled = false
      child.castShadow = true
      child.receiveShadow = true
    }
  })
  const mixer = new THREE.AnimationMixer(root)
  return { root, mixer, clips: source.animations }
}

export function applyHdri(renderer: THREE.WebGLRenderer, scene: THREE.Scene, hdri: THREE.DataTexture): void {
  const pmrem = new THREE.PMREMGenerator(renderer)
  const env = pmrem.fromEquirectangular(hdri).texture
  scene.environment = env
  scene.background = hdri
  scene.environmentIntensity = 1.05
  scene.backgroundIntensity = 1.18
  pmrem.dispose()
}
