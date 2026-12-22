import type { Metadata } from 'next';
import '@fontsource/fusion-pixel-12px-proportional-sc';
import '@fontsource/silkscreen/400.css';
import '@fontsource/silkscreen/700.css';
import './globals.css';

export const metadata: Metadata = {
  title: '灵屿 · Token 驱动像素星球养成',
  description: '把每天的 AI Token 消耗转化为独一无二的 2.5D 像素星球与深层微缩生态箱',
  icons: { icon: '/assets/lingyu-icon.png' },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="zh-CN">
      <body className="min-h-screen antialiased selection:bg-zinc-900 selection:text-white dark:selection:bg-zinc-100 dark:selection:text-zinc-900">
        {children}
      </body>
    </html>
  );
}
