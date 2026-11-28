#!/usr/bin/env node
import { scanLocalUsage } from './scanner.ts';

function parseArgs(argv: string[]) {
  let endpoint = process.env.LINGYU_ENDPOINT ?? 'http://localhost:3840';
  let days = 30;
  let dryRun = false;

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]!;
    if (arg === '--dry-run') {
      dryRun = true;
    } else if (arg === '--endpoint' && argv[i + 1]) {
      endpoint = argv[++i]!;
    } else if (arg === '--days' && argv[i + 1]) {
      days = Number(argv[++i]) || 30;
    }
  }
  return { endpoint: endpoint.replace(/\/+$/, ''), days, dryRun };
}

function fmt(n: number): string {
  return n >= 1e6 ? `${(n / 1e6).toFixed(2)}M` : n >= 1e3 ? `${(n / 1e3).toFixed(1)}k` : `${n}`;
}

async function main() {
  const { endpoint, days, dryRun } = parseArgs(process.argv.slice(2));
  console.log(`🔍 正在扫描本机最近 ${days} 天 Claude Code / Codex 日志（严格排除 cache read，仅汇总匿名小时数字）...`);

  const scan = scanLocalUsage({ days });
  const uniqueDays = new Set(scan.buckets.map((b) => b.logicalDate)).size;

  console.log(
    `📦 扫描完成：Claude 日志 ${scan.claudeFilesScanned} 份 · Codex 日志 ${scan.codexFilesScanned} 份 · ` +
      `有效小时桶 ${scan.buckets.length} 个（覆盖 ${uniqueDays} 天，累计 ${fmt(scan.totalEffectiveTokens)} 有效 Token）`,
  );

  if (scan.buckets.length === 0) {
    console.log('ℹ️  未检测到最近的有效 Token 日志。你也可以直接在灵屿页面右侧使用「手动录入今日 Token」。');
    return;
  }

  if (dryRun) {
    console.log('🧪 --dry-run 模式，以下为待上传匿名小时桶预览（前 10 条）：');
    console.table(scan.buckets.slice(0, 10));
    return;
  }

  const url = `${endpoint}/api/usage/hourly`;
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ buckets: scan.buckets, mode: 'set' }),
  });

  if (!res.ok) {
    const txt = await res.text();
    throw new Error(`上报失败 (${res.status}): ${txt}`);
  }

  const data = (await res.json()) as {
    newlyLitCount: number;
    updatedDates: string[];
    snapshot: { litDays: number; todayTokens: number; totalTokens: number; planetSeed: string };
  };

  console.log(
    `✅ 同步成功！星球 ${data.snapshot.planetSeed} 当前已点亮 ${data.snapshot.litDays} / 30 块地皮` +
      `（本次新破土 ${data.newlyLitCount} 块 · 今日有效 Token ${fmt(data.snapshot.todayTokens)} · 累计 ${fmt(data.snapshot.totalTokens)}）`,
  );
}

main().catch((err) => {
  console.error('❌ 灵屿采集器同步失败：', err instanceof Error ? err.message : err);
  process.exit(1);
});
