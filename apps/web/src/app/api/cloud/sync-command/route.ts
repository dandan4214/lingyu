import {
  accountResponse,
  cloudEnabled,
  cloudFailure,
  issueCloudSyncToken,
} from '@/server/cloud';
import {
  buildCloudBridgeAiPrompt,
  buildCloudBridgeCommand,
  buildCloudBridgePreviewCommand,
} from '@/lib/cloudBridge';

export const dynamic = 'force-dynamic';

function resolveRequestOrigin(req: Request): string {
  const forwardedProto = req.headers.get('x-forwarded-proto')?.split(',')[0]?.trim();
  const forwardedHost = req.headers.get('x-forwarded-host')?.split(',')[0]?.trim();
  const host = forwardedHost || req.headers.get('host')?.split(',')[0]?.trim();
  if (host) {
    const proto = forwardedProto || (host.startsWith('127.0.0.1') || host.startsWith('localhost') ? 'http' : 'https');
    return `${proto}://${host}`;
  }
  try {
    return new URL(req.url).origin;
  } catch {
    return 'https://lingyu.dandantv.site';
  }
}

export async function GET(req: Request) {
  if (!cloudEnabled()) {
    return accountResponse({ error: '未配置云端服务' }, 404);
  }
  try {
    const issued = await issueCloudSyncToken();
    const origin = resolveRequestOrigin(req);
    return accountResponse({
      ...issued,
      origin,
      command: buildCloudBridgeCommand(origin, issued.syncToken),
      previewCommand: buildCloudBridgePreviewCommand(origin),
      aiPrompt: buildCloudBridgeAiPrompt(origin, issued.syncToken),
    });
  } catch (error) {
    return cloudFailure(error);
  }
}
