import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { buildTileBlueprint, resolveTileState, type MediumType } from '@lingyu/engine';
import { DIORAMA_H, DIORAMA_W, DioramaRenderer } from '../src/renderer/dioramaRenderer.ts';
import {
  landmarkStore,
  type DecodedLandmarkBitmap,
  type DecodedLandmarkPixel,
  type LandmarkRegistry,
} from '../src/renderer/landmarkLibrary.ts';

function isLuminous(r: number, g: number, b: number): boolean {
  const maxC = Math.max(r, g, b);
  const minC = Math.min(r, g, b);
  const sat = maxC === 0 ? 0 : (maxC - minC) / maxC;
  return maxC >= 235 && sat >= 0.45 && (r >= 220 || b >= 220);
}

/** 极简零依赖 8-bit RGBA PNG 解码器（支持全部 PIL 输出的 stage_1..4.png） */
function decodePngRgba(filePath: string): { width: number; height: number; data: Uint8Array } {
  const buf = fs.readFileSync(filePath);
  let pos = 8;
  let width = 0;
  let height = 0;
  let colorType = 6;
  const idatChunks: Buffer[] = [];
  while (pos < buf.length) {
    const len = buf.readUInt32BE(pos);
    const type = buf.toString('ascii', pos + 4, pos + 8);
    const chunk = buf.subarray(pos + 8, pos + 8 + len);
    if (type === 'IHDR') {
      width = chunk.readUInt32BE(0);
      height = chunk.readUInt32BE(4);
      colorType = chunk[9] ?? 6;
    } else if (type === 'IDAT') {
      idatChunks.push(chunk);
    } else if (type === 'IEND') {
      break;
    }
    pos += 12 + len;
  }
  const raw = zlib.inflateSync(Buffer.concat(idatChunks));
  const bpp = colorType === 6 ? 4 : 3;
  const stride = width * bpp;
  const out = new Uint8Array(width * height * 4);
  const prev = new Uint8Array(stride);
  const curr = new Uint8Array(stride);
  let inIdx = 0;
  for (let y = 0; y < height; y++) {
    const filter = raw[inIdx++]!;
    for (let i = 0; i < stride; i++) {
      const x = raw[inIdx++]!;
      const a = i >= bpp ? curr[i - bpp]! : 0;
      const b = prev[i]!;
      const c = i >= bpp ? prev[i - bpp]! : 0;
      let val = x;
      if (filter === 1) val = (x + a) & 255;
      else if (filter === 2) val = (x + b) & 255;
      else if (filter === 3) val = (x + ((a + b) >> 1)) & 255;
      else if (filter === 4) {
        const p = a + b - c;
        const pa = Math.abs(p - a);
        const pb = Math.abs(p - b);
        const pc = Math.abs(p - c);
        const pr = pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
        val = (x + pr) & 255;
      }
      curr[i] = val;
    }
    for (let x = 0; x < width; x++) {
      const dst = (y * width + x) * 4;
      if (bpp === 4) {
        out[dst] = curr[x * 4]!;
        out[dst + 1] = curr[x * 4 + 1]!;
        out[dst + 2] = curr[x * 4 + 2]!;
        out[dst + 3] = curr[x * 4 + 3]!;
      } else {
        out[dst] = curr[x * 3]!;
        out[dst + 1] = curr[x * 3 + 1]!;
        out[dst + 2] = curr[x * 3 + 2]!;
        out[dst + 3] = 255;
      }
    }
    prev.set(curr);
  }
  return { width, height, data: out };
}

function buildDecodedBitmap(filePath: string, src: string, anchorX: number, anchorY: number): DecodedLandmarkBitmap {
  const { width, height, data } = decodePngRgba(filePath);
  const pixels: DecodedLandmarkPixel[] = [];
  let maxAbsX = 0;
  let minDy = 0;
  let maxDy = 0;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = (y * width + x) * 4;
      const a = data[idx + 3] ?? 0;
      if (a < 140) continue;
      const r = data[idx] ?? 0;
      const g = data[idx + 1] ?? 0;
      const b = data[idx + 2] ?? 0;
      const dx = x - anchorX;
      const dy = y - anchorY;
      if (Math.abs(dx) > maxAbsX) maxAbsX = Math.abs(dx);
      if (dy < minDy) minDy = dy;
      if (dy > maxDy) maxDy = dy;
      pixels.push({ dx, dy, rgb: [r, g, b], emissive: isLuminous(r, g, b) });
    }
  }
  return {
    src,
    width,
    height,
    pixels,
    maxD: Math.max(12, maxAbsX),
    heightPx: Math.max(16, maxDy - minDy),
  };
}

function renderOne(
  medium: MediumType,
  tileSeed: string,
  landmarkId: string,
  stage: 1 | 2 | 3 | 4,
  timeSec = 3.2,
): Uint8ClampedArray {
  const renderer = new DioramaRenderer({ enableLandmarks: true });
  renderer.setShowGrid(false);
  renderer.setHideRobot(true);
  renderer.setLandmarkConfig(landmarkId, stage);
  const bp = buildTileBlueprint(tileSeed, medium);
  const st = resolveTileState(bp, 7_200_000, 15, 'noon');
  renderer.loadState(st);

  const imgData = {
    width: DIORAMA_W,
    height: DIORAMA_H,
    data: new Uint8ClampedArray(DIORAMA_W * DIORAMA_H * 4),
  } as ImageData;
  const fakeCtx = {
    putImageData: () => {},
  } as unknown as CanvasRenderingContext2D;

  // 跑 2 帧确保动态气泡/星轨/热气球全部就位
  renderer.renderFrame(fakeCtx, imgData, timeSec, 1, 'breezy', 1);
  renderer.renderFrame(fakeCtx, imgData, timeSec + 0.016, 1, 'breezy', 1);
  renderer.dispose();
  return imgData.data;
}

const publicRoot = path.resolve(import.meta.dirname, '../public');
const regPath = path.join(publicRoot, 'assets/landmarks/registry.json');
const reg = JSON.parse(fs.readFileSync(regPath, 'utf-8')) as LandmarkRegistry;
landmarkStore.hydrateRegistry(reg);

for (const lm of reg.landmarks) {
  for (const st of lm.stages) {
    const diskPath = path.join(publicRoot, st.src.replace(/^\//, ''));
    const bmp = buildDecodedBitmap(diskPath, st.src, lm.anchorX, lm.anchorY);
    landmarkStore.hydrateBitmap(st.src, lm.anchorX, lm.anchorY, bmp);
    for (const fSrc of st.frames ?? []) {
      const fPath = path.join(publicRoot, fSrc.replace(/^\//, ''));
      if (fs.existsSync(fPath)) {
        landmarkStore.hydrateBitmap(fSrc, lm.anchorX, lm.anchorY, buildDecodedBitmap(fPath, fSrc, lm.anchorX, lm.anchorY));
      }
    }
  }
  for (const prop of lm.scatterProps ?? []) {
    const diskPath = path.join(publicRoot, prop.src.replace(/^\//, ''));
    if (fs.existsSync(diskPath)) {
      const bmp = buildDecodedBitmap(diskPath, prop.src, prop.anchorX, prop.anchorY);
      landmarkStore.hydrateBitmap(prop.src, prop.anchorX, prop.anchorY, bmp);
    }
  }
}

const outDir = process.env.DIORAMA_AUDIT_OUT_DIR || '/tmp/lingyu-diorama-audit';
fs.mkdirSync(outDir, { recursive: true });

const filterIds = process.env.DIORAMA_AUDIT_IDS
  ? new Set(process.env.DIORAMA_AUDIT_IDS.split(',').map((s) => s.trim()).filter(Boolean))
  : null;
const targetLandmarks = filterIds ? reg.landmarks.filter((lm) => filterIds.has(lm.id)) : reg.landmarks;

// 1. 实机 2.5D 地皮落位渲染（Stage 4 成品）
const manifest: Array<{ file: string; group: string; medium: string; id: string; name: string; stage: number; seed: string }> = [];
for (let i = 0; i < targetLandmarks.length; i++) {
  const lm = targetLandmarks[i]!;
  const seed = `AUDIT-${lm.medium.toUpperCase()}-${lm.id}-S4`;
  const rgba = renderOne(lm.medium, seed, lm.id, 4, 2.8 + (i % 5) * 0.4);
  const file = `all128_${lm.medium}_${lm.id}.raw`;
  fs.writeFileSync(path.join(outDir, file), Buffer.from(rgba.buffer));
  manifest.push({ file, group: 'all128', medium: lm.medium, id: lm.id, name: lm.name, stage: 4, seed });
}

// 2. 重点 2.5D 重构特写检验（非定向过滤时执行）
const closeupIds = filterIds
  ? []
  : [
      'starlight-saltflat',
      'redrock-arch',
      'amber-leviathan',
      'cactus-bloom-valley',
      'terraced-rice-mill',
      'leviathan-coral-reef',
    ];
for (const lid of closeupIds) {
  const lm = reg.landmarks.find((x) => x.id === lid);
  if (!lm) continue;
  const seed = `CLOSEUP-${lm.medium.toUpperCase()}-${lid}`;
  const rgba = renderOne(lm.medium, seed, lid, 4, 3.0);
  const file = `closeup_${lid}.raw`;
  fs.writeFileSync(path.join(outDir, file), Buffer.from(rgba.buffer));
  manifest.push({ file, group: 'closeup', medium: lm.medium, id: lid, name: lm.name, stage: 4, seed });
}

fs.writeFileSync(path.join(outDir, 'manifest.json'), JSON.stringify({ width: DIORAMA_W, height: DIORAMA_H, items: manifest }, null, 2));
console.log(`Rendered ${manifest.length} real 2.5D diorama frames (${DIORAMA_W}x${DIORAMA_H}) -> ${outDir}`);
