import test from 'node:test';
import assert from 'node:assert/strict';
import {
  resolveCompanionStageMode,
  resolveSharedStageMode,
  resolveStudioStageMode,
} from '../src/lib/planetStageState.ts';

test('resolveStudioStageMode：真实模式首次加载前与失败时严禁落入 ready 默认星', () => {
  assert.equal(
    resolveStudioStageMode({
      dataMode: 'real',
      publicDemo: false,
      labMode: false,
      demoHydrated: true,
      viewingArchive: false,
      hasSnapshot: false,
      initialLoadState: 'loading',
      accountSwitching: false,
    }),
    'loading',
  );

  assert.equal(
    resolveStudioStageMode({
      dataMode: 'real',
      publicDemo: false,
      labMode: false,
      demoHydrated: true,
      viewingArchive: false,
      hasSnapshot: false,
      initialLoadState: 'error',
      accountSwitching: false,
    }),
    'error',
  );
});

test('resolveStudioStageMode：已有真实快照时原地保留，切换账号期间切回 loading', () => {
  assert.equal(
    resolveStudioStageMode({
      dataMode: 'real',
      publicDemo: false,
      labMode: false,
      demoHydrated: true,
      viewingArchive: false,
      hasSnapshot: true,
      initialLoadState: 'error',
      accountSwitching: false,
    }),
    'ready',
  );

  assert.equal(
    resolveStudioStageMode({
      dataMode: 'real',
      publicDemo: false,
      labMode: false,
      demoHydrated: true,
      viewingArchive: false,
      hasSnapshot: true,
      initialLoadState: 'ready',
      accountSwitching: true,
    }),
    'loading',
  );
});

test('resolveStudioStageMode：公开 Demo 在 sessionStorage 恢复前保持 loading 门控', () => {
  assert.equal(
    resolveStudioStageMode({
      dataMode: 'sandbox',
      publicDemo: true,
      labMode: false,
      demoHydrated: false,
      viewingArchive: false,
      hasSnapshot: false,
      initialLoadState: 'ready',
      accountSwitching: false,
    }),
    'loading',
  );

  assert.equal(
    resolveStudioStageMode({
      dataMode: 'sandbox',
      publicDemo: true,
      labMode: false,
      demoHydrated: true,
      viewingArchive: false,
      hasSnapshot: false,
      initialLoadState: 'ready',
      accountSwitching: false,
    }),
    'ready',
  );
});

test('resolveCompanionStageMode：等待首帧与首帧报错均不回退默认示范星，已有快照则保留真实星', () => {
  // 等待首帧快照
  assert.equal(
    resolveCompanionStageMode({
      canQueryAccount: true,
      publicDemo: false,
      hasSnapshot: false,
      snapshotLoaded: false,
      loadError: null,
    }),
    'loading',
  );

  // 本机/云端模式首帧 5xx 或网络异常 -> error
  assert.equal(
    resolveCompanionStageMode({
      canQueryAccount: true,
      publicDemo: false,
      hasSnapshot: false,
      snapshotLoaded: true,
      loadError: '同步失败（HTTP 500），请重试',
    }),
    'error',
  );

  // 公网 Demo 模式首帧 5xx 也不应默默伪装成默认星
  assert.equal(
    resolveCompanionStageMode({
      canQueryAccount: true,
      publicDemo: true,
      hasSnapshot: false,
      snapshotLoaded: true,
      loadError: '无法连接灵屿服务',
    }),
    'error',
  );

  // 公网 Demo 模式确认 401 未登录 -> demo
  assert.equal(
    resolveCompanionStageMode({
      canQueryAccount: true,
      publicDemo: true,
      hasSnapshot: false,
      snapshotLoaded: true,
      loadError: null,
    }),
    'demo',
  );

  // 已有真实快照，即使后续同步报错也保持 real
  assert.equal(
    resolveCompanionStageMode({
      canQueryAccount: true,
      publicDemo: false,
      hasSnapshot: true,
      snapshotLoaded: true,
      loadError: '临时超时',
    }),
    'real',
  );

  // 纯静态无账号查询模式 -> demo
  assert.equal(
    resolveCompanionStageMode({
      canQueryAccount: false,
      publicDemo: true,
      hasSnapshot: false,
      snapshotLoaded: true,
      loadError: null,
    }),
    'demo',
  );
});

test('resolveSharedStageMode：未完成客户端 URL 解码前保持 loading', () => {
  assert.equal(resolveSharedStageMode({ resolved: false, hasPayload: false }), 'loading');
  assert.equal(resolveSharedStageMode({ resolved: false, hasPayload: true }), 'loading');
  assert.equal(resolveSharedStageMode({ resolved: true, hasPayload: false }), 'loading');
  assert.equal(resolveSharedStageMode({ resolved: true, hasPayload: true }), 'ready');
});
