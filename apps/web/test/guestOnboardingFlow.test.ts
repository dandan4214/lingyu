import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  CLOUD_INTRO_SEEN_STORAGE_KEY,
  clearGuestOnboardingState,
  getGuestStepMeta,
  hasSeenCloudIntro,
  isGuestBindingSessionExpired,
  loadGuestOnboardingState,
  resolveAllowedGuestStep,
  resolveCloudGateAudioStage,
  resolveGuestSplitInitialStep,
  resolveInitialCloudGateView,
  saveGuestOnboardingState,
} from '../src/lib/guestOnboardingFlow.ts';
import type { SessionStorageLike } from '../src/lib/planetCodeBridge.ts';

function createMemoryStorage(): SessionStorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => { map.set(k, v); },
    removeItem: (k) => { map.delete(k); },
  };
}

test('resolveAllowedGuestStep 严格锁定绑定前置，老账号登录随时放行，不可绕过到注册或验证码', () => {
  // 未绑定时，尝试直进 register / confirm-email 必须拦截回绑定步骤
  assert.equal(
    resolveAllowedGuestStep('register', {
      bindingVerified: false,
      hasReceipt: false,
      hasActivePairSession: false,
    }),
    'bind-intro',
  );
  assert.equal(
    resolveAllowedGuestStep('register', {
      bindingVerified: false,
      hasReceipt: false,
      hasActivePairSession: true,
    }),
    'bind-code',
  );
  assert.equal(
    resolveAllowedGuestStep('confirm-email', {
      bindingVerified: false,
      hasReceipt: false,
      hasActivePairSession: true,
      hasEmailForConfirm: true,
    }),
    'bind-code',
  );

  // 老账号登录不受绑定限制
  assert.equal(
    resolveAllowedGuestStep('login', {
      bindingVerified: false,
      hasReceipt: false,
      hasActivePairSession: false,
    }),
    'login',
  );

  // 完成绑定后允许进入 register，有邮箱后允许进入 confirm-email
  assert.equal(
    resolveAllowedGuestStep('register', {
      bindingVerified: true,
      hasReceipt: true,
      hasActivePairSession: true,
    }),
    'register',
  );
  assert.equal(
    resolveAllowedGuestStep('confirm-email', {
      bindingVerified: true,
      hasReceipt: true,
      hasActivePairSession: true,
      hasEmailForConfirm: true,
    }),
    'confirm-email',
  );
  assert.equal(
    resolveAllowedGuestStep('confirm-email', {
      bindingVerified: true,
      hasReceipt: true,
      hasActivePairSession: true,
      hasEmailForConfirm: false,
    }),
    'register',
  );
});

test('GuestOnboardingState 仅持久化非敏感节点并在短码过期时自动提示回退到 bind-code', () => {
  const storage = createMemoryStorage();
  const now = Date.parse('2026-12-30T08:00:00Z');
  const futureExp = new Date(now + 300_000).toISOString();
  const pastExp = new Date(now - 10_000).toISOString();

  saveGuestOnboardingState(storage, {
    step: 'register',
    bindingVerified: true,
    session: {
      mode: 'short_code',
      pairId: 'lyp_0123456789abcdef',
      uploadToken: 'lyu_token_abc1234567890',
      redeemNonce: 'nonce_1234567890abcdef',
      expiresAt: futureExp,
      ttlSeconds: 600,
    },
    receipt: {
      v: 1,
      pairId: 'lyp_0123456789abcdef',
      machineHash: 'a1b2c3d4e5f6',
      generatedAt: new Date(now).toISOString(),
      detectedTools: ['claude-code'],
      todayTokens: 50_000,
      pastActiveDays: 5,
      buckets: [],
    },
    wantMemoryPlanet: true,
    memoryPlanetSeed: 'LY-MEM-STAR-01',
    memoryPlanetTheme: 'astral_sea',
    email: 'star@example.com',
  });

  // 未过期时完整恢复 register 节点与邮箱（不含密码/验证码字段）
  const rawStored = storage.getItem('lingyu-guest-onboarding-flow-v1')!;
  assert.equal(rawStored.includes('password'), false);
  assert.equal(rawStored.includes('otpCode'), false);

  const loadedOk = loadGuestOnboardingState(storage, now);
  assert.equal(loadedOk.expiredSessionNotice, null);
  assert.equal(loadedOk.state?.step, 'register');
  assert.equal(loadedOk.state?.bindingVerified, true);
  assert.equal(loadedOk.state?.email, 'star@example.com');

  // 短码过期后，自动取消已验证状态、回退到 bind-code 并返回清晰过期提示
  saveGuestOnboardingState(storage, {
    step: 'register',
    bindingVerified: true,
    session: {
      mode: 'short_code',
      pairId: 'lyp_0123456789abcdef',
      uploadToken: 'lyu_token_abc1234567890',
      redeemNonce: 'nonce_1234567890abcdef',
      expiresAt: pastExp,
      ttlSeconds: 600,
    },
    receipt: loadedOk.state!.receipt,
    wantMemoryPlanet: true,
    memoryPlanetSeed: 'LY-MEM-STAR-01',
    memoryPlanetTheme: 'astral_sea',
    email: 'star@example.com',
  });
  assert.equal(isGuestBindingSessionExpired(loadedOk.state?.session, now), false);
  const loadedExpired = loadGuestOnboardingState(storage, now);
  assert.ok(loadedExpired.expiredSessionNotice);
  assert.match(loadedExpired.expiredSessionNotice!, /过期|换一个码/);
  assert.equal(loadedExpired.state?.step, 'bind-code');
  assert.equal(loadedExpired.state?.bindingVerified, false);
  assert.equal(loadedExpired.state?.email, 'star@example.com');

  clearGuestOnboardingState(storage);
  assert.equal(loadGuestOnboardingState(storage, now).state, null);
  assert.equal(getGuestStepMeta('register').index, 2);
});

test('访客分栏壳、只读三项精华预览与服务端绑定门控架构防回归', () => {
  const shellSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/GuestSplitShell.tsx'),
    'utf8',
  );
  // 唯一共享小机器人图层 + 跨视图火箭飞行衔接（不再各自渲染机器人）
  assert.ok(shellSrc.includes('guest-right-flow-body'));
  assert.ok(shellSrc.includes('逛满意了？点我回去继续注册'));
  assert.ok(shellSrc.includes('SharedCompanionRobot'));
  assert.ok(shellSrc.includes('shared-companion-robot'));
  assert.ok(shellSrc.includes('guest-register-robot-anchor'));
  assert.ok(shellSrc.includes('guest-tour-robot-anchor'));
  assert.ok(shellSrc.includes('drawRobotPreset2D'));
  assert.ok(shellSrc.includes('standing-guide'));
  assert.ok(shellSrc.includes('peek-cling-right'));
  assert.ok(shellSrc.includes('curious-scan'));
  assert.ok(shellSrc.includes('happy-hop-heart'));
  assert.ok(shellSrc.includes('rocket-flight'));
  const robotRendererSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/renderer/companionRobot.ts'),
    'utf8',
  );
  for (const preset of [
    'idle-blink',
    'wave-greet',
    'hover-present',
    'curious-scan',
    'happy-hop-heart',
    'peek-cling',
    'rocket-flight',
    'patrol-tend',
  ]) {
    assert.ok(robotRendererSrc.includes(`'${preset}'`), `companionRobot 应包含 8 大动作模组 ${preset}`);
  }
  assert.equal(shellSrc.includes('GuestRobotSprite'), false, '注册步骤不应再各自单独渲染小机器人');
  assert.equal(shellSrc.includes('PeekingEdgeRobot'), false, '试玩抽屉不应再单独渲染第二只小机器人');
  assert.ok(shellSrc.includes('triggerStepCelebration'));
  assert.ok(shellSrc.includes('已有账号，登录'));
  assert.ok(shellSrc.includes('resolveAllowedGuestStep'));
  // 严禁出现跳过绑定直接注册的旁路文案
  assert.equal(shellSrc.includes('暂不绑定，直接去注册'), false);
  assert.equal(shellSrc.includes('跳过绑定与注册'), false);

  const previewSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/GuestDemoPreviewPanel.tsx'),
    'utf8',
  );
  // 星球和地块同屏且均无外框底盒；单一共享 3D 星球本尊 700ms 连续移位；Token 用量复用完整脱敏看板（maskedDemo）
  assert.ok(previewSrc.includes('guest-shared-planet-layer'));
  assert.ok(previewSrc.includes('guest-full-planet-canvas'));
  assert.ok(previewSrc.includes('guest-tile-diorama-canvas'));
  assert.ok(previewSrc.includes('guest-preview-usage-dialog'));
  assert.ok(previewSrc.includes('guest-half-planet-fx'));
  assert.ok(previewSrc.includes('duration-[700ms]'));
  assert.ok(previewSrc.includes('cubic-bezier(0.22,1,0.36,1)'));
  assert.ok(previewSrc.includes('motion-reduce:transition-none'));
  assert.ok(shellSrc.includes('translate-x-[44vw]'), '展开导览时注册内容区应顺势向右推入收纳');
  assert.ok(shellSrc.includes('lyGuestStepInRight'), '注册步骤切换应带轻柔横向平滑移位');
  assert.ok(previewSrc.includes('星球导览'));
  assert.ok(previewSrc.includes('示范数据'));
  assert.ok(previewSrc.includes('UsageDashboardModal'));
  assert.ok(previewSrc.includes('maskedDemo'));
  assert.equal(previewSrc.includes('px-console-bezel'), false, '展开导览星球不应有外边框');
  assert.equal(previewSrc.includes('px-lcd-panel'), false, '展开导览星球与地皮不应有 LCD 框底');
  assert.ok(previewSrc.includes('lg:absolute'), '桌面半星应左缘绝对定位悬浮，不挤压整屏居中的注册区');
  assert.ok(shellSrc.includes('guest-starfield'));
  assert.equal((previewSrc.match(/onClick=\{onExpand\}/g) ?? []).length, 1);
  assert.equal(shellSrc.includes('onClick={openPreview}'), false);
  // 严禁混入完整体验站入口
  for (const forbidden of [
    'GalaxyView',
    'ShareCardModal',
    'PlanetAdoptionModal',
    'AccountSettingsDrawer',
    'CompanionWidget',
    'ProfileView',
    'demo-surge',
  ]) {
    assert.equal(previewSrc.includes(forbidden), false, `只读预览不应引入 ${forbidden}`);
  }

  // 完整脱敏看板契约：支持 maskedDemo 并以 *** / XXX 占位
  const dashSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/UsageDashboardModal.tsx'),
    'utf8',
  );
  assert.ok(dashSrc.includes('maskedDemo'));
  assert.ok(dashSrc.includes('示范预览 · 绑定本机后解锁你的真实用量'));
  assert.ok(dashSrc.includes("'***'"));
  assert.ok(dashSrc.includes("'XXX'"));

  // 3 幕引导与机器人讲解均已彻底去掉跳过按钮（保留「已有账号」登录入口）
  const storySrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/GrowthStoryStage.tsx'),
    'utf8',
  );
  assert.equal(storySrc.includes('story-skip-btn'), false, '3 幕引导不应再保留跳过按钮');
  assert.ok(storySrc.includes('已有账号'));

  const coachSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/FirstLaunchCoach.tsx'),
    'utf8',
  );
  assert.equal(coachSrc.includes('跳过讲解'), false, '机器人讲解不应再保留跳过讲解按钮');

  // 小机器人同屏唯一性铁律防回归：
  // 1. 展开导览抽屉已有右缘扒窗探头小机器人，地皮渲染器必须隐藏地块上的小机器人
  assert.ok(previewSrc.includes('diorama.setHideRobot(true)'), '展开导览地皮必须隐藏地块上的第二只小机器人');
  // 2. 主工作台在讲解/返航、桌面端下载轻提示或全屏绑定出现时，必须隐藏底层地皮小机器人，杜绝同屏双显
  const studioSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/LingyuStudio.tsx'),
    'utf8',
  );
  assert.ok(
    studioSrc.includes('coachVisible || coachReturning || desktopPromptVariant || effectiveRobotBindingOpen') &&
      studioSrc.includes('setHideRobot(hideTileRobot)'),
    '主界面在讲解、返航、下载提示或绑定浮层弹出时必须隐藏底层地皮小机器人',
  );
  // 3. 项目专属技能文件存在、包含标准复用提示词模板，且已在 AGENTS.md 挂载
  const robotSkillPath = path.resolve(process.cwd(), '../../.agents/skills/lingyu-companion-robot/SKILL.md');
  assert.equal(fs.existsSync(robotSkillPath), true, '应存在 .agents/skills/lingyu-companion-robot/SKILL.md');
  const robotSkillSrc = fs.readFileSync(robotSkillPath, 'utf8');
  assert.ok(
    robotSkillSrc.includes('## 标准复用提示词（新增/修改交互界面时直接套用）'),
    'SKILL.md 应包含可直接复用的标准提示词模板章节',
  );
  const agentsSrc = fs.readFileSync(path.resolve(process.cwd(), '../../AGENTS.md'), 'utf8');
  assert.ok(agentsSrc.includes('.agents/skills/lingyu-companion-robot/SKILL.md'));

  const accountRouteSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/app/api/cloud/account/route.ts'),
    'utf8',
  );
  assert.ok(accountRouteSrc.includes('verifyPlanetCodeBindingForRegistration'));
});

test('公网新访客首屏先播 3 幕水滴引导 → 完成后进 GuestSplitShell，已有账号直达登录，回访直进半星页', () => {
  const storage = createMemoryStorage();
  assert.equal(hasSeenCloudIntro(storage), false);
  assert.equal(
    resolveInitialCloudGateView({ allowGuestDemo: true, isElectronDesktop: false, introSeen: false }),
    'intro',
  );
  assert.equal(resolveCloudGateAudioStage('intro'), 'story');
  assert.equal(resolveCloudGateAudioStage('planet-code'), 'binding');
  assert.equal(resolveCloudGateAudioStage('login'), 'binding');

  // 走完 3 幕引导 → 写入 lingyu-cloud-intro-seen='1'，默认落点 bind-intro
  storage.setItem(CLOUD_INTRO_SEEN_STORAGE_KEY, '1');
  assert.equal(hasSeenCloudIntro(storage), true);
  assert.equal(
    resolveInitialCloudGateView({ allowGuestDemo: true, isElectronDesktop: false, introSeen: true }),
    'planet-code',
  );
  assert.equal(resolveGuestSplitInitialStep('planet-code'), 'bind-intro');

  // 3 幕引导右上角点击「已有账号」→ 直接进入 GuestSplitShell 登录态
  assert.equal(resolveGuestSplitInitialStep('login'), 'login');

  // 源码顺序与埋点接入防回归：CloudGrowthIntro 必须排在 GuestSplitShell 之前
  const gateSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/CloudAccountGate.tsx'),
    'utf8',
  );
  const introIdx = gateSrc.indexOf('<CloudGrowthIntro');
  const splitIdx = gateSrc.indexOf('<GuestSplitShell');
  assert.ok(introIdx > 0 && splitIdx > introIdx, 'CloudGrowthIntro 必须在 GuestSplitShell 之前渲染');
  assert.ok(gateSrc.includes('resolveInitialCloudGateView'));
  assert.ok(gateSrc.includes('resolveCloudGateAudioStage(view)'));
  assert.ok(gateSrc.includes("trackEvent('onboarding_story_complete')"));
  assert.ok(gateSrc.includes("initialMode={guestStep === 'login' ? 'login' : 'bind'}"));

  const shellSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/GuestSplitShell.tsx'),
    'utf8',
  );
  assert.ok(shellSrc.includes("trackEvent('guest_tour_open')"));
  assert.ok(shellSrc.includes('initialMode?:'));

  const studioSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/LingyuStudio.tsx'),
    'utf8',
  );
  assert.ok(studioSrc.includes("if (firstLaunchStep === 'farewell')"));
  assert.ok(studioSrc.includes("trackEvent('coach_farewell_complete')"));
  assert.ok(studioSrc.includes('coachStepIdx >= 0 ? coachSteps[coachStepIdx + 1] : undefined'));
});
