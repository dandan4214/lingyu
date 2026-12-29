import { NextRequest } from 'next/server';
import {
  DIAGNOSTIC_STAGES,
  DIAGNOSTIC_TARGET_ENDPOINTS,
  isValidDiagnosticId,
  type DiagnosticStage,
  type DiagnosticTargetEndpoint,
} from '@lingyu/collector';
import { accountResponse, cloudFailure } from '@/server/cloud';
import { submitUserFeedback } from '@/server/diagnostics';
import { verifyLocalWriteRequest } from '@/server/requestGuard';

export const dynamic = 'force-dynamic';

const VALID_CATEGORIES = new Set(['bug', 'missing_tool', 'suggestion']);
const VALID_STAGES = new Set<string>(DIAGNOSTIC_STAGES);
const VALID_ENDPOINTS = new Set<string>(DIAGNOSTIC_TARGET_ENDPOINTS);
const VALID_SURFACES = new Set(['binding', 'studio_status', 'settings', 'profile', 'web']);

/**
 * POST /api/feedback
 * 接收用户主动确认并提交的反馈：
 * - 云端配置模式持久写入第一方 Supabase `user_feedback`（不假报成功、幂等防重、支持已登录与未登录体验、无公开读权限）；
 * - 纯本机模式兼容写入 `.lingyu-data/feedback.jsonl`（同样支持幂等防重与诊断关联）。
 */
export async function POST(req: NextRequest) {
  const guard = verifyLocalWriteRequest(req);
  if (!guard.ok) {
    return accountResponse({ error: guard.error }, guard.status);
  }

  try {
    const body = (await req.json()) as {
      category?: string;
      content?: string;
      contact?: string;
      diagId?: string;
      diagStage?: string;
      targetEndpoint?: string;
      sourceSurface?: string;
      idempotencyKey?: string;
    };

    const category =
      typeof body.category === 'string' && VALID_CATEGORIES.has(body.category)
        ? (body.category as 'bug' | 'missing_tool' | 'suggestion')
        : 'suggestion';
    const content = typeof body.content === 'string' ? body.content.trim().slice(0, 1000) : '';
    const contact = typeof body.contact === 'string' ? body.contact.trim().slice(0, 120) : '';

    if (content.length < 2) {
      return accountResponse({ error: '请填写至少 2 个字的反馈内容' }, 400);
    }

    const diagId = isValidDiagnosticId(body.diagId) ? body.diagId.trim() : null;
    const diagStage =
      typeof body.diagStage === 'string' && VALID_STAGES.has(body.diagStage)
        ? (body.diagStage as DiagnosticStage)
        : null;
    const targetEndpoint =
      typeof body.targetEndpoint === 'string' && VALID_ENDPOINTS.has(body.targetEndpoint)
        ? (body.targetEndpoint as DiagnosticTargetEndpoint)
        : null;
    const sourceSurface =
      typeof body.sourceSurface === 'string' && VALID_SURFACES.has(body.sourceSurface)
        ? (body.sourceSurface as 'binding' | 'studio_status' | 'settings' | 'profile' | 'web')
        : 'web';
    const idempotencyKey = typeof body.idempotencyKey === 'string' ? body.idempotencyKey.trim() : null;

    const result = await submitUserFeedback({
      category,
      content,
      contact: contact || null,
      diagId,
      diagStage,
      targetEndpoint,
      sourceSurface,
      idempotencyKey,
    });

    return accountResponse(result);
  } catch (err) {
    if (err instanceof SyntaxError) {
      return accountResponse({ error: '请求格式错误，请重试' }, 400);
    }
    return cloudFailure(err);
  }
}
