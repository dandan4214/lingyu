import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { planetCoachMessage, tileCoachMessage } from '../src/lib/coachDialogue.ts';
import { getCoachFlightTiming } from '../src/lib/coachRobot.ts';

test('星球介绍使用实际名称和外形地貌，用量和阶段留给地块', () => {
  const message = planetCoachMessage('琥珀星', '圆球星', '冰海');
  assert.match(message, /琥珀星.*圆球星.*冰海.*点亮地块/);
  assert.doesNotMatch(message, /今天的用量|\/30|萌芽/);
});

test('地块介绍覆盖零用量、未连本机防误报、相同数字去重及不同的演示用量', () => {
  const disconnected = tileCoachMessage({
    todayTokens: 0,
    tileTokens: 0,
    litDays: 0,
    growth: '未破土',
    lit: false,
    demo: false,
    localSyncConnected: false,
  });
  assert.doesNotMatch(disconnected, /今天的用量是 0/);
  assert.match(disconnected, /个人信息.*绑定本机星球码/);

  const zero = tileCoachMessage({
    todayTokens: 0,
    tileTokens: 0,
    litDays: 0,
    growth: '未破土',
    lit: false,
    demo: false,
    localSyncConnected: true,
  });
  assert.match(zero, /今天的用量是 0 Token。星球已点亮 0\/30 块地块，这块还在等着破土/);
  assert.match(zero, /满 1,000 Token 就会破土/);
  const grown = tileCoachMessage({ todayTokens: 5400, tileTokens: 5400, litDays: 1, growth: '萌芽', lit: true, demo: false });
  assert.equal(grown.match(/5,400/g)?.length, 1);
  assert.match(grown, /1\/30.*萌芽.*明天也要继续努力哦/);
  const demo = tileCoachMessage({ todayTokens: 280000, tileTokens: 50000, litDays: 12, growth: '成丛', lit: true, demo: true });
  assert.match(demo, /演示用量是 280,000 Token.*这块地块记录了 50,000 Token.*12\/30.*成丛/);
});

test('短程飞行参考距离，长程保留可辨识的起飞和落地', () => {
  const near = getCoachFlightTiming(36);
  const far = getCoachFlightTiming(500);
  assert.ok(near.travel < far.travel);
  assert.ok(far.travel >= 900 && far.travel <= 1200);
  assert.ok(far.ignition >= 120 && far.landing >= 120);
});

test('Web 微缩小球态移除底部黑色提示框且顶部切换栏独立 fixed 定位避免拖动移位', () => {
  const src = readFileSync(new URL('../src/components/CompanionWidget.tsx', import.meta.url), 'utf8');
  assert.doesNotMatch(src, /className="px-hud-pill[^"]*"[^>]*>[\s\S]*?\{orbitHelp\}/);
  assert.doesNotMatch(src, />重看桌宠讲解</);
  assert.match(src, /data-testid="mini-top-bar"[\s\S]{0,120}\bfixed\b/);
});
