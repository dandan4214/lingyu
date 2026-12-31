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
  assert.doesNotMatch(src, /replayPetCoach|aria-label="重看桌宠讲解"/);
  assert.match(src, /claimFirstPetCoachEntry/);
  assert.equal(src.includes('hasCoachQuery ||'), false);
});

test('桌宠首次讲解按已核验账号记录，旧标记只迁移给一个真实账号', () => {
  const store = new Map<string, string>([[PET_COACH_KEY, '1']]);
  const storage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => { store.set(k, v); },
  };
  assert.equal(claimFirstPetCoachEntry(storage, 'demo', false), null);
  assert.equal(claimFirstPetCoachEntry(storage, 'cloud:a', false), null);
  assert.equal(claimFirstPetCoachEntry(storage, 'cloud:b', true), 'pet-orbit');
  assert.equal(claimFirstPetCoachEntry(storage, 'cloud:b', false), null);
  assert.equal(claimFirstPetCoachEntry(storage, 'cloud:a', true), null);
  assert.equal(claimFirstPetCoachEntry(storage, 'local:default', false), 'pet-drag');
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

test('桌宠讲解在当前视图结束，返回主屏使用独立入口', () => {
  const src = readFileSync(new URL('../src/components/CompanionWidget.tsx', import.meta.url), 'utf8');
  assert.match(src, /case 'pet-back': finishPetCoach\(\); break;/);
  assert.match(src, /if \(window.matchMedia\('\(prefers-reduced-motion: reduce\)'\).matches \|\| !getPetCoachPose\(\)\)/);
  assert.match(src, /returnOrigin=\{petReturnOrigin.current\} onReturned=\{finishPetReturn\}/);
  assert.match(src, /if \(origin\?\.width && origin\.height\) finishPetCoach\(origin\);/);
  assert.doesNotMatch(src, /finishPetCoachToStudio|回主屏看看/);
  assert.match(src, /onClick=\{onReturn\}/);
});

test('主引导在地块收尾，安装邀请复用机器人，桌宠独立打开', () => {
  assert.equal(farewellCoachMessage(2), '好啦，你先去忙吧，这块地我帮你看着。过一小时回来瞧瞧，说不定又长高了一点呢！');
  assert.match(farewellCoachMessage(4), /长到顶.*明天有了新用量/);
  assert.doesNotMatch(farewellCoachMessage(4), /一小时/);

  const coachSrc = readFileSync(new URL('../src/components/FirstLaunchCoach.tsx', import.meta.url), 'utf8');
  assert.match(coachSrc, /step=\{props.step === 'install' \? 'care' : props.step\}/);
  assert.match(coachSrc, /href=\{MAC_DESKTOP_DOWNLOAD_URL\}/);
  assert.match(coachSrc, /installing && layout.packageDock && <CoachInstallPackage/);
  assert.doesNotMatch(coachSrc.slice(coachSrc.indexOf('data-testid="coach-bubble"')), /CoachInstallPackage/);
  const petSrc = readFileSync(new URL('../src/components/CompanionWidget.tsx', import.meta.url), 'utf8');
  assert.doesNotMatch(petSrc, /coachFinish|pending-coach-farewell/);
  const studioSrc = readFileSync(new URL('../src/components/LingyuStudio.tsx', import.meta.url), 'utf8');
  assert.match(studioSrc, /coachSteps.push\('care'/);
  assert.match(studioSrc, /onDownloadStart=\{finishFirstLaunch\}/);
  assert.doesNotMatch(studioSrc, /enterPetCoach|companion\?coach=1/);
  assert.doesNotMatch(studioSrc, /coachFinish|pending-coach-farewell/);

  const skillSrc = readFileSync(
    new URL('../../../.agents/skills/lingyu-companion-robot/SKILL.md', import.meta.url),
    'utf8',
  );
  assert.ok(skillSrc.includes('## 全场景形态 × 动作 × 合理性禁忌矩阵'));
  assert.ok(skillSrc.includes('仅限紧贴真实视口物理边界 `0px` 使用'));
});
