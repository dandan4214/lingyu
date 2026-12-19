import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { buildTileBlueprint, resolveTileState, type MediumType } from '@lingyu/engine';
import { MEDIUM_REGISTRY, AMBIENCE_REGISTRY, mix, type RGB } from '../src/renderer/palettes.ts';
import { buildSpriteFromSlot } from '../src/renderer/sprites.ts';
import { buildPlanetMiniatureSprite } from '../src/renderer/dioramaRenderer.ts';
import { getVoxelArchetype, selectVoxelArchetype } from '../src/renderer/planetVoxels.ts';
import {
  buildLandmarkPixelSprite,
  findLandmarkByIdOrAlias,
  pickLandmarkStage,
  selectLandmarkForTile,
  type LandmarkRegistry,
} from '../src/renderer/landmarkLibrary.ts';

test('MEDIUM_REGISTRY 完整覆盖全部 8 种介质', () => {
  const keys = Object.keys(MEDIUM_REGISTRY).sort();
  assert.deepEqual(keys, ['coast', 'ice', 'land', 'lava', 'sand', 'starlight', 'swamp', 'water']);
  for (const k of keys) {
    const cfg = MEDIUM_REGISTRY[k as keyof typeof MEDIUM_REGISTRY];
    assert.ok(cfg.subsurfaceLabel.length > 0);
  }
});

test('AMBIENCE_REGISTRY 完整覆盖 4 种时段氛围', () => {
  assert.deepEqual(Object.keys(AMBIENCE_REGISTRY).sort(), ['dusk', 'morning', 'night', 'noon']);
  assert.equal(AMBIENCE_REGISTRY.night.isDark, true);
  assert.equal(AMBIENCE_REGISTRY.noon.isDark, false);
});

test('buildSpriteFromSlot：8 种介质全量物种与等距建筑调色板绝不越界（零 undefined）', () => {
  const ambTone = (c: RGB): RGB => mix(c, [255, 240, 220], 0.1);
  const allMedia: MediumType[] = ['land', 'coast', 'water', 'lava', 'sand', 'swamp', 'ice', 'starlight'];
  for (const m of allMedia) {
    for (let s = 0; s < 5; s++) {
      const bp = buildTileBlueprint(`SPRITE-SMOKE-${m}-${s}`, m);
      const st = resolveTileState(bp, 8_000_000, 15, 'noon', { forceEasterEgg: true });
      for (const slot of st.activeSlots) {
        const sp = buildSpriteFromSlot(slot, 160, 120, 1, ambTone);
        assert.ok(sp.n > 0, `物种 ${slot.species} 应生成有效像素`);
      }
    }
  }
  const sampleSlot = resolveTileState(buildTileBlueprint('SPRITE-BASE', 'land'), 8_000_000, 15, 'noon').activeSlots[0]!;
  for (const species of ['pyramid', 'desertPalace', 'sandCastle', 'sandstoneArch', 'teahouse', 'pagoda', 'beachHut', 'stiltHouse', 'igloo']) {
    const sp = buildSpriteFromSlot({ ...sampleSlot, species }, 160, 120, 1, ambTone);
    assert.ok(sp.n > 0, `建筑 ${species} 应生成有效像素`);
  }
});

test('LandmarkAssetLibrary：全 8 大地貌 136 套奇观注册表、4 阶成长、语义别名与严格跨地貌隔离', () => {
  const publicRoot = path.resolve(import.meta.dirname, '../public');
  const regPath = path.join(publicRoot, 'assets/landmarks/registry.json');
  assert.ok(fs.existsSync(regPath), 'registry.json 应存在');
  const reg = JSON.parse(fs.readFileSync(regPath, 'utf-8')) as LandmarkRegistry;
  assert.ok(reg.landmarks.length >= 136, `应包含全部 8 大地貌至少 136 套奇观，实际 ${reg.landmarks.length}`);

  const expectedMin: Record<MediumType, number> = {
    sand: 17,
    water: 17,
    coast: 17,
    land: 17,
    lava: 17,
    swamp: 17,
    ice: 17,
    starlight: 17,
  };
  for (const [m, minCount] of Object.entries(expectedMin) as [MediumType, number][]) {
    const list = reg.landmarks.filter((l) => l.medium === m);
    assert.ok(list.length >= minCount, `地貌 ${m} 应至少包含 ${minCount} 套奇观，实际 ${list.length}`);
  }

  for (const lm of reg.landmarks) {
    assert.equal(lm.stages.length, 4, `${lm.id} 应具备 4 个成长阶段`);
    for (const st of lm.stages) {
      const diskPath = path.join(publicRoot, st.src.replace(/^\//, ''));
      assert.ok(fs.existsSync(diskPath), `缺失奇观阶段贴图: ${diskPath}`);
      for (const fsrc of st.frames ?? []) {
        const framePath = path.join(publicRoot, fsrc.replace(/^\//, ''));
        assert.ok(fs.existsSync(framePath), `缺失奇观原生动画帧贴图: ${framePath}`);
      }
    }
    for (const prop of lm.scatterProps ?? []) {
      const propPath = path.join(publicRoot, prop.src.replace(/^\//, ''));
      assert.ok(fs.existsSync(propPath), `缺失奇观随机散件贴图: ${propPath}`);
    }
    if (lm.medium === 'water') {
      assert.ok(
        lm.waterLayer === 'submerged' || lm.waterLayer === 'half_submerged' || lm.waterLayer === 'surface',
        `纯水域奇观 ${lm.id} 应明确声明 waterLayer`,
      );
    }
    assert.equal(pickLandmarkStage(lm, 0.05).stage, 1);
    assert.equal(pickLandmarkStage(lm, 0.4).stage, 2);
    assert.equal(pickLandmarkStage(lm, 0.7).stage, 3);
    assert.equal(pickLandmarkStage(lm, 0.95).stage, 4);
    assert.equal(pickLandmarkStage(lm, 0.1, 4).stage, 4);
  }

  const pickedSand = selectLandmarkForTile(reg, 'sand', 'TILE-DESERT-01', 'auto');
  const pickedIce = selectLandmarkForTile(reg, 'ice', 'TILE-ICE-01', 'auto');
  assert.ok(pickedSand && pickedSand.medium === 'sand');
  assert.ok(pickedIce && pickedIce.medium === 'ice');
  assert.equal(selectLandmarkForTile(reg, 'sand', 'TILE-DESERT-01', 'none'), null);
  // 严格跨地貌隔离：任何地貌奇观绝不能穿帮出现在其他介质上！
  assert.equal(selectLandmarkForTile(reg, 'ice', 'TILE-ICE-01', pickedSand!.id), null);
  assert.equal(selectLandmarkForTile(reg, 'water', 'TILE-WATER-01', pickedSand!.id), null);
  assert.equal(selectLandmarkForTile(reg, 'sand', 'TILE-SAND-01', pickedIce!.id), null);

  // 语义别名解析（历史命名漂移 ID 与语义 ID 互通）
  const sphinxByAlias = findLandmarkByIdOrAlias(reg, 'golden-sphinx');
  assert.equal(sphinxByAlias?.id, 'starlight-saltflat');
  assert.equal(selectLandmarkForTile(reg, 'sand', 'TILE-DESERT-01', 'golden-sphinx')?.id, 'starlight-saltflat');
  assert.equal(selectLandmarkForTile(reg, 'lava', 'TILE-LAVA-01', 'dragonfly-lava-pool')?.id, 'desert-hotspring');
  // 跨地貌别名同样严格隔离
  assert.equal(selectLandmarkForTile(reg, 'sand', 'TILE-DESERT-01', 'dragonfly-lava-pool'), null);

  // 持久化 persistedId 优先级：即使池子扩容或顺序打乱，已锁定奇观永远不变
  const reversedReg: LandmarkRegistry = { version: reg.version, landmarks: [...reg.landmarks].reverse() };
  const hrwOriginal = selectLandmarkForTile(reg, 'land', 'TILE-HRW-ORDER', 'auto');
  const hrwReversed = selectLandmarkForTile(reversedReg, 'land', 'TILE-HRW-ORDER', 'auto');
  assert.equal(hrwOriginal?.id, hrwReversed?.id, 'HRW 哈希结果应与 registry 顺序完全无关');

  const persistedLock = selectLandmarkForTile(reversedReg, 'sand', 'TILE-LOCK-01', 'auto', {
    persistedId: 'great-pyramid',
  });
  assert.equal(persistedLock?.id, 'great-pyramid');

  // excludeIds 保底去重：排除当前默认选中项后应抽到同地貌其他奇观
  const deduped = selectLandmarkForTile(reg, 'land', 'TILE-HRW-ORDER', 'auto', {
    excludeIds: new Set([hrwOriginal!.id]),
  });
  assert.ok(deduped && deduped.medium === 'land' && deduped.id !== hrwOriginal!.id);

  const ambTone = (c: RGB): RGB => mix(c, [255, 240, 220], 0.1);
  const sprite = buildLandmarkPixelSprite(
    pickedSand!,
    pickedSand!.stages[2]!,
    {
      src: pickedSand!.stages[2]!.src,
      width: 100,
      height: 100,
      maxD: 30,
      heightPx: 60,
      pixels: [
        { dx: 0, dy: -10, rgb: [232, 196, 134], emissive: false },
        { dx: 1, dy: -20, rgb: [255, 246, 194], emissive: true },
      ],
    },
    198,
    160,
    1.0,
    ambTone,
  );
  assert.equal(sprite.kind, 'building');
  assert.equal(sprite.n, 2);
  assert.equal(sprite.lightOn, true);

  // 3D 星球「小王子式」小巧立体奇观微缩精灵验收：尺寸克制（<=26px）、底部中心锚定、保留自发光像素
  const mini = buildPlanetMiniatureSprite(
    {
      src: pickedSand!.stages[3]!.src,
      width: 120,
      height: 120,
      maxD: 50,
      heightPx: 90,
      pixels: [
        { dx: -20, dy: -40, rgb: [255, 220, 120], emissive: true },
        { dx: 0, dy: -20, rgb: [240, 200, 120], emissive: false },
        { dx: 20, dy: 0, rgb: [180, 140, 90], emissive: false },
      ],
    },
    0.9,
  );
  assert.ok(mini && mini.width <= 26 && mini.height <= 26, '微缩立体奇观精灵尺寸应小巧克制');
  assert.equal(mini.anchorY, mini.height - 1, '微缩立体奇观精灵应锚定在底部贴合球面');
  assert.ok(mini.emissive.some((e) => e === 1), '微缩立体奇观应保留自发光像素');

  // Three.js 真 3D 像素体素奇观库验收：全 8 地貌与语义映射均生成有效 3D 体素方块
  for (const m of ['land', 'sand', 'coast', 'water', 'lava', 'ice', 'swamp', 'starlight'] as MediumType[]) {
    const arch = selectVoxelArchetype(m, `VOXEL-TEST-${m}`);
    const blocks = getVoxelArchetype(arch);
    assert.ok(blocks.length >= 10, `地貌 ${m} 体素原型 ${arch} 应包含足够立体体素块`);
  }
  assert.equal(selectVoxelArchetype('sand', 'X', 'great-pyramid'), 'sand_pyramid');
  assert.equal(selectVoxelArchetype('water', 'X', 'giant-pearl-clam-palace'), 'water_pearl');
  assert.equal(selectVoxelArchetype('starlight', 'X', 'stardust-music-box-stage'), 'starlight_musicbox');
});
