import Link from 'next/link';
import LingyuStudio from '@/components/LingyuStudio';

// The same build can serve an internal workspace or a public preview.
export const dynamic = 'force-dynamic';

export default function LabPage() {
  if (process.env.LINGYU_PUBLIC_DEMO === '1') {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center gap-4 bg-[var(--bg)] p-6 text-center text-[var(--fg)]">
        <h1 className="text-lg font-bold">内部美术与沙盒实验室已关闭</h1>
        <p className="max-w-sm text-xs text-[var(--mute)]">
          当前为公开体验环境，开发与美术调试工作台仅在本地研发模式下开放。
        </p>
        <Link
          href="/"
          className="rounded-full bg-[var(--fg)] px-4 py-2 text-xs font-medium text-[var(--bg)] transition hover:opacity-90"
        >
          返回灵屿主页
        </Link>
      </main>
    );
  }

  return <LingyuStudio labMode />;
}
