const number = new Intl.NumberFormat('zh-CN');

export function formatCoachTokens(tokens: number): string {
  return number.format(Math.max(0, Math.round(tokens)));
}

/** 将地皮点亮态与 richness 映射到 0(未破土) / 1(S1) / 2(S2) / 3(S3) / 4(S4) */
export function resolveTileGrowthStage(lit: boolean, richness: number): 0 | 1 | 2 | 3 | 4 {
  if (!lit) return 0;
  if (richness >= 0.85) return 4;
  if (richness >= 0.58) return 3;
  if (richness >= 0.3) return 2;
  return 1;
}

export function planetCoachMessage(name: string, shape: string, terrain: string) {
  return `欢迎来到「${name}」！它是一颗${shape}，以${terrain}为主。每次写代码用掉的 Token，都会帮它点亮地块、慢慢长大。跟我去看看今天的地块吧！`;
}

export function tileCoachMessage({
  todayTokens,
  tileTokens,
  litDays,
  growth,
  lit,
  demo,
  localSyncConnected = true,
  stage,
  landmarkName,
}: {
  todayTokens: number;
  tileTokens: number;
  litDays: number;
  growth: string;
  lit: boolean;
  demo: boolean;
  /** 真实模式下当前账号是否已连接到本机用量日志或完成星球码同步 */
  localSyncConnected?: boolean;
  /** 当前地块成长阶梯：0(未破土) / 1(S1) / 2(S2) / 3(S3) / 4(S4) */
  stage?: number;
  /** 当前地块奇观显示名（S4 满阶时播报） */
  landmarkName?: string;
}) {
  if (!demo && !localSyncConnected && todayTokens === 0) {
    return '当前还没连接到你电脑上的本地用量日志，去「个人信息」绑定本机星球码后，今天的代码用量就会自动点亮这块地块！';
  }

  const effectiveStage = typeof stage === 'number' ? stage : lit ? 1 : 0;
  const todayFmt = formatCoachTokens(todayTokens);

  // 路线 B：今日已达 S2 / S3 / S4，配合地块 2.2s 原位成长演变快放给出惊喜赞叹
  if (lit && effectiveStage >= 4) {
    const landmarkLabel = landmarkName?.trim() || growth;
    return `哇，今天你已经用了 ${todayFmt} Token！刚才一眨眼，它就从「破土」一路长成了满阶奇观「${landmarkLabel}」——你写的每一段代码都长在这儿了。`;
  }
  if (lit && effectiveStage >= 2) {
    return `哇，今天你已经用了 ${todayFmt} Token！你看它刚才从「破土」一路长到了「${growth}」，继续写代码还会接着往上长哦。`;
  }

  // 路线 A：今日未破土（S0）或刚破土（S1）
  const today = demo ? '今天的演示用量' : '今天的用量';
  const usage = `${today}是 ${todayFmt} Token。` +
    (todayTokens === tileTokens ? '' : `这块地块记录了 ${formatCoachTokens(tileTokens)} Token。`);
  const progress = lit
    ? `这块长到了「${growth}」。`
    : !demo && todayTokens === 0
      ? '这块还在等着破土，满 1,000 Token 就会破土。'
      : '这块还在等着破土。';
  return `${usage}星球已点亮 ${litDays}/30 块地块，${progress}我会照看它，明天也要继续努力哦！`;
}

/** 进入桌宠前，在今日地块旁交代照看安排。 */
export function farewellCoachMessage(stage: number): string {
  if (stage >= 4) {
    return '今天这块已经长到顶啦！你先忙，今晚我帮你看着。明天有了新用量，咱们再养下一块。';
  }
  return '好啦，你先去忙吧，这块地我帮你看着。过一小时回来瞧瞧，说不定又长高了一点呢！';
}
