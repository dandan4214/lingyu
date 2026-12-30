import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  clearGuestOnboardingState,
  getGuestStepMeta,
  isGuestBindingSessionExpired,
  loadGuestOnboardingState,
  resolveAllowedGuestStep,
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
  // 唯一实例收放不销毁（CSS hidden 保留 DOM 与状态）
  assert.ok(shellSrc.includes('guest-right-flow-body'));
  assert.ok(shellSrc.includes('随时返回这里继续注册'));
  assert.ok(shellSrc.includes('已有账号，登录'));
  assert.ok(shellSrc.includes('resolveAllowedGuestStep'));
  // 严禁出现跳过绑定直接注册的旁路文案
  assert.equal(shellSrc.includes('暂不绑定，直接去注册'), false);
  assert.equal(shellSrc.includes('跳过绑定与注册'), false);

  const previewSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/GuestDemoPreviewPanel.tsx'),
    'utf8',
  );
  // 星球和地块同屏，Token 用量对话框保持在导览内。
  assert.ok(previewSrc.includes('guest-full-planet-canvas'));
  assert.ok(previewSrc.includes('guest-tile-diorama-canvas'));
  assert.ok(previewSrc.includes('guest-preview-usage-dialog'));
  assert.ok(previewSrc.includes('星球导览'));
  assert.ok(previewSrc.includes('示范数据'));
  assert.ok(shellSrc.includes('guest-starfield'));
  assert.equal((previewSrc.match(/onClick=\{onExpand\}/g) ?? []).length, 1);
  assert.equal(shellSrc.includes('onClick={openPreview}'), false);
  assert.equal(previewSrc.includes('UsageDashboardModal'), false);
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

  const accountRouteSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/app/api/cloud/account/route.ts'),
    'utf8',
  );
  assert.ok(accountRouteSrc.includes('verifyPlanetCodeBindingForRegistration'));
});
