#!/usr/bin/env node
import { scanLocalUsage } from './scanner.ts';

function parseArgs(argv: string[]) {
  let endpoint = process.env.LINGYU_ENDPOINT ?? 'http://127.0.0.1:3840';
  let days = 30;
  let dryRun = false;
  let syncToken = process.env.LINGYU_SYNC_TOKEN ?? '';
  let accountId = process.env.LINGYU_ACCOUNT_ID ?? '';

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]!;
    if (arg === '--dry-run') {
      dryRun = true;
    } else if (arg === '--endpoint' && argv[i + 1]) {
      endpoint = argv[++i]!;
    } else if (arg === '--days' && argv[i + 1]) {
      days = Number(argv[++i]) || 30;
    } else if (arg === '--token' && argv[i + 1]) {
      syncToken = argv[++i]!;
    } else if (arg === '--account' && argv[i + 1]) {
      accountId = argv[++i]!;
    }
  }
  return { endpoint: endpoint.replace(/\/+$/, ''), days, dryRun, syncToken: syncToken.trim(), accountId: accountId.trim() };
}

function fmt(n: number): string {
  return n >= 1e6 ? `${(n / 1e6).toFixed(2)}M` : n >= 1e3 ? `${(n / 1e3).toFixed(1)}k` : `${n}`;
}

async function main() {
  const { endpoint, days, dryRun, syncToken, accountId } = parseArgs(process.argv.slice(2));
  console.log(`🔍 正在扫描本机最近 ${days} 天 AI 编程工具日志（严格排除 cache read，仅汇总匿名小时数字）...`);

  const scan = scanLocalUsage({ days });
  const uniqueDays = new Set(scan.buckets.map((b) => b.logicalDate)).size;

  console.log(
    `📦 扫描完成：Claude ${scan.claudeFilesScanned} · Codex ${scan.codexFilesScanned} · Antigravity ${scan.antigravityFilesScanned} · WorkBuddy ${scan.workbuddyFilesScanned} · Gemini ${scan.geminiFilesScanned} · OpenCode ${scan.opencodeFilesScanned} · Cline ${scan.clineFilesScanned} · ` +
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
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (syncToken) headers['x-lingyu-token'] = syncToken;
  else if (accountId) headers['x-lingyu-account'] = accountId;

  const res = await fetch(url, {
    method: 'POST',
    headers,
    body: JSON.stringify({ buckets: scan.buckets, mode: 'set', usageInsights: scan.insights }),
  });

  if (!res.ok) {
    const txt = await res.text();
    throw new Error(`上报失败 (${res.status}): ${txt}`);
  }

  const data = (await res.json()) as {
    newlyLitCount: number;
    updatedDates: string[];
    skippedArchivedCount?: number;
    memoryPlanetCreated?: { planetName: string; litDays: number; totalTokens: number } | null;
    snapshot: { planetNumber: number; litDays: number; todayTokens: number; totalTokens: number; planetSeed: string };
  };

  if (data.memoryPlanetCreated) {
    console.log(
      `🎞️ 首次同步发现 ${data.memoryPlanetCreated.litDays} 天历史足迹（${fmt(data.memoryPlanetCreated.totalTokens)} Token），` +
        `已自动凝结为 0 号「${data.memoryPlanetCreated.planetName}」收藏进个人星系！今天起正式启程第 1 颗星球 🌱`,
    );
  }

  const skippedHint =
    data.skippedArchivedCount && data.skippedArchivedCount > 0
      ? ` · 已跳过 ${data.skippedArchivedCount} 个已归档历史桶`
      : '';
  console.log(
    `✅ 同步成功！第 ${data.snapshot.planetNumber} 颗星球 ${data.snapshot.planetSeed} 当前已点亮 ${data.snapshot.litDays} / 30 块地皮` +
      `（本次新破土 ${data.newlyLitCount} 块 · 今日有效 Token ${fmt(data.snapshot.todayTokens)} · 累计 ${fmt(data.snapshot.totalTokens)}${skippedHint}）`,
  );
}

main().catch((err) => {
  console.error('❌ 灵屿采集器同步失败：', err instanceof Error ? err.message : err);
  process.exit(1);
});
