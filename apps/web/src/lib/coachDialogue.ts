const number = new Intl.NumberFormat('zh-CN');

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
}: {
  todayTokens: number;
  tileTokens: number;
  litDays: number;
  growth: string;
  lit: boolean;
  demo: boolean;
  /** 真实模式下当前账号是否已连接到本机用量日志或完成星球码同步 */
  localSyncConnected?: boolean;
}) {
  if (!demo && !localSyncConnected && todayTokens === 0) {
    return '当前还没连接到你电脑上的本地用量日志，去「个人信息」绑定本机星球码后，今天的代码用量就会自动点亮这块地块！';
  }
  const today = demo ? '今天的演示用量' : '今天的用量';
  const usage = `${today}是 ${number.format(todayTokens)} Token。` +
    (todayTokens === tileTokens ? '' : `这块地块记录了 ${number.format(tileTokens)} Token。`);
  const progress = lit
    ? `这块长到了「${growth}」。`
    : !demo && todayTokens === 0
      ? '这块还在等着破土，满 1,000 Token 就会破土。'
      : '这块还在等着破土。';
  return `${usage}星球已点亮 ${litDays}/30 块地块，${progress}我会照看它，明天也要继续努力哦！`;
}
