import {
  DIAGNOSTIC_ERROR_CODES,
  DIAGNOSTIC_EVENT_KINDS,
  DIAGNOSTIC_STAGES,
  isValidDiagnosticId,
  type DiagnosticErrorCode,
  type DiagnosticEventKind,
  type DiagnosticStage,
} from '@lingyu/collector';
import { accountResponse, cloudFailure } from '@/server/cloud';
import { queryAdminDiagnostics, verifyPrivateDiagAdminToken } from '@/server/diagnostics';

export const dynamic = 'force-dynamic';

const STAGE_SET = new Set<string>(DIAGNOSTIC_STAGES);
const CODE_SET = new Set<string>(DIAGNOSTIC_ERROR_CODES);
const KIND_SET = new Set<string>(DIAGNOSTIC_EVENT_KINDS);

/**
 * GET /api/collector/diagnostics/query
 * 私有后台最小权限检索接口：
 * - 未配置 LINGYU_DIAG_ADMIN_TOKEN 时严格返回 404（默认关闭）；
 * - 需携带 Authorization: Bearer <LINGYU_DIAG_ADMIN_TOKEN>（常量时间校验）；
 * - 支持按 diagId / stage / errorCode / eventKind / since / until / limit 排序检索，绝不返回敏感隐私。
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
    const rawDiagId = sp.get('diagId')?.trim() || null;
    const rawStage = sp.get('stage')?.trim() || null;
    const rawCode = sp.get('errorCode')?.trim() || null;
    const rawKind = sp.get('eventKind')?.trim() || null;
    const rawSince = sp.get('since')?.trim() || null;
    const rawUntil = sp.get('until')?.trim() || null;
    const rawLimit = Number(sp.get('limit') ?? 50);

    if (rawDiagId && !isValidDiagnosticId(rawDiagId)) {
      return accountResponse({ error: '无效的诊断编号格式' }, 400);
    }
    if (rawStage && !STAGE_SET.has(rawStage)) {
      return accountResponse({ error: '无效的阶段枚举' }, 400);
    }
    if (rawCode && !CODE_SET.has(rawCode)) {
      return accountResponse({ error: '无效的错误码枚举' }, 400);
    }
    if (rawKind && !KIND_SET.has(rawKind)) {
      return accountResponse({ error: '无效的事件类型枚举' }, 400);
    }

    const items = await queryAdminDiagnostics({
      diagId: rawDiagId,
      stage: rawStage as DiagnosticStage | null,
      errorCode: rawCode as DiagnosticErrorCode | null,
      eventKind: rawKind as DiagnosticEventKind | null,
      since: rawSince && Number.isFinite(Date.parse(rawSince)) ? new Date(rawSince).toISOString() : null,
      until: rawUntil && Number.isFinite(Date.parse(rawUntil)) ? new Date(rawUntil).toISOString() : null,
      limit: Number.isFinite(rawLimit) ? Math.max(1, Math.min(200, Math.round(rawLimit))) : 50,
    });
    return accountResponse({ ok: true, count: items.length, items });
  } catch (error) {
    return cloudFailure(error);
  }
}
