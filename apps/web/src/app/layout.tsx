import type { Metadata } from 'next';
import '@fontsource/fusion-pixel-12px-proportional-sc';
import '@fontsource/silkscreen/400.css';
import '@fontsource/silkscreen/700.css';
import './globals.css';
import { UmamiAnalytics } from '@/components/UmamiAnalytics';

const SITE_URL = 'https://lingyu.dandantv.site';
const OG_TITLE = '灵屿 Lingyu · 把每天写代码的 AI Token 养成 2.5D 像素星球';
const OG_DESCRIPTION =
  '7 大 AI Coding 工具零配置本地采集，把每天有效 Token 养成 8 大地貌 136 套 2.5D 像素微缩奇观；内置像素风用量看板、桌面透明自转小星与地貌白噪音 × Lofi 写代码陪伴。';

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: OG_TITLE,
  description: OG_DESCRIPTION,
  icons: {
    icon: '/assets/lingyu-icon.png',
    apple: '/assets/lingyu-icon.png',
  },
  openGraph: {
    type: 'website',
    locale: 'zh_CN',
    url: SITE_URL,
    siteName: '灵屿 Lingyu',
    title: OG_TITLE,
    description: OG_DESCRIPTION,
    images: [
      {
        url: '/og-cover.png',
        width: 1200,
        height: 630,
        alt: '灵屿 Lingyu · 2.5D 像素星球微缩养成与 AI Coding 用量看板',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: OG_TITLE,
    description: OG_DESCRIPTION,
    images: ['/og-cover.png'],
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="zh-CN">
      <body className="min-h-screen antialiased selection:bg-zinc-900 selection:text-white dark:selection:bg-zinc-100 dark:selection:text-zinc-900">
        <UmamiAnalytics />
        {children}
      </body>
    </html>
  );
}
