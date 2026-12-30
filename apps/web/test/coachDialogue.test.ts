import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import {
  farewellCoachMessage,
  planetCoachMessage,
  resolveTileGrowthStage,
  tileCoachMessage,
} from '../src/lib/coachDialogue.ts';
import { claimFirstPetCoachEntry, getCoachFlightTiming, PET_COACH_KEY } from '../src/lib/coachRobot.ts';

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
  // 完整态保留显式「?」重看按钮，且不再因 ?coach=1 强制自动重播
  assert.match(src, /aria-label="重看桌宠讲解"[\s\S]{0,140}onClick=\{replayPetCoach\}/);
  assert.match(src, /claimFirstPetCoachEntry/);
  assert.equal(src.includes('hasCoachQuery ||'), false);
});

test('桌宠独立首次讲解只触发一次：开始即写 PET_COACH_KEY，中途退出/刷新/重开不再自动弹', () => {
  const store = new Map<string, string>();
  const storage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => { store.set(k, v); },
  };

  // 1. 首次进入完整态：触发 pet-drag 并立刻写入既有 PET_COACH_KEY
  assert.equal(claimFirstPetCoachEntry(storage, false), 'pet-drag');
  assert.equal(store.get(PET_COACH_KEY), '1');

  // 2. 即使中途关闭未点完成/跳过，再次进入或刷新也不再自动弹
  assert.equal(claimFirstPetCoachEntry(storage, false), null);
  assert.equal(claimFirstPetCoachEntry(storage, true), null);

  // 3. 首次直接进入微缩态：触发 pet-orbit 并立即锁定
  store.clear();
  assert.equal(claimFirstPetCoachEntry(storage, true), 'pet-orbit');
  assert.equal(store.get(PET_COACH_KEY), '1');
  assert.equal(claimFirstPetCoachEntry(storage, false), null);
});

test('主界面小机器人 pet 步骤收尾仅介绍入口并以「完成」原地结束，不跳转桌宠', () => {
  const coachSrc = readFileSync(new URL('../src/components/FirstLaunchCoach.tsx', import.meta.url), 'utf8');
  assert.match(coachSrc, /case 'pet':[\s\S]{0,220}点「桌宠」/);
  assert.equal(coachSrc.includes('去看看桌宠'), false);
  assert.equal(coachSrc.includes('onOpenPet'), false);
});

test('地块首次讲解路线 B（S2/S3/S4）播报真实 Token 与破土成长跨度，并映射正确阶梯', () => {
  assert.equal(resolveTileGrowthStage(false, 0.9), 0);
  assert.equal(resolveTileGrowthStage(true, 0.1), 1);
  assert.equal(resolveTileGrowthStage(true, 0.38), 2);
  assert.equal(resolveTileGrowthStage(true, 0.66), 3);
  assert.equal(resolveTileGrowthStage(true, 0.92), 4);

  const s2Msg = tileCoachMessage({
    todayTokens: 320_000,
    tileTokens: 320_000,
    litDays: 1,
    growth: '繁茂',
    lit: true,
    demo: false,
    stage: 2,
  });
  assert.equal(
    s2Msg,
    '哇，今天你已经用了 320,000 Token！你看它刚才从「破土」一路长到了「繁茂」，继续写代码还会接着往上长哦。',
  );

  const s4Msg = tileCoachMessage({
    todayTokens: 6_250_000,
    tileTokens: 6_250_000,
    litDays: 1,
    growth: '奇境',
    lit: true,
    demo: false,
    stage: 4,
    landmarkName: '珊瑚白崖灯塔',
  });
  assert.equal(
    s4Msg,
    '哇，今天你已经用了 6,250,000 Token！刚才一眨眼，它就从「破土」一路长成了满阶奇观「珊瑚白崖灯塔」——你写的每一段代码都长在这儿了。',
  );
});

test('桌宠回主屏「守护告别」终幕双分支台词、按钮与引导音乐交接契约', () => {
  assert.equal(
    farewellCoachMessage(2),
    '好啦，你安心去写代码吧，这里交给我守着！忙完这一阵，过一小时记得回来看看它长高了没有——凌晨 4 点我会帮你把今天的样子好好封存起来。',
  );
  assert.equal(
    farewellCoachMessage(4),
    '今天这块已经长到满阶啦，你安心继续忙，这里有我守着！明天凌晨 4 点后回来，我陪你一起点亮下一块新地皮，攒满 30 块就拼成一整颗星！',
  );

  const coachSrc = readFileSync(new URL('../src/components/FirstLaunchCoach.tsx', import.meta.url), 'utf8');
  assert.ok(coachSrc.includes("'farewell'"), 'FirstLaunchStep 应包含 farewell 终幕');
  assert.ok(coachSrc.includes("'交给你啦'"), '终幕唯一主按钮应为「交给你啦」');
  assert.ok(coachSrc.includes('drawPixelHeart'), '终幕小机器人头顶应以纯 Canvas 绘制像素小爱心');

  const petSrc = readFileSync(new URL('../src/components/CompanionWidget.tsx', import.meta.url), 'utf8');
  assert.ok(petSrc.includes("'回主屏看看'"), '桌宠讲解末步应引导回到主屏');
  assert.ok(petSrc.includes('/?coachFinish=1'), 'Web 桌宠结束应跳转 /?coachFinish=1 进入守护告别终幕');
  assert.ok(petSrc.includes("setJourneyStage('coach')"), '桌宠教学期间应保持引导音乐连贯');

  const studioSrc = readFileSync(new URL('../src/components/LingyuStudio.tsx', import.meta.url), 'utf8');
  assert.ok(studioSrc.includes('coachGrowthReplayStage'), '地块 S2–S4 应支持原位 2.2s 成长快放');
  assert.ok(studioSrc.includes("sp.get('coachFinish') === '1'"), '主屏应识别 ?coachFinish=1 进入守护告别终幕');
  assert.ok(studioSrc.includes("setFirstLaunchStep('farewell')"), '回到主屏后应切入 farewell 终幕');
  assert.ok(
    studioSrc.includes("else if (firstLaunchStep) audio.setJourneyStage('coach');") &&
      studioSrc.includes("else if (stageMode === 'ready') audio.setJourneyStage('home');"),
    '引导音乐应在 farewell 终幕期间保持连贯，仅在点击「交给你啦」清空 firstLaunchStep 后才切换为 home',
  );

  const skillSrc = readFileSync(
    new URL('../../../.agents/skills/lingyu-companion-robot/SKILL.md', import.meta.url),
    'utf8',
  );
  assert.ok(skillSrc.includes('## 全场景形态 × 动作 × 合理性禁忌矩阵'));
  assert.ok(skillSrc.includes('仅限紧贴真实视口物理边界 `0px` 使用'));
});
