import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  clearRobotBound,
  INITIAL_ROBOT_BINDING_STATE,
  isRobotBound,
  markRobotBound,
  reduceRobotBindingState,
  ROBOT_BOUND_STORAGE_KEY,
  type StorageLike,
} from '../src/lib/robotBinding.ts';

function createMemoryStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => {
      map.set(key, value);
    },
    removeItem: (key) => {
      map.delete(key);
    },
  };
}

test('robotBinding 持久化：标记已绑定后老用户跳过，并支持按账号作用域读写与重置', () => {
  const storage = createMemoryStorage();
  assert.equal(isRobotBound(storage, 'default'), false);

  markRobotBound(storage, 'acc-a');
  assert.equal(storage.getItem(ROBOT_BOUND_STORAGE_KEY), '1');
  assert.equal(isRobotBound(storage, 'acc-a'), true);

  clearRobotBound(storage, 'acc-a');
  assert.equal(isRobotBound(storage, 'acc-a'), false);
});

test('reduceRobotBindingState：有历史记录时进入零号回忆星确认，无历史记录时直接 ready 去寻星', () => {
  // 分支 A：有前 12 天历史记录 → 收入零号回忆星 → ready
  let s = INITIAL_ROBOT_BINDING_STATE;
  s = reduceRobotBindingState(s, { type: 'confirm' });
  assert.equal(s.step, 'scanning');

  s = reduceRobotBindingState(s, {
    type: 'scan-done',
    offer: {
      eligible: true,
      pastDays: 12,
      totalTokens: 1_500_000,
      earliestDate: '2026-12-01',
      latestDate: '2026-12-27',
    },
  });
  assert.equal(s.step, 'memory-offer');
  assert.equal(s.offer?.pastDays, 12);

  s = reduceRobotBindingState(s, { type: 'memory-forged' });
  assert.equal(s.step, 'ready');
  assert.equal(s.forgedMemory, true);

  // 分支 B：有历史记录但选择暂不使用 → ready
  let s2 = reduceRobotBindingState(INITIAL_ROBOT_BINDING_STATE, { type: 'confirm' });
  s2 = reduceRobotBindingState(s2, {
    type: 'scan-done',
    offer: { eligible: true, pastDays: 5, totalTokens: 320_000, earliestDate: null, latestDate: null },
  });
  s2 = reduceRobotBindingState(s2, { type: 'memory-skipped' });
  assert.equal(s2.step, 'ready');
  assert.equal(s2.forgedMemory, false);

  // 分支 C：无历史记录 → 直接 ready 去寻星
  let s3 = reduceRobotBindingState(INITIAL_ROBOT_BINDING_STATE, { type: 'confirm' });
  s3 = reduceRobotBindingState(s3, { type: 'scan-done', offer: null });
  assert.equal(s3.step, 'ready');
});

test('无框小机器人绑定、全屏巡航寻星、瘦身个人信息页与无框宇宙切换防回归', () => {
  const bindingSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/RobotBindingStage.tsx'),
    'utf8',
  );
  assert.ok(bindingSrc.includes('#13192b'));
  assert.ok(bindingSrc.includes('欢迎来到灵屿，我是你的绑定小机器人。'));
  assert.ok(bindingSrc.includes('确认并绑定'));
  assert.ok(bindingSrc.includes('收入零号回忆星'));
  assert.ok(bindingSrc.includes('暂不使用，从今天开始'));
  assert.ok(bindingSrc.includes('出发去寻星'));
  // 绝不允许绑定完成后自动跳走
  assert.equal(bindingSrc.includes('autoAdvanceTimerRef'), false);

  const adoptionSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/PlanetAdoptionModal.tsx'),
    'utf8',
  );
  assert.ok(adoptionSrc.includes('#13192b'));
  // 星球滚动巡航 2.6s + 三星锁紧 1.2s + 利落定格 0.6s（总时长 4400ms）
  assert.ok(adoptionSrc.includes('4400'));
  assert.ok(adoptionSrc.includes('3/3 TARGETS LOCKED'));
  assert.ok(adoptionSrc.includes('就选这颗 · 开启星球'));
  // 起名表单直接位于右上角概况小卡片内，底部不再有独立命名栏
  const cardStart = adoptionSrc.indexOf('data-testid="adoption-detail-card"');
  const cardEnd = adoptionSrc.indexOf('</aside>', cardStart);
  const nameBarIdx = adoptionSrc.indexOf('data-testid="adoption-name-bar"');
  assert.ok(cardStart > 0 && nameBarIdx > cardStart && nameBarIdx < cardEnd);
  // 彻底移除旧版 OBS-64 黑框与 SLOT 卡片
  assert.equal(adoptionSrc.includes('OBS-64'), false);
  assert.equal(adoptionSrc.includes('SLOT 01'), false);

  const profileSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/ProfileView.tsx'),
    'utf8',
  );
  // 瘦身校验：不再内嵌 AI 用量看板与个人星系回顾
  assert.equal(profileSrc.includes('UsageDashboardModal'), false);
  assert.equal(profileSrc.includes('个人星系与回顾'), false);
  assert.ok(profileSrc.includes('账号与小机器人绑定'));
  assert.ok(profileSrc.includes('偏好与关于'));

  const studioSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/LingyuStudio.tsx'),
    'utf8',
  );
  // 默认首页为「我的星球」('planet')
  assert.ok(studioSrc.includes("useState<'planet' | 'tile' | 'profile' | 'galaxy'>('planet')"));
  // 无框纯宇宙模式切换与 localStorage 持久化
  assert.ok(studioSrc.includes('lingyu-planet-frameless'));
  assert.ok(studioSrc.includes('无框宇宙'));
  assert.ok(studioSrc.includes('主机边框'));
  // 顶栏 3 板块按顺序出现：我的星球 → 经营地皮 → 个人信息
  const idxPlanet = studioSrc.indexOf('data-testid="nav-tab-planet"');
  const idxTile = studioSrc.indexOf('data-testid="nav-tab-tile"');
  const idxProfile = studioSrc.indexOf('data-testid="nav-tab-profile"');
  assert.ok(idxPlanet > 0 && idxTile > idxPlanet && idxProfile > idxTile);
});
