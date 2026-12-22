import test from 'node:test';
import assert from 'node:assert/strict';
import { buildTileBlueprint, MEDIUM_TAXONOMY, resolveTileState, type MediumType } from '@lingyu/engine';
import { CompanionRobot, type RobotTerrainContext } from '../src/renderer/companionRobot.ts';

function makeCtx(medium: MediumType, isWaterSurface = false): RobotTerrainContext {
  const allowDive = MEDIUM_TAXONOMY[medium].allowSubsurfaceDive;
  return {
    medium,
    isWaterSurface,
    canDiveSubsurface: allowDive,
    isSubsurfaceWaterAt: () => allowDive,
    isInside: () => true,
  };
}

test('CompanionRobot：未点亮进入 sleep，点亮后自动寻路施工并产生粒子', () => {
  const bp = buildTileBlueprint('ROBOT-TEST-01', 'land');
  const unlit = resolveTileState(bp, 0, 1, 'noon');
  const robot = new CompanionRobot();

  robot.resetForTile(unlit);
  assert.equal(robot.state, 'sleep');
  assert.equal(robot.getAnimRow(), 5);

  const lit = resolveTileState(bp, 1_500_000, 12, 'noon');
  const litRobot = new CompanionRobot();
  litRobot.resetForTile(lit);
  const ctx = makeCtx('land', false);

  for (let i = 0; i < 600; i++) {
    litRobot.update(1, lit, ctx, (u, v) => ({ x: u * 200, y: v * 100 }), (_, t, d) => ({ x: t * 100, y: d * 46 }));
    if (litRobot.state === 'work') break;
  }
  assert.equal(litRobot.state, 'work');
  assert.equal(litRobot.form, 'gardener');
  assert.equal(litRobot.getAnimRow(), 3);

  for (let i = 0; i < 30; i++) {
    litRobot.update(1, lit, ctx, (u, v) => ({ x: u * 200, y: v * 100 }), (_, t, d) => ({ x: t * 100, y: d * 46 }));
  }
  assert.ok(litRobot.particles.length > 0);
});

test('CompanionRobot：8 种生态专属形态、双地形实时切换与水下剖面潜游', () => {
  const robot = new CompanionRobot();

  // 滨海双地形：陆地/沙滩 → beach_walker，踏入海水 → swimmer
  assert.equal(robot.resolveBiomeForm(makeCtx('coast', false)), 'beach_walker');
  assert.equal(robot.resolveBiomeForm(makeCtx('coast', true)), 'swimmer');

  // 冰海双地形：冰面/冰山 → ice_skater，水面 → swimmer
  assert.equal(robot.resolveBiomeForm(makeCtx('ice', false)), 'ice_skater');
  assert.equal(robot.resolveBiomeForm(makeCtx('ice', true)), 'swimmer');

  // 流沙双地形：沙丘 → desert_rover，绿洲水面 → swimmer
  assert.equal(robot.resolveBiomeForm(makeCtx('sand', false)), 'desert_rover');
  assert.equal(robot.resolveBiomeForm(makeCtx('sand', true)), 'swimmer');

  // 岩浆 / 毒沼 / 液态星光专属形态
  assert.equal(robot.resolveBiomeForm(makeCtx('lava', false)), 'magma_shield');
  assert.equal(robot.resolveBiomeForm(makeCtx('swamp', false)), 'swamp_hazmat');
  assert.equal(robot.resolveBiomeForm(makeCtx('starlight', false)), 'astral_float');

  // 固态岩层/熔岩/毒沼介质严格禁止潜入剖面（彻底杜绝在岩质层里游泳！）
  for (const solidMed of ['land', 'sand', 'lava', 'swamp'] as const) {
    assert.equal(MEDIUM_TAXONOMY[solidMed].allowSubsurfaceDive, false);
    assert.equal(robot.enterSubsurface(solidMed), false);
    robot.planDiveToEdge(solidMed);
    assert.equal(robot.inSubsurface, false);
  }

  // 潜入海水剖面：验证连贯过渡 approachEdgeToDive → divingIn → swimSubsurface → surfacingOut（绝不闪现）
  const bp = buildTileBlueprint('ROBOT-DIVE-01', 'water');
  const st = resolveTileState(bp, 900_000, 10, 'noon');
  const waterCtx = makeCtx('water', true);
  robot.u = 0.5;
  robot.v = 0.5;
  robot.planDiveToEdge('water', waterCtx.isSubsurfaceWaterAt);
  assert.equal(robot.state, 'approachEdgeToDive');
  assert.equal(robot.inSubsurface, false);

  let sawDivingIn = false;
  let sawSubSwim = false;
  for (let i = 0; i < 600; i++) {
    robot.update(1, st, waterCtx, (u, v) => ({ x: u * 200, y: v * 100 }), (_, t, d) => ({ x: t * 100, y: d * 44 }));
    const curState: string = robot.state;
    if (curState === 'divingIn') sawDivingIn = true;
    if (curState === 'swimSubsurface') { sawSubSwim = true; break; }
  }
  assert.equal(sawDivingIn, true);
  assert.equal(sawSubSwim, true);
  assert.equal(robot.inSubsurface, true);
  assert.equal(robot.form, 'diver');
  for (let i = 0; i < 35; i++) {
    robot.update(1, st, waterCtx, (u, v) => ({ x: u * 200, y: v * 100 }), (_, t, d) => ({ x: t * 100, y: d * 44 }));
  }
  assert.ok(robot.particles.some((p) => p.kind === 'bubble'));

  // 水下收到施工工单时先平滑上浮 surfacingOut，再回到顶面（绝不瞬间闪现上岸）
  const slot = st.activeSlots.find((s) => s.role !== 'tuft')!;
  robot.dispatchWorkOrder(slot);
  assert.equal(robot.state, 'surfacingOut');
  assert.equal(robot.inSubsurface, true);
  for (let i = 0; i < 200; i++) {
    robot.update(1, st, waterCtx, (u, v) => ({ x: u * 200, y: v * 100 }), (_, t, d) => ({ x: t * 100, y: d * 44 }));
    if (!robot.inSubsurface) break;
  }
  assert.equal(robot.inSubsurface, false);

  // 点击触发 happy 比心互动
  robot.onClick();
  assert.equal(robot.state, 'happy');
  assert.equal(robot.getAnimRow(), 4);
  assert.ok(robot.particles.some((p) => p.kind === 'heart'));
});

test('CompanionRobot：面对建筑/金字塔/树木障碍物时切线绕行，绝不穿模', () => {
  const bp = buildTileBlueprint('ROBOT-AVOID-01', 'sand');
  const st = resolveTileState(bp, 1_500_000, 12, 'noon');
  const robot = new CompanionRobot();
  robot.resetForTile(st);
  robot.u = 0.2;
  robot.v = 0.5;
  const baseSlot = st.activeSlots.find((s) => s.role !== 'tuft')!;
  robot.dispatchWorkOrder({ ...baseSlot, u: 0.82, v: 0.5 });

  const obstacle = { u: 0.5, v: 0.5, r: 0.14 };
  const ctx: RobotTerrainContext = {
    ...makeCtx('sand', false),
    obstacles: [obstacle],
  };

  let minDist = Infinity;
  let reachedPastObstacle = false;
  for (let i = 0; i < 400; i++) {
    robot.update(1, st, ctx, (u, v) => ({ x: u * 200, y: v * 100 }), (_, t, d) => ({ x: t * 100, y: d * 44 }));
    const d = Math.hypot(robot.u - obstacle.u, robot.v - obstacle.v);
    if (d < minDist) minDist = d;
    if (robot.u > 0.72) {
      reachedPastObstacle = true;
      break;
    }
  }

  assert.equal(reachedPastObstacle, true, '机器人应能绕过障碍物抵达对侧目标');
  assert.ok(
    minDist >= obstacle.r - 1e-3,
    `机器人穿模了！最小距离 ${minDist.toFixed(4)} < 障碍半径 ${obstacle.r}`,
  );
});

test('CompanionRobot：原地变身火箭点火升空与新地皮高空反推着陆状态流转正确', () => {
  const bp = buildTileBlueprint('ROBOT-ROCKET-01', 'land');
  const st = resolveTileState(bp, 1_500_000, 12, 'noon');
  const ctx = makeCtx('land', false);
  const robot = new CompanionRobot();
  robot.resetForTile(st);

  // 1. 点火升空
  robot.startRocketLaunch(1);
  assert.equal(robot.state, 'rocketLaunch');
  for (let i = 0; i < 30; i++) {
    robot.update(1, st, ctx, (u, v) => ({ x: u * 200, y: v * 100 }), (_, t, d) => ({ x: t * 100, y: d * 44 }));
  }
  assert.ok(robot.particles.length > 0, '火箭升空应持续产生尾焰烟尘粒子');

  // 2. 新地皮缓慢垂直反推降落（~0.95s）→ 落地后进入 happy 庆祝
  robot.startRocketLand();
  assert.equal(robot.state, 'rocketLand');
  for (let i = 0; i < 90; i++) {
    robot.update(1, st, ctx, (u, v) => ({ x: u * 200, y: v * 100 }), (_, t, d) => ({ x: t * 100, y: d * 44 }));
    if ((robot.state as string) === 'happy') break;
  }
  assert.equal(robot.state, 'happy');
});

test('施工遇到重叠障碍时不会被碰撞修正瞬移', () => {
  const tile = resolveTileState(buildTileBlueprint('ROBOT-OVERLAP', 'land'), 200_000, 1, 'noon');
  const robot = new CompanionRobot();
  robot.resetForTile(tile);
  robot.u = 0.22;
  robot.v = 0.53;
  const slot = tile.activeSlots.find((item) => item.role !== 'tuft')!;
  robot.dispatchWorkOrder({ ...slot, u: 0.84, v: 0.52 });
  const ctx = {
    ...makeCtx('land', false),
    isInside: (u: number, v: number) => u >= 0.08 && u <= 0.92 && v >= 0.18 && v <= 0.82,
    obstacles: [{ u: 0.50, v: 0.46, r: 0.16 }, { u: 0.53, v: 0.59, r: 0.16 }],
  };
  for (let i = 0; i < 200; i++) {
    const before = { u: robot.u, v: robot.v };
    robot.update(6, tile, ctx, (u, v) => ({ x: u * 200, y: v * 100 }), (_, t, d) => ({ x: t * 100, y: d * 44 }));
    assert.ok(Math.hypot(robot.u - before.u, robot.v - before.v) <= 0.009);
    assert.ok(ctx.isInside(robot.u, robot.v));
    assert.ok(ctx.obstacles.every((ob) => Math.hypot(robot.u - ob.u, robot.v - ob.v) >= ob.r));
  }
});

test('滨海机器人走到岸边后钓鱼，浮漂位于水面', () => {
  const tile = resolveTileState(buildTileBlueprint('ROBOT-FISH-COAST', 'coast'), 200_000, 1, 'noon');
  const robot = new CompanionRobot();
  robot.resetForTile(tile);
  robot.u = 0.28;
  robot.v = 0.48;
  robot.requestFishing();
  const ctx = { ...makeCtx('coast', false), isWaterAt: (u: number) => u >= 0.5 };
  for (let i = 0; i < 260 && robot.state !== 'fishing'; i++) {
    robot.update(1, tile, ctx, (u, v) => ({ x: 40 + u * 80, y: 50 + v * 40 }), (_, t, d) => ({ x: t * 100, y: d * 44 }));
  }
  assert.equal(robot.state, 'fishing');
  assert.ok(robot.u < 0.5);
  const frame = new Uint32Array(160 * 120);
  robot.draw(frame, 160, 120, (color) => color, false);
  const bobber = frame.findIndex((pixel) => pixel === 0xff6994ff);
  assert.ok(bobber >= 0 && bobber % 160 >= 80, '橙色浮漂要画在水面一侧');
});
