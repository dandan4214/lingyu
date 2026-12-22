import type { NextConfig } from 'next';
import path from 'node:path';

const nextConfig: NextConfig = {
  transpilePackages: ['@lingyu/engine', '@lingyu/collector'],
  // 生产构建与本地 next dev 使用独立输出目录，避免构建验证覆盖运行中的 dev 缓存
  distDir: process.env.NEXT_DIST_DIR || '.next',
  ...(process.env.LINGYU_DESKTOP_BUILD === '1' && {
    output: 'standalone',
    outputFileTracingRoot: path.resolve(process.cwd(), '../..'),
  }),
};

export default nextConfig;
