import fs from 'node:fs';
import path from 'node:path';
import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

function resolveCollectorAssetPaths(): { bundlePath: string; manifestPath: string } {
  const candidates = [
    path.resolve(process.cwd(), 'public/collector'),
    path.resolve(process.cwd(), 'apps/web/public/collector'),
  ];
  for (const dir of candidates) {
    const bundlePath = path.join(dir, 'lingyu-collector.mjs');
    const manifestPath = path.join(dir, 'manifest.json');
    if (fs.existsSync(bundlePath) && fs.existsSync(manifestPath)) {
      return { bundlePath, manifestPath };
    }
  }
  return {
    bundlePath: path.join(candidates[0]!, 'lingyu-collector.mjs'),
    manifestPath: path.join(candidates[0]!, 'manifest.json'),
  };
}

/**
 * GET /api/collector/bundle
 * 官方同源分发已构建、版本固定且带 SHA-256 校验清单的灵屿单文件本机采集组件。
 * - ?format=manifest -> 返回版本、SHA-256 与支持矩阵清单 JSON
 * - 默认             -> 返回 lingyu-collector.mjs 源码，并附 X-Lingyu-Collector-Version / X-Lingyu-Collector-Sha256
 */
export async function GET(req: Request) {
  const { bundlePath, manifestPath } = resolveCollectorAssetPaths();
  if (!fs.existsSync(bundlePath) || !fs.existsSync(manifestPath)) {
    return NextResponse.json(
      { error: '官方本机采集组件尚未构建就绪，请稍后重试', code: 'BUNDLE_NOT_READY' },
      { status: 503, headers: { 'Cache-Control': 'no-store' } },
    );
  }

  try {
    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8')) as {
      version: string;
      sha256: string;
      bytes: number;
      filename: string;
      supportedTools: string[];
      hookSupportedTools: string[];
    };
    const url = new URL(req.url);
    if (url.searchParams.get('format') === 'manifest') {
      return NextResponse.json(manifest, {
        status: 200,
        headers: {
          'Cache-Control': 'public, max-age=60',
          'X-Lingyu-Collector-Version': manifest.version,
          'X-Lingyu-Collector-Sha256': manifest.sha256,
        },
      });
    }

    const source = fs.readFileSync(bundlePath, 'utf8');
    return new NextResponse(source, {
      status: 200,
      headers: {
        'Content-Type': 'text/javascript; charset=utf-8',
        'Cache-Control': 'public, max-age=60',
        'ETag': `"${manifest.sha256}"`,
        'X-Lingyu-Collector-Version': manifest.version,
        'X-Lingyu-Collector-Sha256': manifest.sha256,
      },
    });
  } catch {
    return NextResponse.json(
      { error: '读取官方采集组件清单失败', code: 'BUNDLE_READ_ERROR' },
      { status: 500, headers: { 'Cache-Control': 'no-store' } },
    );
  }
}
