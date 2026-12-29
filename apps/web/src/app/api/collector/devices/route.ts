import {
  accountResponse,
  cloudEnabled,
  cloudFailure,
  createCloudCollectorPairing,
  issueCloudDeviceCredential,
  listCloudCollectorDevices,
  revokeCloudCollectorDevice,
} from '@/server/cloud';
import { verifyLocalWriteRequest } from '@/server/requestGuard';

export const dynamic = 'force-dynamic';

/**
 * GET /api/collector/devices
 * 列出当前登录云端账号的所有已授权采集设备（仅安全元数据，绝不返回凭证或哈希）
 */
export async function GET() {
  if (!cloudEnabled()) {
    return accountResponse({ error: '未配置云端服务' }, 404);
  }
  try {
    const devices = await listCloudCollectorDevices();
    return accountResponse({
      devices,
      cloudWeb: process.env.VERCEL === '1',
    });
  } catch (error) {
    return cloudFailure(error);
  }
}

/**
 * POST /api/collector/devices
 * - action: 'pair'  -> 生成 10 分钟一次性配对码（供远端/命令行采集器兑换 usage:write 凭证）
 * - action: 'issue' -> 为当前已登录桌面端直接签发本机设备级 usage:write 凭证
 */
export async function POST(req: Request) {
  if (!cloudEnabled()) {
    return accountResponse({ error: '未配置云端服务' }, 404);
  }
  const guard = verifyLocalWriteRequest(req, { allowSyncToken: false });
  if (!guard.ok) {
    return accountResponse({ error: guard.error }, guard.status);
  }
  try {
    const body = (await req.json().catch(() => ({}))) as {
      action?: 'pair' | 'issue';
      deviceId?: string;
      deviceLabel?: string;
    };
    if (body.action === 'pair') {
      const pairing = await createCloudCollectorPairing();
      return accountResponse({ ok: true, mode: 'pair', ...pairing });
    }
    const issued = await issueCloudDeviceCredential({
      deviceId: typeof body.deviceId === 'string' ? body.deviceId : undefined,
      deviceLabel: typeof body.deviceLabel === 'string' ? body.deviceLabel : undefined,
    });
    return accountResponse({ ok: true, mode: 'issue', ...issued });
  } catch (error) {
    return cloudFailure(error);
  }
}

/**
 * DELETE /api/collector/devices
 * 一键撤销指定设备授权，并立即清除该设备的云端诊断快照
 */
export async function DELETE(req: Request) {
  if (!cloudEnabled()) {
    return accountResponse({ error: '未配置云端服务' }, 404);
  }
  const guard = verifyLocalWriteRequest(req, { allowSyncToken: false });
  if (!guard.ok) {
    return accountResponse({ error: guard.error }, guard.status);
  }
  try {
    const body = (await req.json().catch(() => ({}))) as { deviceId?: string };
    const urlDeviceId = new URL(req.url).searchParams.get('deviceId') ?? '';
    const deviceId = (typeof body.deviceId === 'string' ? body.deviceId : urlDeviceId).trim();
    if (!deviceId) {
      return accountResponse({ error: '缺少 deviceId 参数' }, 400);
    }
    const result = await revokeCloudCollectorDevice(deviceId);
    return accountResponse(result);
  } catch (error) {
    return cloudFailure(error);
  }
}
