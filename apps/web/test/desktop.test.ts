import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
type EnvRecord = Record<string, string | undefined>;
const runtimeUtils = require('../../../desktop/runtime-utils.cjs') as {
  buildAugmentedEnv: (baseEnv?: EnvRecord) => EnvRecord;
  resolveWebServerPlan: (opts: {
    repoRoot: string;
    port?: number;
    execPath?: string;
    env?: EnvRecord;
    forceDev?: boolean;
  }) => {
    ok: boolean;
    mode?: string;
    command?: string;
    args?: string[];
    cwd?: string;
    env?: EnvRecord;
    reason?: string;
  };
  createPixelPlanetPngBuffer: (size?: number) => Buffer;
  buildStartupErrorHtml: (opts: { port?: number; reason?: string; logs?: string }) => string;
};

test('P0-4 回归：GUI 空 PATH 下能补齐环境，并优先用内置 Node 直启本地 Next.js（绑定 127.0.0.1）', () => {
  const aug = runtimeUtils.buildAugmentedEnv({ PATH: '/usr/bin:/bin', HOME: '/Users/test' });
  assert.ok(aug.PATH?.includes('/opt/homebrew/bin'));
  assert.ok(aug.PATH?.includes('/Users/test/Library/pnpm/bin'));

  const repoRoot = path.resolve(process.cwd(), '../..');
  const plan = runtimeUtils.resolveWebServerPlan({
    repoRoot,
    port: 3840,
    execPath: '/fake/Electron',
    env: { PATH: '/usr/bin:/bin', HOME: '/Users/test' },
  });
  assert.equal(plan.ok, true);
  assert.equal(plan.command, '/fake/Electron');
  assert.equal(plan.env?.ELECTRON_RUN_AS_NODE, '1');
  assert.ok(plan.args?.includes('-H') && plan.args?.includes('127.0.0.1'));
  assert.ok(plan.mode === 'next-start' || plan.mode === 'next-dev');
});

test('P0-4 回归：托盘图标输出标准 PNG Buffer（非 SVG），且错误页安全转义并含重试入口', () => {
  const png = runtimeUtils.createPixelPlanetPngBuffer(36);
  // PNG 魔数 89 50 4E 47 0D 0A 1A 0A
  assert.deepEqual([...png.subarray(0, 8)], [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  // IHDR 宽度/高度均为 36
  assert.equal(png.readUInt32BE(16), 36);
  assert.equal(png.readUInt32BE(20), 36);
  assert.ok(png.length > 100);

  const html = runtimeUtils.buildStartupErrorHtml({
    port: 3840,
    reason: '找不到 <pnpm> & node',
    logs: 'Error: ENOENT',
  });
  assert.ok(html.includes('找不到 &lt;pnpm&gt; &amp; node'));
  assert.ok(html.includes('retryStartup'));
  assert.ok(html.includes('Error: ENOENT'));
});
