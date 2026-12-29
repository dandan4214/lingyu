import {
  DIAGNOSTIC_ERROR_CODES,
  DIAGNOSTIC_EVENT_KINDS,
  DIAGNOSTIC_STAGES,
  DIAGNOSTIC_TARGET_ENDPOINTS,
  isValidDiagnosticId,
  type DiagnosticErrorCode,
  type DiagnosticEventKind,
  type DiagnosticStage,
  type DiagnosticTargetEndpoint,
} from '@lingyu/collector';
import { accountResponse, cloudFailure } from '@/server/cloud';
import {
  queryAdminDiagnostics,
  queryAdminDiagnosticsSummary,
  queryAdminFeedback,
  verifyPrivateDiagAdminToken,
} from '@/server/diagnostics';

export const dynamic = 'force-dynamic';

const STAGE_SET = new Set<string>(DIAGNOSTIC_STAGES);
const ENDPOINT_SET = new Set<string>(DIAGNOSTIC_TARGET_ENDPOINTS);
const CODE_SET = new Set<string>(DIAGNOSTIC_ERROR_CODES);
const KIND_SET = new Set<string>(DIAGNOSTIC_EVENT_KINDS);
const CATEGORY_SET = new Set(['bug', 'missing_tool', 'suggestion']);

/**
 * GET /api/collector/diagnostics/query
 * 私有后台最小权限维护检索接口：
 * - 未配置 LINGYU_DIAG_ADMIN_TOKEN 时严格返回 404（默认关闭）；
 * - 需携带 Authorization: Bearer <LINGYU_DIAG_ADMIN_TOKEN>（常量时间校验）；
 * - view=events（默认）：按 diagId / stage / targetEndpoint / errorCode / eventKind / 时间窗检索结构化诊断；
 * - view=feedback：按 feedbackId / diagId / stage / targetEndpoint / category / 时间窗检索用户反馈；
 * - view=summary：按 UTC 日期、阶段与目标端点聚合故障数、恢复率与 401/429/5xx 分布（供后续工作流复用）。
 */
export async function GET(req: Request) {
  const configured = process.env.LINGYU_DIAG_ADMIN_TOKEN?.trim();
  if (!configured || configured.length < 16) {
    return accountResponse({ error: 'Not Found' }, 404);
  }
  if (!verifyPrivateDiagAdminToken(req)) {
    return accountResponse({ error: 'Unauthorized' }, 401);
  }
  try {
    const sp = new URL(req.url).searchParams;
    const view = sp.get('view')?.trim() || 'events';
    const rawDiagId = sp.get('diagId')?.trim() || null;
    const rawFeedbackId = sp.get('feedbackId')?.trim() || null;
    const rawStage = sp.get('stage')?.trim() || null;
    const rawTarget = sp.get('targetEndpoint')?.trim() || null;
    const rawCode = sp.get('errorCode')?.trim() || null;
    const rawKind = sp.get('eventKind')?.trim() || null;
    const rawCategory = sp.get('category')?.trim() || null;
    const rawSince = sp.get('since')?.trim() || null;
    const rawUntil = sp.get('until')?.trim() || null;
    const rawLimit = Number(sp.get('limit') ?? 50);

    if (rawDiagId && !isValidDiagnosticId(rawDiagId)) {
      return accountResponse({ error: '无效的诊断编号格式' }, 400);
    }
    if (rawStage && !STAGE_SET.has(rawStage)) {
      return accountResponse({ error: '无效的阶段枚举' }, 400);
    }
    if (rawTarget && !ENDPOINT_SET.has(rawTarget)) {
      return accountResponse({ error: '无效的目标端点枚举' }, 400);
    }
    if (rawCode && !CODE_SET.has(rawCode)) {
      return accountResponse({ error: '无效的错误码枚举' }, 400);
    }
    if (rawKind && !KIND_SET.has(rawKind)) {
      return accountResponse({ error: '无效的事件类型枚举' }, 400);
    }
    if (rawCategory && !CATEGORY_SET.has(rawCategory)) {
      return accountResponse({ error: '无效的反馈分类枚举' }, 400);
    }

    const since = rawSince && Number.isFinite(Date.parse(rawSince)) ? new Date(rawSince).toISOString() : null;
    const until = rawUntil && Number.isFinite(Date.parse(rawUntil)) ? new Date(rawUntil).toISOString() : null;
    const limit = Number.isFinite(rawLimit) ? Math.max(1, Math.min(200, Math.round(rawLimit))) : 50;

    if (view === 'summary') {
      const summary = await queryAdminDiagnosticsSummary({ since, until });
      return accountResponse({ ok: true, view: 'summary', ...summary });
    }

    if (view === 'feedback') {
      const items = await queryAdminFeedback({
        feedbackId: rawFeedbackId,
        diagId: rawDiagId,
        stage: rawStage as DiagnosticStage | null,
        targetEndpoint: rawTarget as DiagnosticTargetEndpoint | null,
        category: rawCategory as 'bug' | 'missing_tool' | 'suggestion' | null,
        since,
        until,
        limit,
      });
      return accountResponse({ ok: true, view: 'feedback', count: items.length, items });
    }

    const items = await queryAdminDiagnostics({
      diagId: rawDiagId,
      stage: rawStage as DiagnosticStage | null,
      targetEndpoint: rawTarget as DiagnosticTargetEndpoint | null,
      errorCode: rawCode as DiagnosticErrorCode | null,
      eventKind: rawKind as DiagnosticEventKind | null,
      since,
      until,
      limit,
    });
    return accountResponse({ ok: true, view: 'events', count: items.length, items });
  } catch (error) {
    return cloudFailure(error);
  }
}
