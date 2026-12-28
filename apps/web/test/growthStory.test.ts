import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  ACT4_DIVE_DURATION_MS,
  INITIAL_STORY_STATE,
  reduceStoryState,
  STORY_ACTS,
} from '../src/lib/growthStory.ts';

test('STORY_ACTS：四幕大白话文案准确、明确不读不传代码、第 4 幕无多余小字且 0 系统 Emoji', () => {
  assert.equal(STORY_ACTS.length, 4);

  assert.equal(STORY_ACTS[0]!.headline, '采集今天的 Token 消耗，点亮这块土地');
  assert.equal(STORY_ACTS[0]!.subtext, '只计数字，不读也不传任何代码内容');
  assert.equal(STORY_ACTS[0]!.hotspotLabel, '点击水滴');

  assert.equal(STORY_ACTS[1]!.headline, '今天 Token 越多，岛上的风景越丰富');
  assert.equal(STORY_ACTS[1]!.subtext, '同一天的用量持续累积，最高长成完整奇观');
  assert.equal(STORY_ACTS[1]!.hotspotLabel, '点击小岛');

  assert.equal(STORY_ACTS[2]!.headline, '攒够 30 块地形，领取你的专属星球');
  assert.equal(STORY_ACTS[2]!.subtext, '每天一块不同地貌，满 30 块收进个人星系');
  assert.equal(STORY_ACTS[2]!.hotspotLabel, '点击小岛');

  assert.equal(STORY_ACTS[3]!.headline, '现在，开启你的第一颗星球');
  assert.equal(STORY_ACTS[3]!.subtext, undefined);
  assert.equal(STORY_ACTS[3]!.hotspotLabel, '点击星球');

  // 确认 0 系统 Emoji
  const emojiRe = /\p{Extended_Pictographic}/u;
  for (const act of STORY_ACTS) {
    assert.equal(emojiRe.test(act.headline), false);
    assert.equal(emojiRe.test(act.hotspotLabel), false);
    if (act.subtext) {
      assert.equal(emojiRe.test(act.subtext), false);
    }
  }
});

test('reduceStoryState：纯手动四幕推进，每幕播完停在下一幕待机态（绝不自动连播），第 4 幕俯冲后直接 finished', () => {
  let state = INITIAL_STORY_STATE;
  assert.deepEqual(state, { act: 0, phase: 'ready', finished: false });

  // 第 1 幕：点击水滴 → playing → 播完停在第 2 幕 ready
  state = reduceStoryState(state, { type: 'click' });
  assert.deepEqual(state, { act: 0, phase: 'playing', finished: false });
  // 播放中重复点击被忽略
  assert.deepEqual(reduceStoryState(state, { type: 'click' }), state);

  state = reduceStoryState(state, { type: 'media-ended' });
  assert.deepEqual(state, { act: 1, phase: 'ready', finished: false });

  // 第 2 幕：点击小岛 → playing → 播完停在第 3 幕 ready
  state = reduceStoryState(state, { type: 'click' });
  assert.deepEqual(state, { act: 1, phase: 'playing', finished: false });
  state = reduceStoryState(state, { type: 'media-ended' });
  assert.deepEqual(state, { act: 2, phase: 'ready', finished: false });

  // 第 3 幕：点击小岛 → playing → 播完停在第 4 幕 ready
  state = reduceStoryState(state, { type: 'click' });
  assert.deepEqual(state, { act: 2, phase: 'playing', finished: false });
  state = reduceStoryState(state, { type: 'media-ended' });
  assert.deepEqual(state, { act: 3, phase: 'ready', finished: false });

  // 第 4 幕：点击星球 → 约 0.75s 俯冲 playing → 结束瞬间 finished = true 直接触发 onFinish
  assert.ok(ACT4_DIVE_DURATION_MS >= 650 && ACT4_DIVE_DURATION_MS <= 900);
  state = reduceStoryState(state, { type: 'click' });
  assert.deepEqual(state, { act: 3, phase: 'playing', finished: false });
  state = reduceStoryState(state, { type: 'media-ended' });
  assert.deepEqual(state, { act: 3, phase: 'ready', finished: true });
});

test('reduceStoryState：reducedMotion 下点击直接切幕，第 4 幕点击直接 finished', () => {
  let state = INITIAL_STORY_STATE;
  state = reduceStoryState(state, { type: 'click', reducedMotion: true });
  assert.deepEqual(state, { act: 1, phase: 'ready', finished: false });
  state = reduceStoryState(state, { type: 'click', reducedMotion: true });
  assert.deepEqual(state, { act: 2, phase: 'ready', finished: false });
  state = reduceStoryState(state, { type: 'click', reducedMotion: true });
  assert.deepEqual(state, { act: 3, phase: 'ready', finished: false });
  state = reduceStoryState(state, { type: 'click', reducedMotion: true });
  assert.deepEqual(state, { act: 3, phase: 'ready', finished: true });
});

test('GrowthStoryStage 源码静态防回归：彻底无视频、无自动连播定时器与「下一步」按钮', () => {
  const src = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/GrowthStoryStage.tsx'),
    'utf8',
  );
  // 剥离块注释与行注释，仅校验实际运行代码与渲染文案
  const codeOnly = src
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/^\s*\/\/.*$/gm, '');
  assert.equal(codeOnly.includes('<video'), false);
  assert.equal(codeOnly.includes('.mp4'), false);
  assert.equal(codeOnly.includes('autoAdvanceTimerRef'), false);
  assert.equal(codeOnly.includes('下一步'), false);
  assert.equal(codeOnly.includes('landingDioramaRef'), false);
  assert.ok(codeOnly.includes('#13192b'));
  assert.ok(codeOnly.includes('DioramaRenderer'));
  assert.ok(codeOnly.includes('PlanetRenderer'));
  assert.ok(codeOnly.includes('giant-banyan-treehouse'));
  assert.ok(codeOnly.includes("'land'"));
});
