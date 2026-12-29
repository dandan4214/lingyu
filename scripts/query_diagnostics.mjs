#!/usr/bin/env node
/**
 * 灵屿私有结构化诊断最小权限查询脚本（支持本地存档 JSON 或私有 API / Supabase service_role RPC）
 * 用法：
 *   node scripts/query_diagnostics.mjs [--diag-id LYD-...] [--stage upload] [--code UPLOAD_NETWORK_ERROR] [--since 2026-12-29T00:00:00Z] [--until ...] [--limit 50] [--local-file .lingyu-data/collector-diagnostics.json]
 *   或通过环境变量 LINGYU_DIAG_ENDPOINT + LINGYU_DIAG_ADMIN_TOKEN 查询私有 API。
 */
import fs from 'node:fs';
import path from 'node:path';

function readFlag(argv, name) {
  for (let i = 0; i < argv.length; i++) {
    const cur = argv[i];
    if (cur === name && argv[i + 1] !== undefined) return argv[i + 1];
    if (cur.startsWith(`${name}=`)) return cur.slice(name.length + 1);
  }
  return undefined;
}

async function main() {
  const argv = process.argv.slice(2);
  const diagId = readFlag(argv, '--diag-id');
  const stage = readFlag(argv, '--stage');
  const errorCode = readFlag(argv, '--code');
  const eventKind = readFlag(argv, '--kind');
  const since = readFlag(argv, '--since');
  const until = readFlag(argv, '--until');
  const limit = Math.max(1, Math.min(200, Number(readFlag(argv, '--limit')) || 50));
  const localFile = readFlag(argv, '--local-file');

  const endpoint = readFlag(argv, '--endpoint') ?? process.env.LINGYU_DIAG_ENDPOINT;
  const adminToken = process.env.LINGYU_DIAG_ADMIN_TOKEN;

  if (endpoint && adminToken) {
    const url = new URL('/api/collector/diagnostics/query', endpoint);
    if (diagId) url.searchParams.set('diagId', diagId);
    if (stage) url.searchParams.set('stage', stage);
    if (errorCode) url.searchParams.set('errorCode', errorCode);
    if (eventKind) url.searchParams.set('eventKind', eventKind);
    if (since) url.searchParams.set('since', since);
    if (until) url.searchParams.set('until', until);
    url.searchParams.set('limit', String(limit));

    const res = await fetch(url, {
      headers: { Authorization: `Bearer ${adminToken}` },
      signal: AbortSignal.timeout(10_000),
    });
    const body = await res.json().catch(() => null);
    if (!res.ok) {
      console.error(`查询失败 (HTTP ${res.status}):`, body?.error ?? 'unknown');
      process.exitCode = 1;
      return;
    }
    console.log(JSON.stringify(body, null, 2));
    return;
  }

  const targetPath = path.resolve(
    localFile || path.join(process.env.LINGYU_DATA_DIR || '.lingyu-data', 'collector-diagnostics.json'),
  );
  if (!fs.existsSync(targetPath)) {
    console.log(JSON.stringify({ ok: true, count: 0, items: [] }, null, 2));
    return;
  }
  const rows = JSON.parse(fs.readFileSync(targetPath, 'utf8'));
  const sinceMs = since ? Date.parse(since) : Number.NaN;
  const untilMs = until ? Date.parse(until) : Number.NaN;
  const items = (Array.isArray(rows) ? rows : [])
    .filter((rec) => {
      if (diagId && rec.diagId !== diagId && rec.resolvedDiagId !== diagId) return false;
      if (stage && rec.stage !== stage) return false;
      if (errorCode && rec.errorCode !== errorCode) return false;
      if (eventKind && rec.eventKind !== eventKind) return false;
      const t = Date.parse(rec.lastSeenAt);
      if (Number.isFinite(sinceMs) && t < sinceMs) return false;
      if (Number.isFinite(untilMs) && t > untilMs) return false;
      return true;
    })
    .sort((a, b) => Date.parse(b.lastSeenAt) - Date.parse(a.lastSeenAt))
    .slice(0, limit);

  console.log(JSON.stringify({ ok: true, count: items.length, items }, null, 2));
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : String(err));
  process.exitCode = 1;
});
