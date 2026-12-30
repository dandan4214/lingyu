import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  clearRobotBound,
  ENABLED_TOOLS_STORAGE_KEY,
  INITIAL_ROBOT_BINDING_STATE,
  isRobotBindingDeferred,
  isRobotBound,
  loadEnabledTools,
  markRobotBindingDeferred,
  markRobotBound,
  reduceRobotBindingState,
  ROBOT_BOUND_STORAGE_KEY,
  saveEnabledTools,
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

test('robotBinding 持久化：已绑定标志按账号作用域严格隔离且勾选工具名单 lingyu-enabled-tools 读写正常', () => {
  const storage = createMemoryStorage();
  assert.equal(isRobotBound(storage, 'default'), false);

  markRobotBound(storage, 'acc-a');
  assert.equal(storage.getItem(ROBOT_BOUND_STORAGE_KEY), null);
  assert.equal(isRobotBound(storage, 'acc-a'), true);
  assert.equal(isRobotBound(storage, 'acc-b'), false);

  markRobotBound(storage, 'default');
  assert.equal(storage.getItem(ROBOT_BOUND_STORAGE_KEY), '1');
  assert.equal(isRobotBound(storage, 'default'), true);

  saveEnabledTools(storage, ['claude-code', 'codex', 'claude-code']);
  assert.equal(storage.getItem(ENABLED_TOOLS_STORAGE_KEY), '["claude-code","codex"]');
  assert.deepEqual(loadEnabledTools(storage), ['claude-code', 'codex']);

  clearRobotBound(storage, 'acc-a');
  assert.equal(isRobotBound(storage, 'acc-a'), false);
});

test('reduceRobotBindingState：扫描后进入 tools-confirm 亮出具体工具名单与勾选，再按历史记录流转', () => {
  // 分支 A：发现 3 款工具 + 12 天历史记录 → 取消勾选 1 款 → 确认绑定 → 收入零号回忆星 → ready
  let s = INITIAL_ROBOT_BINDING_STATE;
  s = reduceRobotBindingState(s, { type: 'start-scan' });
  assert.equal(s.step, 'scanning');

  s = reduceRobotBindingState(s, {
    type: 'scan-done',
    detectedTools: ['claude-code', 'codex', 'antigravity'],
    offer: {
      eligible: true,
      pastDays: 12,
      totalTokens: 1_500_000,
      earliestDate: '2026-12-01',
      latestDate: '2026-12-27',
    },
  });
  assert.equal(s.step, 'tools-confirm');
  assert.deepEqual(s.detectedTools, ['claude-code', 'codex', 'antigravity']);
  assert.deepEqual(s.selectedTools, ['claude-code', 'codex', 'antigravity']);

  // 取消勾选 codex
  s = reduceRobotBindingState(s, { type: 'toggle-tool', tool: 'codex' });
  assert.deepEqual(s.selectedTools, ['claude-code', 'antigravity']);

  // 确认绑定 → 有历史记录进入 memory-offer
  s = reduceRobotBindingState(s, { type: 'confirm-tools' });
  assert.equal(s.step, 'memory-offer');
  assert.equal(s.offer?.pastDays, 12);

  s = reduceRobotBindingState(s, { type: 'memory-forged' });
  assert.equal(s.step, 'ready');
  assert.equal(s.forgedMemory, true);

  // 分支 B：无历史记录且暂未检测到工具 → confirm-tools 直接 ready
  let s2 = reduceRobotBindingState(INITIAL_ROBOT_BINDING_STATE, { type: 'start-scan' });
  s2 = reduceRobotBindingState(s2, { type: 'scan-done', detectedTools: [], offer: null });
  assert.equal(s2.step, 'tools-confirm');
  assert.deepEqual(s2.detectedTools, []);
  s2 = reduceRobotBindingState(s2, { type: 'confirm-tools' });
  assert.equal(s2.step, 'ready');
});

test('新建账号是工具绑定与零号回忆星之后的独立步骤', () => {
  const tools = reduceRobotBindingState(INITIAL_ROBOT_BINDING_STATE, {
    type: 'scan-done',
    detectedTools: ['codex'],
    offer: null,
  });
  const account = reduceRobotBindingState(tools, { type: 'confirm-tools', needsAccount: true });
  assert.equal(account.step, 'account');
  assert.deepEqual(account.selectedTools, ['codex']);
  assert.equal(reduceRobotBindingState(account, { type: 'continue-without-account' }).step, 'ready');
  assert.equal(reduceRobotBindingState(INITIAL_ROBOT_BINDING_STATE, { type: 'skip-binding' }).step, 'account');
  const history = { ...tools, offer: { eligible: true, pastDays: 2, totalTokens: 2000, earliestDate: null, latestDate: null } };
  const memory = reduceRobotBindingState(history, { type: 'confirm-tools', needsAccount: true });
  assert.equal(memory.step, 'memory-offer');
  assert.equal(reduceRobotBindingState(memory, { type: 'memory-forged', needsAccount: true }).step, 'account');
  assert.equal(reduceRobotBindingState(memory, { type: 'memory-skipped', needsAccount: true }).step, 'account');
  assert.equal(reduceRobotBindingState(memory, { type: 'memory-skipped' }).step, 'ready');
});

test('无框云端登录、小机器人具体工具勾选、全屏巡航寻星、瘦身个人信息页与无框宇宙防回归', () => {
  const cloudGateSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/CloudAccountGate.tsx'),
    'utf8',
  );
  assert.ok(cloudGateSrc.includes('#13192b'));
  assert.ok(cloudGateSrc.includes('drawRobotSprite2D'));
  assert.ok(cloudGateSrc.includes('cloud-auth-stage'));
  assert.match(cloudGateSrc, /bindingAccountForm: bindingTools \? accountForm/);
  assert.match(cloudGateSrc, /aria-label="账号操作"/);
  // 彻底淘汰旧版白底圆角表单
  assert.equal(cloudGateSrc.includes('bg-[#f7f5f1]'), false);
  assert.equal(cloudGateSrc.includes('rounded-2xl'), false);

  const bindingSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/RobotBindingStage.tsx'),
    'utf8',
  );
  assert.ok(bindingSrc.includes('#13192b'));
  assert.ok(bindingSrc.includes('欢迎来到灵屿，我是你的小机器人管家。'));
  assert.ok(bindingSrc.includes('授权并扫描本机工具'));
  assert.ok(bindingSrc.includes('robot-detected-tools-list'));
  assert.ok(bindingSrc.includes('确认绑定'));
  assert.ok(bindingSrc.includes('将零号回忆星入库'));
  assert.equal(bindingSrc.includes('以下是示例工具，未扫描本机'), false);
  assert.ok(bindingSrc.includes('获取我的星球码'));
  assert.match(bindingSrc, /forgedPlanet && \(flow.step === 'account' \|\| flow.step === 'ready'\)/);
  assert.ok(bindingSrc.includes('暂不使用，从今天开始'));
  assert.ok(bindingSrc.includes('出发去寻星'));
  assert.match(bindingSrc, /flow.step === 'account'/);
  assert.match(bindingSrc, /未连接云端账号服务，暂不可新建账号或登录/);
  assert.equal(bindingSrc.includes('autoAdvanceTimerRef'), false);

  const adoptionSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/PlanetAdoptionModal.tsx'),
    'utf8',
  );
  assert.ok(adoptionSrc.includes('#13192b'));
  assert.ok(adoptionSrc.includes('4400'));
  assert.ok(adoptionSrc.includes('3/3 TARGETS LOCKED'));
  assert.ok(adoptionSrc.includes('就选这颗 · 开启星球'));
  // 概况只展示属性，起名输入与确认仍在屏幕底部。
  const cardStart = adoptionSrc.indexOf('data-testid="adoption-detail-card"');
  const cardEnd = adoptionSrc.indexOf('</aside>', cardStart);
  assert.ok(cardStart > 0 && cardEnd > cardStart);
  const detailCard = adoptionSrc.slice(cardStart, cardEnd);
  assert.doesNotMatch(detailCard, /<form|<input|<button/);
  assert.match(detailCard, /left-1\/2[\s\S]*-translate-x-1\/2/);
  assert.match(detailCard, /MEDIUM_PIXEL_ICON/);
  const footerStart = adoptionSrc.indexOf('<footer', cardEnd);
  const footerEnd = adoptionSrc.indexOf('</footer>', footerStart);
  assert.ok(footerStart > cardEnd && footerEnd > footerStart);
  const footer = adoptionSrc.slice(footerStart, footerEnd);
  assert.match(footer, /selectedIdx !== null && selectedCandidate \? \(/);
  for (const id of ['adoption-name-bar', 'adoption-name-input', 'adoption-confirm-btn']) {
    assert.ok(footer.includes(`data-testid="${id}"`));
  }
  assert.equal(adoptionSrc.includes('OBS-64'), false);
  assert.equal(adoptionSrc.includes('SLOT 01'), false);

  const profileSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/ProfileView.tsx'),
    'utf8',
  );
  assert.equal(profileSrc.includes('UsageDashboardModal'), false);
  assert.equal(profileSrc.includes('个人星系与回顾'), false);
  assert.ok(profileSrc.includes('账号与小机器人绑定'));
  assert.ok(profileSrc.includes('偏好与关于'));
  // 正式版隐藏一次性体验重放自测入口，仅公开体验版保留重看引导与讲解，且移除重新寻星；无云端 Demo 不暴露不可用的绑定入口
  assert.match(profileSrc, /\{\(publicDemo \? Boolean\(onCloudRegister \|\| onCloudLogin\) : !robotBound \|\| \(cloud && !isDesktopApp\)\) && \(\s*<button[\s\S]*?profile-replay-binding-btn/);
  assert.match(profileSrc, /\{publicDemo && \(\s*<>[\s\S]*?重看引导[\s\S]*?重看机器人讲解/);
  assert.equal(profileSrc.includes('重新寻星'), false);

  const studioSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/LingyuStudio.tsx'),
    'utf8',
  );
  assert.ok(studioSrc.includes("useState<'planet' | 'tile' | 'profile' | 'galaxy'>('planet')"));
  assert.ok(studioSrc.includes('useState(true)'), '主界面默认应为无框纯宇宙模式');
  assert.ok(
    studioSrc.includes("window.localStorage.getItem('lingyu-planet-frameless') !== '0'"),
    '未显式设为 0 时默认开启无框纯宇宙模式',
  );
  assert.ok(studioSrc.includes('lingyu-planet-frameless'));
  assert.match(studioSrc, /开始选取你的星球吧/);
  assert.match(studioSrc, /open=\{(?:effectiveAdoptionOpen|adoptionOpen) && !adoptionIntroOpen\}/);
  assert.match(studioSrc, /onDismiss=\{planetNameLocked \|\| labMode \?/);
  const bindingComplete = studioSrc.slice(studioSrc.indexOf('onComplete={({ snapshot, forgedMemoryPlanet })'), studioSrc.indexOf('{/* v5：C 端新手隐私'));
  const [manualProceed, skip] = bindingComplete.split('onSkip=');
  assert.match(manualProceed, /planetNumber === 1 && !playedAdoptionIntros/);
  assert.match(manualProceed, /setAdoptionIntroOpen\(true\)/);
  assert.doesNotMatch(skip, /setAdoptionIntroOpen/);
  assert.ok(studioSrc.includes('无框宇宙'));
  assert.ok(profileSrc.includes('profile-frameless-toggle'));
  assert.ok(profileSrc.includes('界面风格：'));
  assert.ok(profileSrc.includes('无框宇宙'));
  assert.ok(profileSrc.includes('主机边框'));
  assert.ok(profileSrc.includes('CRT 扫描线：'));
  const idxPlanet = studioSrc.indexOf('data-testid="nav-tab-planet"');
  const idxTile = studioSrc.indexOf('data-testid="nav-tab-tile"');
  const idxProfile = studioSrc.indexOf('data-testid="nav-tab-profile"');
  assert.ok(idxPlanet > 0 && idxTile > idxPlanet && idxProfile > idxTile);
});


test('绑定异常退回与稍后设置：go-back 保留当前进度，defer 不伪造已绑定且绑定成功后清除', () => {
  const storage = createMemoryStorage();
  assert.equal(isRobotBindingDeferred(storage), false);
  markRobotBindingDeferred(storage);
  assert.equal(isRobotBindingDeferred(storage), true);
  assert.equal(isRobotBound(storage, 'u1'), false);

  markRobotBound(storage, 'u1');
  assert.equal(isRobotBound(storage, 'u1'), true);
  assert.equal(isRobotBindingDeferred(storage), false);

  let s = reduceRobotBindingState(INITIAL_ROBOT_BINDING_STATE, {
    type: 'scan-done',
    detectedTools: ['claude-code', 'codex'],
    offer: null,
    rawEntriesFound: 0,
    totalEffectiveTokens: 0,
  });
  assert.equal(s.step, 'tools-confirm');
  s = reduceRobotBindingState(s, { type: 'toggle-tool', tool: 'codex' });
  assert.deepEqual(s.selectedTools, ['claude-code']);

  const backToConsent = reduceRobotBindingState(s, { type: 'go-back' });
  assert.equal(backToConsent.step, 'consent');
  assert.deepEqual(backToConsent.selectedTools, ['claude-code']);

  const codePreview = reduceRobotBindingState(
    { ...INITIAL_ROBOT_BINDING_STATE, step: 'code-paste' },
    { type: 'bridge-synced', detectedTools: ['claude-code'], todayEffectiveTokens: 5000, offer: null },
  );
  assert.equal(codePreview.step, 'code-preview');
  const backToPaste = reduceRobotBindingState(codePreview, { type: 'go-back' });
  assert.equal(backToPaste.step, 'code-paste');
  const backToIntro = reduceRobotBindingState(backToPaste, { type: 'go-back' });
  assert.equal(backToIntro.step, 'code-intro');
});
