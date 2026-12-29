import type { CollectorToolId } from '@lingyu/collector';

export interface CloudSyncCommandPayload {
  syncToken: string;
  expiresAt: string | null;
  origin: string;
  command: string;
  previewCommand: string;
  aiPrompt: string;
  accountId: string;
  email: string | null;
}

export interface BridgeSyncDetectionResult {
  synced: boolean;
  detectedTools: CollectorToolId[];
  todayEffectiveTokens: number;
  lastSyncAt: string | null;
}

export function normalizeServerOrigin(rawOrigin: string): string {
  const trimmed = rawOrigin.trim().replace(/\/+$/, '');
  return trimmed || 'https://lingyu.dandantv.site';
}

export function buildCloudBridgeCommand(origin: string, syncToken: string): string {
  const base = normalizeServerOrigin(origin);
  return `curl -fsSL ${base}/api/sync-script | node - --token ${syncToken} --server ${base}`;
}

export function buildCloudBridgePreviewCommand(origin: string): string {
  const base = normalizeServerOrigin(origin);
  return `curl -fsSL ${base}/api/sync-script | node - --token <你的专属凭证> --server ${base}`;
}

export function buildCloudBridgeAiPrompt(origin: string, syncToken: string): string {
  const command = buildCloudBridgeCommand(origin, syncToken);
  return [
    '帮我把本机 AI 编程工具的 Token 用量同步到灵屿（仅统计数字，绝不上传代码或对话原文）。',
    '你可以先查看脚本源码确认安全，然后直接帮我运行下面这条命令：',
    command,
  ].join('\n');
}

/**
 * 对比轮询前后的快照，判断云端是否已收到来自用户本机的新一次同步。
 * 只要 lastSyncAt 晚于基线，或 detectedTools / todayTokens 出现新增，即视为同步到达。
 */
export function detectBridgeSyncArrival(params: {
  baselineSyncAt: string | null;
  baselineTodayTokens: number;
  baselineToolsCount: number;
  snapshot: {
    lastSyncAt?: string | null;
    todayTokens?: number;
    usageInsights?: {
      updatedAt?: string;
      todayEffectiveTokens?: number;
      detectedTools?: CollectorToolId[];
    } | null;
  } | null;
}): BridgeSyncDetectionResult {
  const snap = params.snapshot;
  if (!snap) {
    return {
      synced: false,
      detectedTools: [],
      todayEffectiveTokens: 0,
      lastSyncAt: null,
    };
  }
  const latestSyncAt = snap.lastSyncAt ?? snap.usageInsights?.updatedAt ?? null;
  const detectedTools = Array.isArray(snap.usageInsights?.detectedTools)
    ? snap.usageInsights.detectedTools
    : [];
  const todayEffectiveTokens = Math.max(
    Number(snap.usageInsights?.todayEffectiveTokens ?? 0) || 0,
    Number(snap.todayTokens ?? 0) || 0,
  );

  const syncAtChanged =
    Boolean(latestSyncAt) &&
    latestSyncAt !== params.baselineSyncAt &&
    (!params.baselineSyncAt || Date.parse(latestSyncAt!) > Date.parse(params.baselineSyncAt));
  const tokensIncreased = todayEffectiveTokens > params.baselineTodayTokens;
  const toolsIncreased = detectedTools.length > params.baselineToolsCount;

  return {
    synced: syncAtChanged || tokensIncreased || toolsIncreased,
    detectedTools,
    todayEffectiveTokens,
    lastSyncAt: latestSyncAt,
  };
}
