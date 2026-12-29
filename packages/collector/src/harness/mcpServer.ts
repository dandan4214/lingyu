import { createInterface } from 'node:readline';
import {
  HOURLY_HARD_CAP,
  type CollectorToolId,
  type DailyHourlySummary,
} from '../parser.ts';
import type { ScanOptions } from '../scanner.ts';
import { HARNESS_ADAPTER_SPECS } from './registry.ts';
import { HarnessSyncEngine, inspectRuntimeLock } from './runtime.ts';

export interface McpToolDefinition {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
  annotations: {
    readOnlyHint: true;
    destructiveHint: false;
    idempotentHint: true;
    openWorldHint: false;
  };
}

export interface McpJsonRpcRequest {
  jsonrpc: '2.0';
  id?: string | number | null;
  method: string;
  params?: Record<string, unknown>;
}

export interface McpJsonRpcResponse {
  jsonrpc: '2.0';
  id: string | number | null;
  result?: unknown;
  error?: { code: number; message: string };
}

export const READONLY_MCP_TOOLS: ReadonlyArray<McpToolDefinition> = [
  {
    name: 'lingyu_get_today_usage',
    description:
      '只读查询今日（按 04:00 切日）归一化 AI Token 用量：仅返回有效成长口径（input + output + cacheCreation，排除 cacheRead）、缓存诊断计数与按工具/模型族汇总，绝不返回代码、提示词、日志或路径。',
    inputSchema: {
      type: 'object',
      properties: {},
      additionalProperties: false,
    },
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    },
  },
  {
    name: 'lingyu_get_30d_usage',
    description:
      '只读查询近 N 天（默认 30 天，按 04:00 切日）归一化用量统计，严格区分今日与前 30 天历史，仅返回日期数字与工具/模型族汇总，绝不触发同步或模型调用。',
    inputSchema: {
      type: 'object',
      properties: {
        days: {
          type: 'integer',
          minimum: 1,
          maximum: 30,
          description: '查询天数（1-30，默认 30）',
        },
      },
      additionalProperties: false,
    },
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    },
  },
  {
    name: 'lingyu_get_harness_status',
    description:
      '只读查询灵屿本地 7 类 Harness 采集绑定与游标健康状态（已脱敏，不含任何凭证、路径或对话内容）。',
    inputSchema: {
      type: 'object',
      properties: {},
      additionalProperties: false,
    },
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    },
  },
];

function summarizeDailyBuckets(buckets: ReadonlyArray<DailyHourlySummary>): Array<{ logicalDate: string; effectiveTokens: number }> {
  const byDate = new Map<string, number>();
  for (const b of buckets) {
    byDate.set(b.logicalDate, (byDate.get(b.logicalDate) ?? 0) + b.tokens);
  }
  return [...byDate.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([logicalDate, effectiveTokens]) => ({ logicalDate, effectiveTokens }));
}

function safeEndpointHost(endpoint: string | null | undefined): string | null {
  if (!endpoint) return null;
  try {
    return new URL(endpoint).host;
  } catch {
    return null;
  }
}

/**
 * 纯函数 MCP 请求处理器（严格只读、绝不写盘、绝不发网、绝不泄露路径/提示词/凭证）
 */
export function handleReadOnlyMcpRequest(
  req: McpJsonRpcRequest,
  options: {
    harnessHome?: string;
    now?: Date;
    scanOptions?: Omit<ScanOptions, 'days' | 'now'>;
  } = {},
): McpJsonRpcResponse | null {
  const id = req.id ?? null;

  if (req.method === 'notifications/initialized' || req.method === 'notifications/cancelled') {
    return null;
  }

  if (req.method === 'initialize') {
    return {
      jsonrpc: '2.0',
      id,
      result: {
        protocolVersion: '2024-11-05',
        capabilities: {
          tools: { listChanged: false },
        },
        serverInfo: {
          name: 'lingyu-readonly-usage-mcp',
          version: '0.1.0',
        },
      },
    };
  }

  if (req.method === 'ping') {
    return { jsonrpc: '2.0', id, result: {} };
  }

  if (req.method === 'tools/list') {
    return {
      jsonrpc: '2.0',
      id,
      result: {
        tools: READONLY_MCP_TOOLS,
      },
    };
  }

  if (req.method === 'tools/call') {
    const params = req.params ?? {};
    const toolName = typeof params.name === 'string' ? params.name : '';
    const args = (params.arguments && typeof params.arguments === 'object' ? params.arguments : {}) as Record<
      string,
      unknown
    >;

    const engine = new HarnessSyncEngine(options.harnessHome);
    const now = options.now ?? new Date();

    if (toolName === 'lingyu_get_today_usage') {
      const { scan, split } = engine.scanOnly({ days: 2, now, scanOptions: options.scanOptions });
      const ins = scan.insights;
      const payload = {
        readonly: true,
        rules: {
          formula: 'input_excluding_cache_read + output + cache_creation',
          cutoffHourLocal: 4,
          hourlyHardCap: HOURLY_HARD_CAP,
          cacheReadExcludedFromGrowth: true,
        },
        todayLogicalDate: split.todayLogicalDate,
        todayEffectiveTokens: ins.todayEffectiveTokens,
        breakdown: {
          inputTokens: ins.todayInputTokens ?? 0,
          outputTokens: ins.todayOutputTokens ?? 0,
          cacheCreationTokens: ins.todayCacheCreationTokens ?? 0,
        },
        cacheReadDiagnostics: {
          cacheReadTokens: ins.todayCacheReadTokens,
          reportedEntries: ins.todayCacheReadReportedEntries ?? 0,
          missingFieldEntries: ins.todayCacheReadMissingEntries ?? 0,
          cacheSavedUsdEstimate: ins.todayCacheSavedUsd ?? 0,
        },
        todayRequestsCount: ins.todayRequestsCount ?? 0,
        burnRatePerMin: ins.burnRatePerMin,
        todayEstimatedUsd: ins.todayEstimatedUsd,
        hourlyToday: ins.hourlyToday ?? Array.from({ length: 24 }, () => 0),
        todayHourlyBuckets: split.todayBuckets,
        byTool: ins.byTool.map((t) => ({
          tool: t.tool,
          effectiveTokens: t.effectiveTokens,
          cacheReadTokens: t.cacheReadTokens,
          entriesCount: t.entriesCount,
          cacheReadReportedEntries: t.cacheReadReportedEntries ?? 0,
          cacheReadMissingEntries: t.cacheReadMissingEntries ?? 0,
        })),
        byModel: ins.byModel.map((m) => ({
          modelFamily: m.modelFamily,
          effectiveTokens: m.effectiveTokens,
          cacheReadTokens: m.cacheReadTokens,
          entriesCount: m.entriesCount,
        })),
        detectedTools: ins.detectedTools,
      };
      return {
        jsonrpc: '2.0',
        id,
        result: {
          content: [{ type: 'text', text: JSON.stringify(payload, null, 2) }],
          structuredContent: payload,
        },
      };
    }

    if (toolName === 'lingyu_get_30d_usage') {
      const rawDays = Number(args.days);
      const days = Number.isFinite(rawDays) ? Math.max(1, Math.min(30, Math.round(rawDays))) : 30;
      const { scan, split } = engine.scanOnly({ days, now, scanOptions: options.scanOptions });
      const ins = scan.insights;
      const historyDaily = summarizeDailyBuckets(split.historyBuckets);
      const todayEffectiveFromBuckets = split.todayBuckets.reduce((s, b) => s + b.tokens, 0);
      const historyEffectiveTotal = historyDaily.reduce((s, d) => s + d.effectiveTokens, 0);

      const payload = {
        readonly: true,
        windowDays: days,
        todayLogicalDate: split.todayLogicalDate,
        today: {
          effectiveTokens: todayEffectiveFromBuckets,
          hourlyBucketsCount: split.todayBuckets.length,
        },
        history: {
          note: '历史数据与今日严格分离，绝不自动点亮第 1 颗正式新星',
          activeDays: historyDaily.length,
          effectiveTokens: historyEffectiveTotal,
          dailyTotals: historyDaily,
        },
        totals: {
          effectiveTokens: ins.totalEffectiveTokens,
          cacheReadTokens: ins.totalCacheReadTokens,
          cacheReadReportedEntries: ins.cacheReadReportedEntries ?? 0,
          cacheReadMissingEntries: ins.cacheReadMissingEntries ?? 0,
          requestsCount: ins.requestsCount ?? 0,
          estimatedUsd: ins.totalEstimatedUsd,
        },
        byTool: ins.byTool.map((t) => ({
          tool: t.tool,
          effectiveTokens: t.effectiveTokens,
          cacheReadTokens: t.cacheReadTokens,
          entriesCount: t.entriesCount,
          cacheReadReportedEntries: t.cacheReadReportedEntries ?? 0,
          cacheReadMissingEntries: t.cacheReadMissingEntries ?? 0,
        })),
        byModel: ins.byModel.map((m) => ({
          modelFamily: m.modelFamily,
          effectiveTokens: m.effectiveTokens,
          cacheReadTokens: m.cacheReadTokens,
          entriesCount: m.entriesCount,
        })),
        detectedTools: ins.detectedTools,
      };
      return {
        jsonrpc: '2.0',
        id,
        result: {
          content: [{ type: 'text', text: JSON.stringify(payload, null, 2) }],
          structuredContent: payload,
        },
      };
    }

    if (toolName === 'lingyu_get_harness_status') {
      const binding = engine.getBinding();
      const state = engine.getState();
      const runtime = inspectRuntimeLock(options.harnessHome);
      const detectedSet = new Set<CollectorToolId>(state.lastDetectedTools);
      const payload = {
        readonly: true,
        bound: Boolean(binding),
        authMode: binding?.authMode ?? null,
        scope: binding?.scope ?? null,
        authStatus: state.authStatus,
        authErrorCode: state.authErrorCode,
        revokedAt: state.revokedAt,
        endpointHost: safeEndpointHost(binding?.endpoint),
        deviceId: binding?.deviceId ?? null,
        bindingLogicalDate: binding?.bindingLogicalDate ?? null,
        accountZone: binding?.accountZone ?? null,
        boundAt: binding?.boundAt ?? null,
        runtimeActive: runtime.alive,
        runtimeOwner: runtime.owner,
        runtimeHeartbeatAt: runtime.heartbeatAt,
        initialHistorySynced: state.initialHistorySynced,
        pendingTodayBucketsCount: Object.keys(state.pendingTodayBuckets).length,
        pendingHistoryBucketsCount: Object.keys(state.pendingHistoryBuckets).length,
        pendingInsightsDirty: state.pendingInsightsDirty,
        committedTodayBucketsCount: Object.keys(state.committedTodayBuckets).length,
        lastSignalAt: state.lastSignalAt,
        lastScannedAt: state.lastScannedAt,
        lastUploadedAt: state.lastUploadedAt,
        retryCount: state.retryCount,
        nextRetryAt: state.nextRetryAtMs ? new Date(state.nextRetryAtMs).toISOString() : null,
        harnesses: HARNESS_ADAPTER_SPECS.map((spec) => ({
          id: spec.id,
          displayName: spec.displayName,
          triggerMode: spec.triggerMode,
          officialEvents: spec.officialEvents,
          requiresLocalCollector: spec.requiresLocalCollector,
          detectedInLastScan: detectedSet.has(spec.id),
        })),
      };
      return {
        jsonrpc: '2.0',
        id,
        result: {
          content: [{ type: 'text', text: JSON.stringify(payload, null, 2) }],
          structuredContent: payload,
        },
      };
    }

    return {
      jsonrpc: '2.0',
      id,
      error: { code: -32601, message: `Unknown read-only tool: ${toolName}` },
    };
  }

  return {
    jsonrpc: '2.0',
    id,
    error: { code: -32601, message: `Method not found: ${req.method}` },
  };
}

/**
 * 启动 stdio JSON-RPC 2.0 只读 MCP 服务（严格仅限本机 stdio，绝不监听公网端口）
 */
export function startReadOnlyMcpStdioServer(options: {
  harnessHome?: string;
  scanOptions?: Omit<ScanOptions, 'days' | 'now'>;
} = {}): void {
  const rl = createInterface({ input: process.stdin, crlfDelay: Infinity });
  rl.on('line', (line) => {
    const trimmed = line.trim();
    if (!trimmed) return;
    let parsed: McpJsonRpcRequest;
    try {
      parsed = JSON.parse(trimmed) as McpJsonRpcRequest;
    } catch {
      process.stdout.write(
        JSON.stringify({
          jsonrpc: '2.0',
          id: null,
          error: { code: -32700, message: 'Parse error' },
        }) + '\n',
      );
      return;
    }
    const resp = handleReadOnlyMcpRequest(parsed, options);
    if (resp) {
      process.stdout.write(JSON.stringify(resp) + '\n');
    }
  });
}
