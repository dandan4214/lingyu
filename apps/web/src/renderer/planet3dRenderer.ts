'use client';

import * as THREE from 'three';
import {
  clamp,
  computeRichness,
  findNearestTile,
  hashString,
  valueNoise2,
  warpedFbm2,
  type PlanetConfig,
} from '@lingyu/engine';
import { hex, MEDIUM_REGISTRY, mix, type RGB } from './palettes';
import { PLANET_H, PLANET_W, type PlanetTileRuntime } from './planetRenderer';
import { getVoxelArchetype, selectVoxelArchetype } from './planetVoxels';

const SPHERE_RADIUS = 1.0;
const TEX_W = 512;
const TEX_H = 256;

export interface Planet3DRenderOptions {
  planet: PlanetConfig;
  runtimeTiles: ReadonlyArray<PlanetTileRuntime>;
  rotY: number;
  rotX: number;
  hoverTile: number;
  selectedTile: number;
  darkBg: boolean;
  time: number;
  transparentBg?: boolean;
}

/**
 * Three.js 真 3D 像素体素星球渲染器：
 * - 锁死 360×360 低分辨率整数像素缓冲（antialias: false + CSS pixelated），保持纯正像素风；
 * - 30 块 Voronoi 地貌贴图实时烘焙到真 3D 球面；
 * - 全 8 地貌微缩奇观以真实 3D 体素方块（InstancedMesh，仅 2 次 Draw Call）沿球面法线垂直种植；
 * - 支持 360° 任意角度自由旋转：正面俯视屋顶/树冠，转至边缘自然露出立体侧面与探出星空的尖顶，零变形！
 */
export class Planet3DRenderer {
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private planetGroup: THREE.Group;
  private sphereMesh: THREE.Mesh;
  private sphereMat: THREE.MeshLambertMaterial;
  private sphereTex: THREE.CanvasTexture;
  private texCanvas: HTMLCanvasElement;
  private texCtx: CanvasRenderingContext2D;

  private voxelLitMesh: THREE.InstancedMesh | null = null;
  private voxelGlowMesh: THREE.InstancedMesh | null = null;
  private voxelGeo: THREE.BoxGeometry;
  private voxelLitMat: THREE.MeshLambertMaterial;
  private voxelGlowMat: THREE.MeshBasicMaterial;

  private moonsGroup: THREE.Group;
  private ringsGroup: THREE.Group;
  private starsMesh: THREE.Points | null = null;
  private raycaster = new THREE.Raycaster();

  private lastTexKey = '';
  private lastVoxelKey = '';
  private lastMoonSeed = '';
  private lastPlanet: PlanetConfig | null = null;
  private disposed = false;

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      alpha: true,
      antialias: false,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: true, // 支持 ShareCardModal 一键高清截图合成海报
    });
    this.renderer.setPixelRatio(1);
    this.renderer.setSize(PLANET_W, PLANET_H, false);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(34, PLANET_W / PLANET_H, 0.1, 30);
    this.camera.position.set(0, 0, 4.75);

    // Helianthus 经典 10-11 点钟左上主阳光 + 柔和冷蓝靛暗面环境光
    const sun = new THREE.DirectionalLight(0xfff5e4, 1.45);
    sun.position.set(-4.5, 4.2, 4.8);
    this.scene.add(sun);

    const hemi = new THREE.HemisphereLight(0xdbeafe, 0x1e254d, 0.72);
    this.scene.add(hemi);

    const rimLight = new THREE.DirectionalLight(0x88ccff, 0.45);
    rimLight.position.set(4.0, -2.0, -3.5);
    this.scene.add(rimLight);

    this.planetGroup = new THREE.Group();
    this.scene.add(this.planetGroup);

    // 球面 Voronoi 像素纹理画布
    this.texCanvas = document.createElement('canvas');
    this.texCanvas.width = TEX_W;
    this.texCanvas.height = TEX_H;
    this.texCtx = this.texCanvas.getContext('2d')!;
    this.sphereTex = new THREE.CanvasTexture(this.texCanvas);
    this.sphereTex.magFilter = THREE.NearestFilter;
    this.sphereTex.minFilter = THREE.NearestFilter;
    this.sphereTex.colorSpace = THREE.SRGBColorSpace;

    const sphereGeo = new THREE.SphereGeometry(SPHERE_RADIUS, 48, 32);
    this.sphereMat = new THREE.MeshLambertMaterial({ map: this.sphereTex });
    this.sphereMesh = new THREE.Mesh(sphereGeo, this.sphereMat);
    this.planetGroup.add(this.sphereMesh);

    this.voxelGeo = new THREE.BoxGeometry(1, 1, 1);
    this.voxelLitMat = new THREE.MeshLambertMaterial({ color: 0xffffff });
    this.voxelGlowMat = new THREE.MeshBasicMaterial({ color: 0xffffff });

    this.moonsGroup = new THREE.Group();
    this.scene.add(this.moonsGroup);

    this.ringsGroup = new THREE.Group();
    this.scene.add(this.ringsGroup);

    // 星空微像素点背景（仅暗背景模式可见）
    const starPositions = new Float32Array(120 * 3);
    for (let i = 0; i < 120; i++) {
      const x = (valueNoise2(i, 1, 7) - 0.5) * 6.5;
      const y = (valueNoise2(i, 2, 13) - 0.5) * 6.5;
      const z = -2.5 - valueNoise2(i, 3, 29) * 3.0;
      starPositions[i * 3] = x;
      starPositions[i * 3 + 1] = y;
      starPositions[i * 3 + 2] = z;
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
    const starMat = new THREE.PointsMaterial({ color: 0xe6f0ff, size: 0.032, sizeAttenuation: true });
    this.starsMesh = new THREE.Points(starGeo, starMat);
    this.scene.add(this.starsMesh);
  }

  private bakePlanetTexture(
    planet: PlanetConfig,
    runtimeTiles: ReadonlyArray<PlanetTileRuntime>,
    hoverTile: number,
    selectedTile: number,
  ): void {
    const img = this.texCtx.createImageData(TEX_W, TEX_H);
    const data = img.data;

    for (let py = 0; py < TEX_H; py++) {
      // Three.js SphereGeometry UV: py=0 对应北极 (y=+1), py=TEX_H-1 对应南极 (y=-1)
      const v = (py + 0.5) / TEX_H;
      const phi = v * Math.PI;
      const sinPhi = Math.sin(phi);
      const y = Math.cos(phi);
      for (let px = 0; px < TEX_W; px++) {
        const u = (px + 0.5) / TEX_W;
        // Three.js SphereGeometry: u=0 -> -X, u=0.25 -> +Z, u=0.5 -> +X, u=0.75 -> -Z
        const theta = u * Math.PI * 2;
        const x = -Math.cos(theta) * sinPhi;
        const z = Math.sin(theta) * sinPhi;

        const { index: bestI, edgeGap } = findNearestTile(planet.tiles, { x, y, z });
        const meta = planet.tiles[bestI]!;
        const rt = runtimeTiles[bestI];
        const lit = Boolean(rt?.lit);
        const mReg = MEDIUM_REGISTRY[meta.medium];
        const topA = hex(mReg.top[0]);
        const topB = hex(mReg.top[1]);
        const topC = hex(mReg.top[2]);
        const n = valueNoise2(px * 0.45, py * 0.45, hashString(meta.seed));

        let col: RGB;
        if (!lit) {
          col = mix(hex(mReg.sleep), topA, 0.16 + n * 0.1);
        } else if (meta.medium === 'lava') {
          const lv = warpedFbm2(x * 3.8, y * 3.8 + z * 2.1, planet.noiseSeed);
          col = lv > 0.63 ? hex('#ffe480') : lv > 0.55 ? hex('#f06424') : lv > 0.48 ? hex('#8f2318') : hex('#2c242b');
        } else if (meta.medium === 'coast') {
          col = n > 0.54 ? topC : n > 0.42 ? topB : topA;
        } else {
          col = n > 0.66 ? topB : n < 0.28 ? topC : topA;
        }

        // 柔和的 Voronoi 板块边界线 & 悬停/选中高亮
        if (edgeGap < 0.016) {
          if (bestI === selectedTile) {
            col = mix(col, [255, 232, 130], 0.72);
          } else if (bestI === hoverTile) {
            col = mix(col, [160, 240, 255], 0.72);
          } else {
            col = mix(col, [24, 30, 44], lit ? 0.22 : 0.35);
          }
        } else if (bestI === hoverTile) {
          col = mix(col, [220, 248, 255], 0.14);
        }

        const di = (py * TEX_W + px) * 4;
        data[di] = Math.round(clamp(col[0], 0, 255));
        data[di + 1] = Math.round(clamp(col[1], 0, 255));
        data[di + 2] = Math.round(clamp(col[2], 0, 255));
        data[di + 3] = 255;
      }
    }

    this.texCtx.putImageData(img, 0, 0);
    this.sphereTex.needsUpdate = true;
  }

  private rebuildVoxels(planet: PlanetConfig, runtimeTiles: ReadonlyArray<PlanetTileRuntime>): void {
    if (this.voxelLitMesh) {
      this.planetGroup.remove(this.voxelLitMesh);
      this.voxelLitMesh.dispose();
      this.voxelLitMesh = null;
    }
    if (this.voxelGlowMesh) {
      this.planetGroup.remove(this.voxelGlowMesh);
      this.voxelGlowMesh.dispose();
      this.voxelGlowMesh = null;
    }

    const litInstances: Array<{ mat: THREE.Matrix4; col: THREE.Color }> = [];
    const glowInstances: Array<{ mat: THREE.Matrix4; col: THREE.Color }> = [];

    const upVec = new THREE.Vector3(0, 1, 0);
    const scaleY = planet.shape === 'oblate' ? 0.88 : 1.0;
    const dummy = new THREE.Object3D();
    const localPos = new THREE.Vector3();
    const tileQuat = new THREE.Quaternion();
    const yawQuat = new THREE.Quaternion();
    const normal = new THREE.Vector3();
    const anchor = new THREE.Vector3();

    for (let i = 0; i < planet.tiles.length; i++) {
      const rt = runtimeTiles[i];
      if (!rt || !rt.lit) continue;
      const meta = planet.tiles[i]!;
      const rv = computeRichness(rt.tokens);
      const archetype = selectVoxelArchetype(meta.medium, meta.seed, rt.landmarkId ?? null);
      const blocks = getVoxelArchetype(archetype);

      // 球面真实 3D 坐标与法线（兼容扁球）
      anchor.set(meta.center.x * SPHERE_RADIUS, meta.center.y * SPHERE_RADIUS * scaleY, meta.center.z * SPHERE_RADIUS);
      normal.set(meta.center.x, meta.center.y / scaleY, meta.center.z).normalize();

      // 让体素模型 100% 垂直于该地皮球面法线向外生长！
      tileQuat.setFromUnitVectors(upVec, normal);
      const yaw = ((hashString(meta.seed) % 360) * Math.PI) / 180;
      yawQuat.setFromAxisAngle(upVec, yaw);
      tileQuat.multiply(yawQuat);

      // 小巧精致的体素方块尺寸（成长阶段越高越壮观，单块约 0.028..0.038 球半径）
      const vSize = 0.026 + clamp(rv, 0, 1) * 0.012;

      for (const blk of blocks) {
        // 底座略微嵌入球面半格，确保绝不浮空
        localPos.set(blk.x * vSize, (blk.y + 0.25) * vSize, blk.z * vSize).applyQuaternion(tileQuat);
        dummy.position.copy(anchor).add(localPos);
        dummy.quaternion.copy(tileQuat);
        dummy.scale.setScalar(vSize * 1.02);
        dummy.updateMatrix();
        const entry = { mat: dummy.matrix.clone(), col: new THREE.Color(blk.color) };
        if (blk.emissive) {
          glowInstances.push(entry);
        } else {
          litInstances.push(entry);
        }
      }
    }

    if (litInstances.length > 0) {
      const mesh = new THREE.InstancedMesh(this.voxelGeo, this.voxelLitMat, litInstances.length);
      for (let i = 0; i < litInstances.length; i++) {
        mesh.setMatrixAt(i, litInstances[i]!.mat);
        mesh.setColorAt(i, litInstances[i]!.col);
      }
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      this.voxelLitMesh = mesh;
      this.planetGroup.add(mesh);
    }

    if (glowInstances.length > 0) {
      const mesh = new THREE.InstancedMesh(this.voxelGeo, this.voxelGlowMat, glowInstances.length);
      for (let i = 0; i < glowInstances.length; i++) {
        mesh.setMatrixAt(i, glowInstances[i]!.mat);
        mesh.setColorAt(i, glowInstances[i]!.col);
      }
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      this.voxelGlowMesh = mesh;
      this.planetGroup.add(mesh);
    }
  }

  private rebuildOrbitals(planet: PlanetConfig): void {
    while (this.moonsGroup.children.length > 0) {
      const child = this.moonsGroup.children.pop()!;
      this.moonsGroup.remove(child);
    }
    while (this.ringsGroup.children.length > 0) {
      const child = this.ringsGroup.children.pop()!;
      this.ringsGroup.remove(child);
    }

    // 环绕卫星（微缩像素球体）
    for (const m of planet.moons) {
      const r = Math.max(0.055, (m.radius / 64) * 1.3);
      const geo = m.isStation ? new THREE.BoxGeometry(r * 2.4, r * 0.6, r * 1.0) : new THREE.SphereGeometry(r, 10, 8);
      const mat = new THREE.MeshLambertMaterial({ color: m.colorHex });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.userData = { moon: m };
      this.moonsGroup.add(mesh);
    }

    // 轻盈星环 / 戴森轨道丝带
    const ringCount = planet.ring ? 2 : 1;
    for (let i = 0; i < ringCount; i++) {
      const ringR = 1.38 + i * 0.18;
      const geo = new THREE.RingGeometry(ringR, ringR + 0.012, 64);
      const mat = new THREE.MeshBasicMaterial({
        color: i === 0 ? 0xf6d365 : 0x7ec8e8,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.36,
      });
      const ring = new THREE.Mesh(geo, mat);
      ring.rotation.x = Math.PI / 2 + (i === 0 ? 0.32 : -0.28);
      ring.rotation.y = i * 0.7;
      this.ringsGroup.add(ring);
    }
  }

  public renderFrame(opts: Planet3DRenderOptions): void {
    if (this.disposed) return;
    const { planet, runtimeTiles, rotY, rotX, hoverTile, selectedTile, darkBg, time, transparentBg = false } = opts;
    this.lastPlanet = planet;

    // 背景模式：桌宠全透明 / 深夜星空 / 日间浅灰
    if (transparentBg) {
      this.renderer.setClearColor(0x000000, 0);
    } else {
      this.renderer.setClearColor(darkBg ? 0x141414 : 0xf4f4f5, 1);
    }
    if (this.starsMesh) {
      this.starsMesh.visible = darkBg && !transparentBg;
    }

    // 扁球形变同步
    const scaleY = planet.shape === 'oblate' ? 0.88 : 1.0;
    this.sphereMesh.scale.set(1, scaleY, 1);

    // 按需重建 Voronoi 球面纹理
    const litSig = runtimeTiles.map((r) => (r.lit ? `${Math.floor(r.tokens / 10000)}:${r.landmarkId ?? ''}` : '0')).join('|');
    const texKey = `${planet.seed}:${planet.theme}:${hoverTile}:${selectedTile}:${litSig}`;
    if (texKey !== this.lastTexKey) {
      this.lastTexKey = texKey;
      this.bakePlanetTexture(planet, runtimeTiles, hoverTile, selectedTile);
    }

    // 按需重建 3D 体素奇观 InstancedMesh
    const voxelKey = `${planet.seed}:${planet.shape}:${litSig}`;
    if (voxelKey !== this.lastVoxelKey) {
      this.lastVoxelKey = voxelKey;
      this.rebuildVoxels(planet, runtimeTiles);
    }

    // 按需重建卫星与星环
    const moonSeed = `${planet.seed}:${Boolean(planet.ring)}`;
    if (moonSeed !== this.lastMoonSeed) {
      this.lastMoonSeed = moonSeed;
      this.rebuildOrbitals(planet);
    }

    // 同步 360° 自由旋转（旋转顺序 'XYZ' 与原 computeAlignAngles 严格对应）
    this.planetGroup.rotation.order = 'XYZ';
    this.planetGroup.rotation.set(rotX, rotY, 0);

    // 卫星公转动画
    for (const child of this.moonsGroup.children) {
      const m = child.userData.moon as PlanetConfig['moons'][number] | undefined;
      if (!m) continue;
      const a = time * m.speed + m.phase;
      const dist = (m.distance / 64) * 1.12;
      child.position.set(Math.cos(a) * dist, Math.sin(a) * dist * m.tilt * 0.45, Math.sin(a) * dist);
      child.rotation.y = a;
    }

    // 星环缓慢流转
    this.ringsGroup.rotation.y = time * 0.08;

    this.renderer.render(this.scene, this.camera);
  }

  /**
   * 3D 射线检测：将画布像素坐标 (px, py) 精准映射到对应的 Voronoi 地皮编号 (0..29)
   */
  public hitTest(px: number, py: number): number {
    if (this.disposed || !this.lastPlanet) return -1;
    const ndcX = (px / PLANET_W) * 2 - 1;
    const ndcY = -(py / PLANET_H) * 2 + 1;
    this.raycaster.setFromCamera(new THREE.Vector2(ndcX, ndcY), this.camera);
    const hits = this.raycaster.intersectObject(this.sphereMesh, false);
    if (hits.length === 0) return -1;
    const localPt = this.planetGroup.worldToLocal(hits[0]!.point.clone()).normalize();
    return findNearestTile(this.lastPlanet.tiles, { x: localPt.x, y: localPt.y, z: localPt.z }).index;
  }

  public dispose(): void {
    this.disposed = true;
    this.voxelLitMesh?.dispose();
    this.voxelGlowMesh?.dispose();
    this.voxelGeo.dispose();
    this.voxelLitMat.dispose();
    this.voxelGlowMat.dispose();
    this.sphereMesh.geometry.dispose();
    this.sphereMat.dispose();
    this.sphereTex.dispose();
    this.renderer.dispose();
  }
}
