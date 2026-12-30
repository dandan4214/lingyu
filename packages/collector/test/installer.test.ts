import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import {
  installHostHooks,
  loadInstallManifest,
  loadPendingEnrollment,
  savePendingEnrollment,
  tryCompletePendingEnrollment,
  uninstallCollector,
} from '../src/harness/installer.ts';
import { loadBindingConfig } from '../src/harness/runtime.ts';

test('installHostHooks & uninstallCollector：安全拦截真实主目录、多宿主幂等安装且不破坏用户原有配置、卸载完整可逆', () => {
  // 1. 默认拒绝触碰真实 os.homedir()
  const tmpBin = path.join(os.tmpdir(), 'fake-lingyu-collector.mjs');
  const tmpCollector = fs.mkdtempSync(path.join(os.tmpdir(), 'ly-inst-home-'));
  try {
    assert.throws(
      () =>
        installHostHooks({
          hostHomeDir: os.homedir(),
          collectorHomeDir: tmpCollector,
          collectorBinPath: tmpBin,
        }),
      /安全拦截/,
    );

    // 2. 在隔离 hostHome 中预置用户原有的 Claude Code、Codex、Antigravity/Kettu、Gemini CLI 配置
    const fakeHostHome = fs.mkdtempSync(path.join(os.tmpdir(), 'ly-fake-host-'));
    try {
      fs.mkdirSync(path.join(fakeHostHome, '.claude'), { recursive: true });
      fs.writeFileSync(
        path.join(fakeHostHome, '.claude', 'settings.json'),
        JSON.stringify({
          theme: 'dark',
          hooks: {
            Stop: [
              { matcher: '', hooks: [{ type: 'command', command: 'echo user-own-hook' }] },
            ],
          },
        }, null, 2),
      );

      fs.mkdirSync(path.join(fakeHostHome, '.codex'), { recursive: true });
      fs.writeFileSync(
        path.join(fakeHostHome, '.codex', 'config.toml'),
        'model = "gpt-5"\n\n[features]\nexperimental = true\n',
      );

      fs.mkdirSync(path.join(fakeHostHome, '.gemini', 'antigravity-cli'), { recursive: true });
      fs.writeFileSync(
        path.join(fakeHostHome, '.gemini', 'antigravity-cli', 'hooks.json'),
        JSON.stringify({ 'user-custom': { enabled: true } }, null, 2),
      );

      fs.mkdirSync(path.join(fakeHostHome, '.gemini', 'tmp'), { recursive: true });

      // 连续安装两次：验证完全幂等，绝不重复追加钩子条目
      const m1 = installHostHooks({
        hostHomeDir: fakeHostHome,
        collectorHomeDir: tmpCollector,
        collectorBinPath: tmpBin,
      });
      const m2 = installHostHooks({
        hostHomeDir: fakeHostHome,
        collectorHomeDir: tmpCollector,
        collectorBinPath: tmpBin,
      });
      assert.equal(m1.installedHooks.length, 4);
      assert.equal(m2.installedHooks.length, 4);

      const claudeCfg = JSON.parse(fs.readFileSync(path.join(fakeHostHome, '.claude', 'settings.json'), 'utf8'));
      assert.equal(claudeCfg.theme, 'dark');
      assert.equal(claudeCfg.hooks.Stop.length, 2, '应保留用户原有 Stop 钩子且仅追加 1 条 Lingyu 钩子');

      const codexToml = fs.readFileSync(path.join(fakeHostHome, '.codex', 'config.toml'), 'utf8');
      assert.match(codexToml, /model = "gpt-5"/);
      assert.match(codexToml, /experimental = true/);
      assert.doesNotMatch(codexToml, /^hooks\s*=/m);
      assert.equal((codexToml.match(/\[\[hooks\.Stop\]\]/g) || []).length, 1, 'Codex Stop 钩子应严格幂等仅出现 1 次');

      const agyHooks = JSON.parse(fs.readFileSync(path.join(fakeHostHome, '.gemini', 'antigravity-cli', 'hooks.json'), 'utf8'));
      assert.ok(agyHooks['user-custom']);
      assert.ok(agyHooks['lingyu-usage-signal']?.Stop);

      const geminiSettings = JSON.parse(fs.readFileSync(path.join(fakeHostHome, '.gemini', 'settings.json'), 'utf8'));
      assert.equal(geminiSettings.hooks.AfterAgent.length, 1);

      assert.ok(loadInstallManifest(tmpCollector));

      // 3. 卸载后仅清理 Lingyu 钩子，用户原有配置 100% 完好
      const un = uninstallCollector({ collectorHomeDir: tmpCollector });
      assert.equal(un.removedHooks.length, 4);
      assert.equal(loadInstallManifest(tmpCollector), null);

      const claudeAfter = JSON.parse(fs.readFileSync(path.join(fakeHostHome, '.claude', 'settings.json'), 'utf8'));
      assert.equal(claudeAfter.theme, 'dark');
      assert.equal(claudeAfter.hooks.Stop.length, 1);
      assert.equal(claudeAfter.hooks.Stop[0].hooks[0].command, 'echo user-own-hook');

      const codexAfter = fs.readFileSync(path.join(fakeHostHome, '.codex', 'config.toml'), 'utf8');
      assert.match(codexAfter, /model = "gpt-5"/);
      assert.match(codexAfter, /experimental = true/);
      assert.doesNotMatch(codexAfter, /lingyu-collector/);

      const agyAfter = JSON.parse(fs.readFileSync(path.join(fakeHostHome, '.gemini', 'antigravity-cli', 'hooks.json'), 'utf8'));
      assert.ok(agyAfter['user-custom']);
      assert.equal('lingyu-usage-signal' in agyAfter, false);
    } finally {
      fs.rmSync(fakeHostHome, { recursive: true, force: true });
    }
  } finally {
    fs.rmSync(tmpCollector, { recursive: true, force: true });
  }
});

test('tryCompletePendingEnrollment：待确认(202)保留本地凭证、断网重试不丢、确认批准(200)后 0600 落盘 binding.json 并销毁 pending', async () => {
  const tmpHome = fs.mkdtempSync(path.join(os.tmpdir(), 'ly-enroll-'));
  try {
    savePendingEnrollment(
      {
        version: 1,
        endpoint: 'http://127.0.0.1:3857',
        pairId: 'lyp_0123456789abcdef',
        claimSecret: 'lye_secret_0123456789abcdef012345',
        deviceId: 'machine:a1b2c3d4e5f6',
        deviceLabel: 'QA-Mac',
        collectorVersion: '0.2.1',
        expiresAt: new Date(Date.now() + 600_000).toISOString(),
        createdAt: new Date().toISOString(),
      },
      tmpHome,
    );

    const pendingStat = fs.statSync(path.join(tmpHome, 'pending-enrollment.json'));
    assert.equal(pendingStat.mode & 0o777, 0o600);

    // 1. 网页尚未完成账号确认 -> 202 pending_approval，保留 pending
    const rPending = await tryCompletePendingEnrollment({
      harnessHome: tmpHome,
      fetchImpl: (async () =>
        new Response(JSON.stringify({ ok: false, status: 'pending_approval', code: 'ENROLL_PENDING_APPROVAL' }), {
          status: 202,
          headers: { 'Content-Type': 'application/json' },
        })) as unknown as typeof fetch,
    });
    assert.equal(rPending.status, 'pending');
    assert.ok(loadPendingEnrollment(tmpHome));

    // 2. 临时断网 -> network_error，仍保留 pending 等待下次重试
    const rNet = await tryCompletePendingEnrollment({
      harnessHome: tmpHome,
      fetchImpl: (async () => {
        throw new Error('ECONNREFUSED');
      }) as unknown as typeof fetch,
    });
    assert.equal(rNet.status, 'network_error');
    assert.ok(loadPendingEnrollment(tmpHome));

    // 3. 账号确认后返回 200 受限设备凭证 -> 写入 binding.json (0600) 并立即销毁 pending-enrollment.json
    const rBound = await tryCompletePendingEnrollment({
      harnessHome: tmpHome,
      fetchImpl: (async () =>
        new Response(
          JSON.stringify({
            ok: true,
            deviceId: 'machine:a1b2c3d4e5f6',
            accessToken: 'lyd_at_0123456789abcdef0123456789abcdef',
            accessExpiresAt: new Date(Date.now() + 7 * 86400_000).toISOString(),
            refreshToken: 'lyd_rt_0123456789abcdef0123456789abcdef',
            refreshExpiresAt: new Date(Date.now() + 90 * 86400_000).toISOString(),
            bindingLogicalDate: '2026-12-30',
            accountZone: 'Asia/Shanghai',
            scope: 'usage:write',
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        )) as unknown as typeof fetch,
    });
    assert.equal(rBound.status, 'bound');
    assert.equal(loadPendingEnrollment(tmpHome), null, '兑换成功后必须立即删除 pending-enrollment.json');
    const binding = loadBindingConfig(tmpHome);
    assert.ok(binding);
    assert.equal(binding.scope, 'usage:write');
    assert.equal(binding.deviceId, 'machine:a1b2c3d4e5f6');
  } finally {
    fs.rmSync(tmpHome, { recursive: true, force: true });
  }
});
