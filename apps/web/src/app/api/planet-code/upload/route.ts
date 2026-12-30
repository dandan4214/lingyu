import { accountResponse, cloudEnabled, cloudFailure } from '@/server/cloud';
import {
  PLANET_CODE_MAX_UPLOAD_BYTES,
  PLANET_CODE_UPLOAD_HEADER,
  readJsonBodyWithLimit,
  uploadPlanetCodeReceipt,
} from '@/server/planetCode';

export const dynamic = 'force-dynamic';

function extractUploadToken(req: Request): string {
  const header = req.headers.get(PLANET_CODE_UPLOAD_HEADER)?.trim();
  if (header) return header;
  const auth = req.headers.get('authorization')?.trim();
  if (auth && auth.toLowerCase().startsWith('bearer ')) {
    return auth.slice(7).trim();
  }
  return '';
}

/**
 * POST /api/planet-code/upload
 * 本机同步脚本使用 uploadToken 上传严格白名单化的匿名 Token 聚合数字，换取 19 位固定长度短回执码。
 * 绝不写入用户账号或授权设备表，绝不从 URL query 读取任何凭据或用量。
 */
export async function POST(req: Request) {
  if (!cloudEnabled()) {
    return accountResponse(
      { error: '当前环境未启用云端短回执服务', code: 'CLOUD_UNAVAILABLE' },
      404,
    );
  }
  try {
    const uploadToken = extractUploadToken(req);
    const body = await readJsonBodyWithLimit<Record<string, unknown>>(
      req,
      PLANET_CODE_MAX_UPLOAD_BYTES,
    );
    const result = await uploadPlanetCodeReceipt(req, body, uploadToken);
    return accountResponse({
      ok: true,
      receiptKey: result.receiptKey,
      expiresAt: result.expiresAt,
      enrollmentRegistered: result.enrollmentRegistered,
      enrollExpiresAt: result.enrollExpiresAt,
    });
  } catch (error) {
    return cloudFailure(error);
  }
}
