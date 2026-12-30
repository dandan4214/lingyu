import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  generatePlanet,
  MIN_ACTIVE_TOKENS,
} from '@lingyu/engine';
import {
  buildInitialDemoTileRecords,
  DEMO_OWN_PLANET_LIT_DAYS,
  DEMO_SINGLE_PLANET_LIT_DAYS,
  LAB_SANDBOX_DEFAULT_LIT_DAYS,
  pickDemoSurgeTargetIndex,
  resolveDemoCtaCapabilities,
  resolveSandboxTileEntries,
} from '../src/lib/demoPlanetState.ts';

test('默认公开示范星开局 30/30 全量点亮，全部落在自身地貌且具有可读成长层次', () => {
  const planet = generatePlanet('LY-2026-A7');
  const init = buildInitialDemoTileRecords(planet, {
    publicDemo: true,
    labMode: false,
    hasOwnDemoPlanet: false,
  });

  assert.equal(init.initialLitCount, DEMO_SINGLE_PLANET_LIT_DAYS);
  assert.equal(init.initialLitCount, 30);
  assert.equal(init.records.length, 30);

  const entries = resolveSandboxTileEntries(planet, init.records, {
    publicDemo: true,
    labMode: false,
    litCount: init.initialLitCount,
    demoTileNotes: {},
  });

  assert.equal(entries.length, 30);
  assert.equal(entries.filter((e) => e.lit).length, 30);

  const tiers = new Set<string>();
  const media = new Set<string>();
  for (let i = 0; i < 30; i += 1) {
    const entry = entries[i]!;
    const expectedMeta = planet.tiles[i]!;
    assert.equal(entry.lit, true);
    assert.equal(entry.st.isLit, true);
    assert.ok(entry.st.tokens >= MIN_ACTIVE_TOKENS, `tile #${i + 1} tokens should be >= 1000`);
    assert.equal(entry.st.tokens, init.records[i]!.tokens);
    assert.equal(entry.st.medium, expectedMeta.medium, `tile #${i + 1} biome must stay isolated`);
    assert.notEqual(entry.st.tier.code, 'L0');
    tiers.add(entry.st.tier.code);
    media.add(entry.st.medium);
  }

  // 允许可读层次，不强制所有地块同一档位
  assert.ok(tiers.size >= 3, `expected at least 3 growth tiers across 30 tiles, got ${[...tiers].join(',')}`);
  assert.ok(media.size >= 2, `expected multi-biome demo planet, got ${[...media].join(',')}`);
});

test('公开 Demo 访客自己寻星（hasOwnDemoPlanet）开局 0/30 且全部 0 Token 未点亮，单块模拟成长不连带点亮其他块', () => {
  const planet = generatePlanet('LY-OWN-TEST-99');
  const init = buildInitialDemoTileRecords(planet, {
    publicDemo: true,
    labMode: false,
    hasOwnDemoPlanet: true,
  });

  assert.equal(init.initialLitCount, DEMO_OWN_PLANET_LIT_DAYS);
  assert.equal(init.initialLitCount, 0);

  const initialEntries = resolveSandboxTileEntries(planet, init.records, {
    publicDemo: true,
    labMode: false,
    litCount: init.initialLitCount,
    demoTileNotes: {},
  });
  assert.equal(initialEntries.filter((e) => e.lit).length, 0);
  for (const entry of initialEntries) {
    assert.equal(entry.lit, false);
    assert.equal(entry.st.isLit, false);
    assert.equal(entry.st.tokens, 0);
    assert.equal(entry.st.tier.code, 'L0');
  }

  // 即使在 revealOrder 靠后的地块上执行显式「模拟成长」，也只点亮那 1 块，绝不连带点亮前面若干块
  const highRevealTile = planet.tiles.find((t) => t.revealOrder === 25) ?? planet.tiles[25]!;
  const targetIdx = pickDemoSurgeTargetIndex(planet, highRevealTile.index);
  assert.equal(targetIdx, highRevealTile.index);

  const nextRecords = init.records.map((rec, idx) =>
    idx === targetIdx ? { ...rec, tokens: 1_400_000 } : rec,
  );
  const afterSingleSurge = resolveSandboxTileEntries(planet, nextRecords, {
    publicDemo: true,
    labMode: false,
    litCount: 0,
    demoTileNotes: {},
  });

  assert.equal(afterSingleSurge.filter((e) => e.lit).length, 1);
  assert.equal(afterSingleSurge[targetIdx]!.lit, true);
  assert.equal(afterSingleSurge[targetIdx]!.st.tokens, 1_400_000);
  for (let i = 0; i < 30; i += 1) {
    if (i === targetIdx) continue;
    assert.equal(afterSingleSurge[i]!.lit, false);
    assert.equal(afterSingleSurge[i]!.st.tokens, 0);
  }
});

test('满星态示范星在当前地块演练 S1→S4 时，其余 29 块与 30/30 满星态保持完全稳定', () => {
  const planet = generatePlanet('LY-2026-A7');
  const init = buildInitialDemoTileRecords(planet, {
    publicDemo: true,
    labMode: false,
    hasOwnDemoPlanet: false,
  });
  const targetIdx = pickDemoSurgeTargetIndex(planet, 12);
  const before = resolveSandboxTileEntries(planet, init.records, {
    publicDemo: true,
    labMode: false,
    litCount: 30,
    demoTileNotes: {},
  });

  for (const stepTokens of [6_000, 160_000, 1_400_000, 6_000_000]) {
    const updatedRecords = init.records.map((rec, idx) =>
      idx === targetIdx ? { ...rec, tokens: stepTokens } : rec,
    );
    const entries = resolveSandboxTileEntries(planet, updatedRecords, {
      publicDemo: true,
      labMode: false,
      litCount: 30,
      demoTileNotes: {},
    });
    assert.equal(entries.filter((e) => e.lit).length, 30);
    assert.equal(entries[targetIdx]!.st.tokens, stepTokens);
    for (let i = 0; i < 30; i += 1) {
      if (i === targetIdx) continue;
      assert.equal(entries[i]!.st.tokens, before[i]!.st.tokens);
      assert.equal(entries[i]!.st.tier.code, before[i]!.st.tier.code);
    }
  }
});

test('Lab 沙盒仍独立保留按显式 litCount 控件预览 0..30 天的能力', () => {
  const planet = generatePlanet('LY-2026-A7');
  const init = buildInitialDemoTileRecords(planet, {
    publicDemo: false,
    labMode: true,
    hasOwnDemoPlanet: false,
  });
  assert.equal(init.initialLitCount, LAB_SANDBOX_DEFAULT_LIT_DAYS);

  const at10 = resolveSandboxTileEntries(planet, init.records, {
    publicDemo: false,
    labMode: true,
    litCount: 10,
    demoTileNotes: {},
  });
  assert.equal(at10.filter((e) => e.lit).length, 10);

  const at0 = resolveSandboxTileEntries(planet, init.records, {
    publicDemo: false,
    labMode: true,
    litCount: 0,
    demoTileNotes: {},
  });
  assert.equal(at0.filter((e) => e.lit).length, 0);
});

test('公开 Demo CTA 门控：有云端才展示注册与登录同步，无云端 Demo 不暴露不可用按钮', () => {
  assert.deepEqual(
    resolveDemoCtaCapabilities({
      publicDemo: true,
      labMode: false,
      hasCloudLogin: true,
      hasCloudRegister: true,
    }),
    {
      showRegisterCta: true,
      showLoginSync: true,
      showPlanetCodeBinding: true,
      showNoCloudNotice: false,
    },
  );

  assert.deepEqual(
    resolveDemoCtaCapabilities({
      publicDemo: true,
      labMode: false,
      hasCloudLogin: false,
      hasCloudRegister: false,
    }),
    {
      showRegisterCta: false,
      showLoginSync: false,
      showPlanetCodeBinding: false,
      showNoCloudNotice: true,
    },
  );

  assert.deepEqual(
    resolveDemoCtaCapabilities({
      publicDemo: false,
      labMode: false,
      hasCloudLogin: true,
      hasCloudRegister: true,
    }),
    {
      showRegisterCta: false,
      showLoginSync: false,
      showPlanetCodeBinding: false,
      showNoCloudNotice: false,
    },
  );
});

test('静态回归守卫：LingyuStudio 浏览/点击/跳转路径严禁隐式调用 setLitCount', () => {
  const studioSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/LingyuStudio.tsx'),
    'utf8',
  );

  // 1. openTile 不得包含 setLitCount
  const openTileMatch = studioSrc.match(/const openTile = \(idx: number\) => \{[\s\S]*?\n  \};/);
  assert.ok(openTileMatch, 'openTile definition should exist');
  assert.equal(openTileMatch![0].includes('setLitCount'), false, 'openTile must never implicitly call setLitCount');

  // 2. hopToNeighbor 不得包含 setLitCount
  const hopMatch = studioSrc.match(/const hopToNeighbor = \([\s\S]*?\n  \};/);
  assert.ok(hopMatch, 'hopToNeighbor definition should exist');
  assert.equal(hopMatch![0].includes('setLitCount'), false, 'hopToNeighbor must never implicitly call setLitCount');

  // 3. runTokenSurgeDemo 不得调用 setLitCount（单块成长只写目标地块的 tokens）
  const surgeMatch = studioSrc.match(/const runTokenSurgeDemo = \(\) => \{[\s\S]*?\n  \};/);
  assert.ok(surgeMatch, 'runTokenSurgeDemo definition should exist');
  assert.equal(surgeMatch![0].includes('setLitCount'), false, 'runTokenSurgeDemo must not bulk-mutate litCount');

  // 4. updateCurrentTile 仅允许在 labMode 下调用 setLitCount
  const updateTileMatch = studioSrc.match(/const updateCurrentTile = \([\s\S]*?\n  \};/);
  assert.ok(updateTileMatch, 'updateCurrentTile definition should exist');
  assert.ok(updateTileMatch![0].includes('labMode &&'), 'updateCurrentTile setLitCount must be gated by labMode');
});
