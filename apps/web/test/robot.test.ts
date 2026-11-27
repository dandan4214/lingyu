import test from 'node:test';
import assert from 'node:assert/strict';
import { buildTileBlueprint, resolveTileState } from '@lingyu/engine';
import { CompanionRobot } from '../src/renderer/companionRobot.ts';

test('CompanionRobot：未点亮地皮进入 sleep，点亮后自动寻路施工并产生粒子', () => {
  const bp = buildTileBlueprint('ROBOT-TEST-01', 'land');
  const unlit = resolveTileState(bp, 0, 1, 'noon');
  const robot = new CompanionRobot();

  robot.resetForTile(unlit);
  assert.equal(robot.state, 'sleep');
  assert.equal(robot.getAnimRow(), 5);

  const lit = resolveTileState(bp, 1_500_000, 12, 'noon');
  robot.resetForTile(lit);
  assert.equal(robot.state, 'moveToSite');

  // 模拟多帧移动直至到达目标槽位并进入 work 状态
  for (let i = 0; i < 400; i++) {
    robot.update(1, lit, () => false, (u, v) => ({ x: u * 200, y: v * 100 }));
    if (robot.state === 'work') break;
  }
  assert.equal(robot.state, 'work');
  assert.equal(robot.getAnimRow(), 3);

  // 工作状态下持续产出施工/生长粒子
  for (let i = 0; i < 30; i++) {
    robot.update(1, lit, () => false, (u, v) => ({ x: u * 200, y: v * 100 }));
  }
  assert.ok(robot.particles.length > 0);
});

test('CompanionRobot：水域/岩浆自动切换悬浮模式，点击触发 happy 比心互动', () => {
  const bp = buildTileBlueprint('ROBOT-TEST-02', 'water');
  const st = resolveTileState(bp, 800_000, 8, 'night');
  const robot = new CompanionRobot();
  robot.resetForTile(st);

  // 水面环境自动悬浮
  robot.update(1, st, () => true, (u, v) => ({ x: u * 200, y: v * 100 }));
  assert.equal(robot.hovering, true);
  assert.equal(robot.getAnimRow(), 2);

  // 点击机器人进入 happy 状态并弹出爱心粒子
  robot.onClick();
  assert.equal(robot.state, 'happy');
  assert.equal(robot.getAnimRow(), 4);
  assert.ok(robot.particles.some((p) => p.kind === 'heart'));
});
