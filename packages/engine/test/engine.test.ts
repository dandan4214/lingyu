import test from 'node:test';
import assert from 'node:assert/strict';
import {
  aggregateHourlyBuckets,
  buildSharedPlanetUrl,
  buildTileBlueprint,
  computeRichness,
  decodeSharedPlanet,
  encodeSharedPlanet,
  findNearestTile,
  generateAdoptionCandidates,
  generatePlanet,
  generatePlanetEpilogue,
  getEraForDay,
  getSandOasisLayout,
  getTierForTokens,
  HOURLY_HARD_CAP,
  inferAmbienceFromHours,
  PLANET_ARCHETYPES,
  resolveDirectionalNeighbors,
  resolveTileState,
  sandOasisNormDist,
  TILES_PER_PLANET,
  warpedFbm2,
} from '../src/index.ts';

test('7 级对数档位与 6M 顶满线标定正确', () => {
  assert.equal(getTierForTokens(0).code, 'L0');
  assert.equal(getTierForTokens(999).code, 'L0');
  assert.equal(computeRichness(999), 0);

  assert.equal(getTierForTokens(1_000).code, 'L1');
  assert.equal(getTierForTokens(10_000).code, 'L2');
  assert.equal(getTierForTokens(50_000).code, 'L3');
  assert.equal(getTierForTokens(200_000).code, 'L4');

  // 用户实测 Codex 中位数 1.03M 应落入 L5 盛景，R ≈ 0.798
  assert.equal(getTierForTokens(1_030_000).code, 'L5');
  const rMedian = computeRichness(1_030_000);
  assert.ok(rMedian > 0.79 && rMedian < 0.81, `unexpected median R: ${rMedian}`);

  assert.equal(getTierForTokens(2_000_000).code, 'L6');
  assert.equal(getTierForTokens(6_000_000).code, 'L7');
  assert.equal(computeRichness(6_000_000), 1);
  // 超过 6M 后收益封顶为 1.0
  assert.equal(computeRichness(50_000_000), 1);
  assert.equal(getTierForTokens(50_000_000).code, 'L7');
});

test('小时防刷硬截断与作息重心氛围推导正确', () => {
  const total = aggregateHourlyBuckets([
    { hour: 10, tokens: 500_000 },
    { hour: 23, tokens: 99_000_000 }, // 超过单小时 20M 硬截断
  ]);
  assert.equal(total, 500_000 + HOURLY_HARD_CAP);

  assert.equal(
    inferAmbienceFromHours([
      { hour: 22, tokens: 300_000 },
      { hour: 1, tokens: 400_000 },
      { hour: 14, tokens: 100_000 },
    ]),
    'night',
  );
  assert.equal(inferAmbienceFromHours([{ hour: 8, tokens: 20_000 }]), 'morning');
  assert.equal(inferAmbienceFromHours([{ hour: 18, tokens: 20_000 }]), 'dusk');
  assert.equal(getEraForDay(1), 'wilderness');
  assert.equal(getEraForDay(12), 'settlement');
  assert.equal(getEraForDay(20), 'town');
  assert.equal(getEraForDay(30), 'starlight_era');
});

test('星球生成完全确定性且 30 块 Voronoi 结构合法', () => {
  const p1 = generatePlanet('anon-user-01:1:salt');
  const p2 = generatePlanet('anon-user-01:1:salt');
  assert.deepEqual(p1, p2);
  assert.equal(p1.tiles.length, TILES_PER_PLANET);

  // revealOrder 必须是 0..29 的完整排列
  const orders = p1.tiles.map((t) => t.revealOrder).sort((a, b) => a - b);
  assert.deepEqual(
    orders,
    Array.from({ length: TILES_PER_PLANET }, (_, i) => i),
  );

  // 每块地皮中心必须是单位向量且 Voronoi 最近点命中自身
  for (const tile of p1.tiles) {
    const len = Math.hypot(tile.center.x, tile.center.y, tile.center.z);
    assert.ok(Math.abs(len - 1) < 1e-6);
    const hit = findNearestTile(p1.tiles, tile.center);
    assert.equal(hit.index, tile.index);
    assert.ok(hit.edgeGap > 0);
  }
});

test('核心不变量：L1 → L7 生长过程中已出现元素位置与物种严格锁定、尺寸单调递增', () => {
  const bp = buildTileBlueprint('LY-2026-A7/T12', 'land');
  const steps = [2_000, 20_000, 100_000, 400_000, 1_200_000, 3_500_000, 8_000_000];
  let prevMap = new Map<number, { u: number; v: number; species: string; subSeed: number; currentSize: number }>();

  for (const tokens of steps) {
    const st = resolveTileState(bp, tokens, 15, 'noon');
    assert.equal(st.isLit, true);
    const curMap = new Map(st.activeSlots.map((s) => [s.id, s]));

    // 上一步解锁的所有槽位必须继续存在，且坐标/物种/子种子纹丝不动，尺寸只增不减
    for (const [id, prev] of prevMap) {
      const cur = curMap.get(id);
      assert.ok(cur, `slot ${id} disappeared at tokens=${tokens}`);
      assert.equal(cur.u, prev.u);
      assert.equal(cur.v, prev.v);
      assert.equal(cur.species, prev.species);
      assert.equal(cur.subSeed, prev.subSeed);
      assert.ok(cur.currentSize >= prev.currentSize, `slot ${id} shrank from ${prev.currentSize} to ${cur.currentSize}`);
    }
    prevMap = curMap;
  }
  const full = resolveTileState(bp, 6_000_000, 30, 'night');
  assert.ok(full.activeSlots.length >= bp.slots.length);
  assert.equal(full.hasShootingStar, true);
});

test('纯水域严格禁止生成任何树、荷叶或房子，并支持巨型乌贼/蓝鲸彩蛋与水下剖面', () => {
  const forbiddenInOcean = new Set([
    'oak', 'sakura', 'maple', 'pine', 'willow', 'palm', 'floatBonsai', 'ancient',
    'lily', 'lilySmall', 'cabin', 'raftHouse', 'waterPavilion', 'teahouse',
  ]);
  for (let i = 0; i < 100; i++) {
    const bp = buildTileBlueprint(`WATER-CHECK-${i}`, 'water');
    for (const sl of bp.slots) {
      assert.ok(!forbiddenInOcean.has(sl.species), `water tile unexpectedly generated: ${sl.species}`);
    }
    assert.ok(['giantSquid', 'giantWhale'].includes(bp.surpriseSpecies));
  }
  const bp = buildTileBlueprint('WATER-SUBSURFACE', 'water');
  const low = resolveTileState(bp, 15_000, 5, 'noon');
  const high = resolveTileState(bp, 6_500_000, 28, 'dusk', { forceEasterEgg: true });
  assert.ok(high.subsurface.fishCount > low.subsurface.fishCount);
  assert.ok(high.subsurface.jellyfishCount > 0);
  assert.equal(low.subsurface.hasSunkenShip, false);
  assert.equal(high.subsurface.hasSunkenShip, true);
  assert.ok(high.hiddenDiscovery !== null);
});

test('各介质严格隔离违和元素，且稀有彩蛋绝不与原生池重复', () => {
  for (const m of ['lava', 'sand', 'swamp', 'ice', 'starlight'] as const) {
    const bp = buildTileBlueprint(`ISO-${m}`, m);
    const nativeSpecies = new Set(bp.slots.map((s) => s.species));
    assert.ok(!nativeSpecies.has(bp.surpriseSpecies), `${m} easter egg ${bp.surpriseSpecies} duplicated in native slots`);
    for (const sl of bp.slots) {
      assert.notEqual(sl.species, 'lighthouse', `${m} should not contain lighthouse`);
      if (m === 'lava') {
        assert.ok(!['fireMaple', 'oak', 'sakura', 'pine'].includes(sl.species), `lava should not contain tree: ${sl.species}`);
      }
    }
  }
  const coastBp = buildTileBlueprint('COAST-ONLY-PALM', 'coast');
  for (const sl of coastBp.slots) {
    assert.ok(!['sakura', 'willow'].includes(sl.species), `coast should not contain ${sl.species}`);
  }
});

test('流沙随机绿洲位置形态多样化、严格禁区避让与岩浆域扭曲噪声输出合法', () => {
  const kinds = new Set<string>();
  for (let i = 0; i < 24; i++) {
    const seed = `SAND-RAND-${i}`;
    const oasis = getSandOasisLayout(seed);
    kinds.add(oasis.kind);
    const sandBp = buildTileBlueprint(seed, 'sand');
    // 所有非点缀物件必须严格避开该地皮真实的随机绿洲水域
    for (const sl of sandBp.slots) {
      if (sl.role !== 'tuft') {
        assert.ok(sandOasisNormDist(oasis, sl.u, sl.v, 0.02) >= 1.0, `sand slot ${sl.species} overlaps oasis on ${seed}`);
      }
    }
  }
  assert.ok(kinds.size >= 3, `expected diverse oasis archetypes, got ${[...kinds].join(',')}`);

  const sandBp = buildTileBlueprint('SAND-01', 'sand');
  const sLow = resolveTileState(sandBp, 30_000, 3, 'noon');
  const sHigh = resolveTileState(sandBp, 3_000_000, 22, 'noon');
  assert.equal(sLow.hasOasis, false);
  assert.equal(sHigh.hasOasis, true);
  assert.equal(sHigh.subsurface.hasFossilSkeleton, true);
  assert.ok(sHigh.subsurface.aquiferLevel > sLow.subsurface.aquiferLevel);

  const w = warpedFbm2(1.5, 2.3, 42);
  assert.ok(Number.isFinite(w) && w >= 0 && w <= 1);
});

test('generatePlanetEpilogue：30 天封存结语与培育期结语确定性生成且包含关键统计', () => {
  const sealed = generatePlanetEpilogue({
    planetNumber: 2,
    planetSeed: 'EPILOGUE-SEED-02',
    planetName: '沧海星环 #2',
    theme: 'archipelago',
    dominantAmbience: 'night',
    litDays: 30,
    totalTokens: 12_500_000,
    peakDayTokens: 980_000,
    mediumCounts: { water: 12, coast: 10, land: 8 },
  });
  assert.ok(sealed.headline.includes('「'));
  assert.ok(sealed.body.includes('30'));
  assert.ok(sealed.body.includes('12.50M'));
  assert.ok(sealed.signature.includes('30/30 DAYS SEALED'));

  const growing = generatePlanetEpilogue({
    planetNumber: 1,
    planetSeed: 'EPILOGUE-SEED-01',
    planetName: '生机翠陆 #1',
    theme: 'terran',
    dominantAmbience: 'morning',
    litDays: 7,
    totalTokens: 320_000,
  });
  assert.ok(growing.body.includes('7/30'));
  assert.ok(growing.signature.includes('7/30 DAYS LIT'));
});

test('shareCodec：URL 编码与解码纯前端只读 3D 星球，支持完整还原与畸形输入容错', () => {
  const url = buildSharedPlanetUrl(
    {
      ownerName: '星主Leo',
      planetNumber: 1,
      planetSeed: 'LY-2026-SHARE',
      themeOverride: 'astral_sea',
      totalTokens: 2_340_000,
      peakDayTokens: 1_200_000,
      dominantAmbience: 'night',
      hasManualEntries: false,
      tiles: [
        { tileIndex: 0, tokens: 120_000, ambience: 'morning', landmarkId: 'great-pyramid' },
        { tileIndex: 5, tokens: 1_200_000, ambience: 'night', landmarkId: 'starlight-whale', easterEggUnlocked: true },
      ],
    },
    'https://lingyu.dandantv.site',
  );
  assert.ok(url.startsWith('https://lingyu.dandantv.site/share#p='));
  assert.ok(url.length < 400, `expected compact share URL, got ${url.length} chars`);

  const decoded = decodeSharedPlanet(url);
  assert.ok(decoded);
  assert.equal(decoded.ownerName, '星主Leo');
  assert.equal(decoded.planetNumber, 1);
  assert.equal(decoded.planetSeed, 'LY-2026-SHARE');
  assert.equal(decoded.themeOverride, 'astral_sea');
  assert.equal(decoded.dominantAmbience, 'night');
  assert.equal(decoded.tiles.length, 2);
  assert.equal(decoded.tiles[0]!.landmarkId, 'great-pyramid');
  assert.equal(decoded.tiles[1]!.easterEggUnlocked, true);

  // 直接传入裸编码串也可解码；非法输入返回 null 不抛错
  const rawToken = encodeSharedPlanet(decoded);
  assert.equal(decodeSharedPlanet(rawToken)?.planetSeed, 'LY-2026-SHARE');
  assert.equal(decodeSharedPlanet(''), null);
  assert.equal(decodeSharedPlanet('#p=not-valid-base64!!!'), null);
});

test('v6：星体形态扩容、环绕物种类随机分布、每日一句话卡片总结与自定义星名编解码', () => {
  const shapes = new Set<string>();
  const orbitKinds = new Set<string>();
  const rings = new Set<string>();
  for (let i = 0; i < 60; i++) {
    const p = generatePlanet(`V6-SHAPE-SEED-${i}`);
    shapes.add(p.shape);
    rings.add(p.ring);
    for (const m of p.moons) {
      if (m.kind) orbitKinds.add(m.kind);
    }
  }
  assert.ok(shapes.has('crystal_poly') || shapes.has('terrace_belt'), `expected new planet shapes, got ${[...shapes].join(',')}`);
  assert.ok(rings.has('cloud_ribbon'), `expected cloud_ribbon ring, got ${[...rings].join(',')}`);
  assert.ok(orbitKinds.size >= 5, `expected diverse orbit sprite kinds, got ${[...orbitKinds].join(',')}`);

  const epi = generatePlanetEpilogue({
    planetNumber: 1,
    planetSeed: 'V6-NOTE-SEED',
    planetName: '微光之屿',
    theme: 'astral_sea',
    dominantAmbience: 'night',
    litDays: 5,
    totalTokens: 1_800_000,
    dailyNotes: [
      { logicalDate: '2026-12-20', note: '重构了 3D 星球像素渲染管线，加上了星环投影', tokens: 600_000 },
      { logicalDate: '2026-12-21', note: '排查并修复了移动端分享卡片布局 bug', tokens: 500_000 },
      { logicalDate: '2026-12-22', note: '完善像素界面和环绕物动画，跑通全量测试', tokens: 700_000 },
    ],
  });
  assert.ok(epi.notesSummary);
  assert.equal(epi.notesSummary!.noteCount, 3);
  assert.ok(epi.notesSummary!.focusTags.length >= 2);
  assert.ok(epi.body.includes('共写下 3 天小记'));

  const encoded = encodeSharedPlanet({
    planetNumber: 1,
    planetSeed: 'V6-NOTE-SEED',
    planetName: '微光之屿',
    notesSummary: epi.notesSummary!.summaryLine,
    totalTokens: 1_800_000,
    dominantAmbience: 'night',
    tiles: [{ tileIndex: 0, tokens: 600_000, ambience: 'night' }],
  });
  const dec = decodeSharedPlanet(encoded);
  assert.equal(dec?.planetName, '微光之屿');
  assert.equal(dec?.notesSummary, epi.notesSummary!.summaryLine);
});

test('8×8 = 64 种主次地貌星球生态种类完整、命名唯一且真实驱动 30 块地皮', () => {
  const banned = ['秘境', '圣境', '圣丘', '圣坛', '穹顶', '苍穹', '星辉', '矩阵', '赋能', '沉浸', '水化', '冰雪大世界', '佛怒', '奇观'];
  assert.equal(PLANET_ARCHETYPES.length, 64);
  for (const a of PLANET_ARCHETYPES) {
    assert.ok(a.label.trim().length >= 3 && a.label.trim().length <= 4, `unexpected archetype length: ${a.label}`);
    for (const bad of banned) {
      assert.ok(!a.label.includes(bad), `archetype ${a.id} contains banned word ${bad}: ${a.label}`);
    }
  }
  const uniqueNames = new Set(PLANET_ARCHETYPES.map((a) => a.label));
  assert.equal(uniqueNames.size, 64);

  const pure = generatePlanet('TEST-PURE-SAND', { archetypeId: 'sand_x_sand' });
  assert.equal(pure.archetype.label, '金沙星');
  assert.ok(pure.tiles.every((t) => t.medium === 'sand'));

  const dual = generatePlanet('TEST-DUAL-SAND-STAR', { archetypeId: 'sand_x_starlight' });
  assert.equal(dual.archetype.label, '星沙原');
  const media = new Set(dual.tiles.map((t) => t.medium));
  assert.ok(media.has('sand') && media.has('starlight'));
  assert.equal(media.size, 2);
});

test('v6.2 shareCodec：hideMetrics 隐私模式编解码与旧版无 hm 字段链接向后兼容', () => {
  // 1. 开启隐私模式编码 -> 解码 hideMetrics 必须为 true
  const privateUrl = buildSharedPlanetUrl(
    {
      planetNumber: 2,
      planetSeed: 'LY-PRIV-01',
      planetName: '静谧星湾',
      totalTokens: 5_200_000,
      dominantAmbience: 'night',
      hideMetrics: true,
      tiles: [{ tileIndex: 0, tokens: 2_600_000, ambience: 'night' }],
    },
    'https://lingyu.dandantv.site',
  );
  const decodedPrivate = decodeSharedPlanet(privateUrl);
  assert.ok(decodedPrivate);
  assert.equal(decodedPrivate.hideMetrics, true);
  assert.equal(decodedPrivate.planetName, '静谧星湾');

  // 2. 显式关闭隐私模式 -> 解码 hideMetrics 必须为 false
  const publicToken = encodeSharedPlanet({
    planetNumber: 2,
    planetSeed: 'LY-PRIV-01',
    totalTokens: 5_200_000,
    dominantAmbience: 'noon',
    hideMetrics: false,
    tiles: [{ tileIndex: 0, tokens: 120_000, ambience: 'noon' }],
  });
  const decodedPublic = decodeSharedPlanet(publicToken);
  assert.ok(decodedPublic);
  assert.equal(decodedPublic.hideMetrics, false);

  // 3. 向后兼容：构造不含 hm 字段的旧版 v1 wire JSON，解码时 hideMetrics 必须默认为 false
  const legacyWire = {
    v: 1,
    no: 1,
    s: 'LY-LEGACY-V1',
    t: 980_000,
    a: 1,
    d: [[0, 980_000, 1]],
  };
  const legacyToken = Buffer.from(JSON.stringify(legacyWire), 'utf8')
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
  const decodedLegacy = decodeSharedPlanet(`#p=${legacyToken}`);
  assert.ok(decodedLegacy);
  assert.equal(decodedLegacy.planetSeed, 'LY-LEGACY-V1');
  assert.equal(decodedLegacy.hideMetrics, false);
});

test('v6.2 阶段 B：generateAdoptionCandidates 确定性、形态/主地貌差异化与未体验地貌优先权重', () => {
  // 1. 确定性与 3 颗形态/主生态严格互异
  const first = generateAdoptionCandidates('LY-2026-ADOPT', 1);
  const second = generateAdoptionCandidates('LY-2026-ADOPT', 1);
  assert.deepEqual(first, second);
  assert.equal(first.length, 3);

  for (let i = 0; i < 20; i++) {
    const trio = generateAdoptionCandidates(`LY-2026-VAR-${i}`, i + 1);
    const shapes = new Set(trio.map((c) => c.planet.shape));
    const primaries = new Set(trio.map((c) => c.planet.archetype.primaryMedium));
    assert.equal(shapes.size, 3, `seed ${i} should have 3 distinct shapes`);
    assert.equal(primaries.size, 3, `seed ${i} should have 3 distinct primary media`);
    // 未传 seenMedia 时不误标未探索生态
    assert.ok(trio.every((c) => c.hasUnseenBiome === false));
  }

  // 2. 传入已体验地貌 seenMedia（已体验 5 种，剩余 lava / swamp / starlight 未体验）
  const seen5 = ['land', 'coast', 'water', 'sand', 'ice'] as const;
  const unseenExpected = new Set(['lava', 'swamp', 'starlight']);
  const prioritized = generateAdoptionCandidates('LY-2026-FRESH', 2, seen5);
  const prioritizedAgain = generateAdoptionCandidates('LY-2026-FRESH', 2, seen5);
  assert.deepEqual(prioritized, prioritizedAgain);

  const pickedPrimaries = prioritized.map((c) => c.planet.archetype.primaryMedium);
  assert.equal(new Set(pickedPrimaries).size, 3);
  assert.equal(new Set(prioritized.map((c) => c.planet.shape)).size, 3);
  // 3 颗候选星主地貌均应优先命中尚未体验的 3 种地貌，并标记未探索生态
  for (const cand of prioritized) {
    assert.ok(unseenExpected.has(cand.planet.archetype.primaryMedium), `expected unseen primary, got ${cand.planet.archetype.primaryMedium}`);
    assert.equal(cand.hasUnseenBiome, true);
    assert.ok(cand.unseenMedia.length >= 1);
  }

  // 3. 全部 8 种地貌均已体验时，按历史出现频次最少优先，且不再标记 hasUnseenBiome
  const allSeen = [
    ...Array(12).fill('land'),
    ...Array(12).fill('coast'),
    ...Array(12).fill('water'),
    ...Array(12).fill('sand'),
    ...Array(12).fill('ice'),
    'lava',
    'swamp',
    'starlight',
  ];
  const rareFirst = generateAdoptionCandidates('LY-2026-RARE', 4, allSeen);
  for (const cand of rareFirst) {
    assert.ok(unseenExpected.has(cand.planet.archetype.primaryMedium), `expected least-seen primary, got ${cand.planet.archetype.primaryMedium}`);
    assert.equal(cand.hasUnseenBiome, false);
  }
});

test('resolveDirectionalNeighbors：多颗随机星球 4 方向邻接图 100% 全连通（30/30 可达无死环）且互不重复', () => {
  const seeds = [
    'LY-2026-A7',
    'LY-2026-B1',
    'LY-2026-C9',
    'anon-user-01:1:salt',
    ...Array.from({ length: 26 }, (_, i) => `BFS-CONNECTIVITY-SEED-${i + 1}`),
  ];

  for (const seed of seeds) {
    const planet = generatePlanet(seed);
    const adj = new Map<number, number[]>();

    for (const tile of planet.tiles) {
      const neighbors = resolveDirectionalNeighbors(planet.tiles, tile.index);
      assert.equal(neighbors.length, 4, `seed=${seed} tile=${tile.index} should have 4 directional neighbors`);

      const dirs = new Set(neighbors.map((n) => n.direction));
      assert.equal(dirs.size, 4, `seed=${seed} tile=${tile.index} should cover all 4 directions`);

      const ids = neighbors.map((n) => n.index);
      assert.equal(new Set(ids).size, 4, `seed=${seed} tile=${tile.index} neighbors must be unique`);
      assert.ok(!ids.includes(tile.index), `seed=${seed} tile=${tile.index} must not include self`);
      adj.set(tile.index, ids);
    }

    // 从任意一块地皮出发沿 4 方向邻接图 BFS，必须能走遍全部 30 块地皮
    for (let start = 0; start < TILES_PER_PLANET; start++) {
      const visited = new Set<number>([start]);
      const queue = [start];
      while (queue.length > 0) {
        const cur = queue.shift()!;
        for (const next of adj.get(cur) ?? []) {
          if (!visited.has(next)) {
            visited.add(next);
            queue.push(next);
          }
        }
      }
      assert.equal(
        visited.size,
        TILES_PER_PLANET,
        `seed=${seed} from tile #${start + 1} only reached ${visited.size}/${TILES_PER_PLANET} tiles`,
      );
    }
  }
});


test('更换寻星批次可抽到其他地貌，每批三颗可重复验证，种子可完整分享', () => {
  const base = 'A'.repeat(48);
  const media = new Set<string>();
  const seeds = new Set<string>();
  for (let round = 1; round <= 12; round++) {
    const roundId = round.toString(16).padStart(16, '0');
    const trio = generateAdoptionCandidates(base, 1, [], roundId);
    assert.deepEqual(trio, generateAdoptionCandidates(base, 1, [], roundId));
    assert.equal(new Set(trio.map(({ planet }) => planet.archetype.primaryMedium)).size, 3);
    for (const { seed, planet } of trio) {
      assert.ok(seed.length <= 48);
      assert.ok(!seeds.has(seed));
      seeds.add(seed);
      media.add(planet.archetype.primaryMedium);
    }
  }
  assert.equal(media.size, 8);
});
