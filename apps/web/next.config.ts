import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  transpilePackages: ['@lingyu/engine'],
  // 生产构建与本地 next dev 使用独立输出目录，避免构建验证覆盖运行中的 dev 缓存
  distDir: process.env.NEXT_DIST_DIR || '.next',
};

export default nextConfig;
