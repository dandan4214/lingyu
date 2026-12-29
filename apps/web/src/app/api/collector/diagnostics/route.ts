import {
  accountResponse,
  cloudEnabled,
  cloudFailure,
  extractCloudSyncToken,
} from '@/server/cloud';
import { ingestClientDiagnostics, listOwnDiagnostics } from '@/server/diagnostics';
import { verifyLocalWriteRequest } from '@/server/requestGuard';

export const dynamic = 'force-dynamic';

/**
 * GET /api/collector/diagnostics
 * 返回当前登录用户本人（或本机存档）最近的结构化同步诊断状态（仅安全枚举与诊断编号）
 */
export async function GET(req: Request) {
  try {
    const rawLimit = Number(new URL(req.url).searchParams.get('limit') ?? 10);
    const limit = Number.isFinite(rawLimit) ? Math.max(1, Math.min(30, Math.round(rawLimit))) : 10;
    const items = await listOwnDiagnostics(limit);
    return accountResponse({ ok: true, items });
  } catch (error) {
    return cloudFailure(error);
  }
}

/**
 * POST /api/collector/diagnostics
 * 第一方结构化诊断上报（设备级 usage:write 凭证或已登录会话）：
 * - 严格白名单过滤，拒绝任何明文错误、堆栈、路径、命令、邮箱、凭证或用量数字；
 * - 被撤销设备严格返回 401 DEVICE_REVOKED，绝不能借上报重新获权；
 * - 限流返回 429，不阻塞或影响用量同步。
 */
export async function POST(req: Request) {
  const syncToken = cloudEnabled() ? extractCloudSyncToken(req) : null;
  if (!syncToken) {
    const guard = verifyLocalWriteRequest(req, { allowSyncToken: !cloudEnabled() });
    if (!guard.ok) {
      return accountResponse({ error: guard.error }, guard.status);
    }
  }
  try {
    const body = (await req.json()) as {
      deviceId?: string;
      events?: unknown[];
    };
    const result = await ingestClientDiagnostics({
      rawEvents: body?.events,
      deviceId: typeof body?.deviceId === 'string' ? body.deviceId : null,
      syncToken,
    });
    return accountResponse(result);
  } catch (error) {
    if (error instanceof SyntaxError) {
      return accountResponse({ error: '请求体 JSON 格式错误', code: 'SERVER_INVALID_PAYLOAD' }, 400);
    }
    return cloudFailure(error);
  }
}
