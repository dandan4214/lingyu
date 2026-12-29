#!/usr/bin/env node
/**
 * 灵屿私有结构化诊断、用户反馈与聚合指标最小权限查询脚本
 * 用法：
 *   node scripts/query_diagnostics.mjs [--view events|feedback|summary] [--diag-id LYD-...] [--feedback-id fb_...] [--stage upload] [--target usage_hourly] [--code UPLOAD_NETWORK_ERROR] [--category bug] [--since 2026-12-29T00:00:00Z] [--until ...] [--limit 50] [--local-file ...]
 *   或配置环境变量 LINGYU_DIAG_ENDPOINT + LINGYU_DIAG_ADMIN_TOKEN 查询私有维护 API。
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
  const view = readFlag(argv, '--view') || 'events';
  const diagId = readFlag(argv, '--diag-id');
  const feedbackId = readFlag(argv, '--feedback-id');
  const stage = readFlag(argv, '--stage');
  const targetEndpoint = readFlag(argv, '--target');
  const errorCode = readFlag(argv, '--code');
  const eventKind = readFlag(argv, '--kind');
  const category = readFlag(argv, '--category');
  const since = readFlag(argv, '--since');
  const until = readFlag(argv, '--until');
  const limit = Math.max(1, Math.min(200, Number(readFlag(argv, '--limit')) || 50));
  const localFile = readFlag(argv, '--local-file');

  const endpoint = readFlag(argv, '--endpoint') ?? process.env.LINGYU_DIAG_ENDPOINT;
  const adminToken = process.env.LINGYU_DIAG_ADMIN_TOKEN;

  if (endpoint && adminToken) {
    const url = new URL('/api/collector/diagnostics/query', endpoint);
    url.searchParams.set('view', view);
    if (diagId) url.searchParams.set('diagId', diagId);
    if (feedbackId) url.searchParams.set('feedbackId', feedbackId);
    if (stage) url.searchParams.set('stage', stage);
    if (targetEndpoint) url.searchParams.set('targetEndpoint', targetEndpoint);
    if (errorCode) url.searchParams.set('errorCode', errorCode);
    if (eventKind) url.searchParams.set('eventKind', eventKind);
    if (category) url.searchParams.set('category', category);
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

  const dataDir = process.env.LINGYU_DATA_DIR || '.lingyu-data';
  const sinceMs = since ? Date.parse(since) : Number.NaN;
  const untilMs = until ? Date.parse(until) : Number.NaN;

  if (view === 'feedback') {
    const fbPath = path.resolve(localFile || path.join(dataDir, 'feedback.jsonl'));
    if (!fs.existsSync(fbPath)) {
      console.log(JSON.stringify({ ok: true, view: 'feedback', count: 0, items: [] }, null, 2));
      return;
    }
    const items = fs
      .readFileSync(fbPath, 'utf8')
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean)
      .map((l) => {
        try {
          return JSON.parse(l);
        } catch {
          return null;
        }
      })
      .filter(Boolean)
      .filter((rec) => {
        const fid = rec.feedbackId || rec.id;
        if (feedbackId && fid !== feedbackId) return false;
        if (diagId && rec.diagId !== diagId) return false;
        if (stage && rec.diagStage !== stage) return false;
        if (targetEndpoint && rec.targetEndpoint !== targetEndpoint) return false;
        if (category && rec.category !== category) return false;
        const t = Date.parse(rec.createdAt);
        if (Number.isFinite(sinceMs) && t < sinceMs) return false;
        if (Number.isFinite(untilMs) && t > untilMs) return false;
        return true;
      })
      .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
      .slice(0, limit);
    console.log(JSON.stringify({ ok: true, view: 'feedback', count: items.length, items }, null, 2));
    return;
  }

  const targetPath = path.resolve(localFile || path.join(dataDir, 'collector-diagnostics.json'));
  if (!fs.existsSync(targetPath)) {
    console.log(JSON.stringify({ ok: true, view, count: 0, items: [] }, null, 2));
    return;
  }
  const rows = JSON.parse(fs.readFileSync(targetPath, 'utf8'));
  const items = (Array.isArray(rows) ? rows : [])
    .filter((rec) => {
      if (diagId && rec.diagId !== diagId && rec.resolvedDiagId !== diagId) return false;
      if (stage && rec.stage !== stage) return false;
      if (targetEndpoint && rec.targetEndpoint !== targetEndpoint) return false;
      if (errorCode && rec.errorCode !== errorCode) return false;
      if (eventKind && rec.eventKind !== eventKind) return false;
      const t = Date.parse(rec.lastSeenAt);
      if (Number.isFinite(sinceMs) && t < sinceMs) return false;
      if (Number.isFinite(untilMs) && t > untilMs) return false;
      return true;
    })
    .sort((a, b) => Date.parse(b.lastSeenAt) - Date.parse(a.lastSeenAt))
    .slice(0, limit);

  console.log(JSON.stringify({ ok: true, view: 'events', count: items.length, items }, null, 2));
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : String(err));
  process.exitCode = 1;
});
