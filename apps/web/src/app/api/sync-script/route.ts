import { buildLocalSyncScriptSource } from '@/server/syncScript';

export const dynamic = 'force-dynamic';

function resolveOrigin(req: Request): string {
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
  const script = buildLocalSyncScriptSource(resolveOrigin(req));
  return new Response(script, {
    status: 200,
    headers: {
      'Content-Type': 'application/javascript; charset=utf-8',
      'Cache-Control': 'public, max-age=60',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}
