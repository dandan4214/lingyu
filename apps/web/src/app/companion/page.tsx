import type { Metadata } from 'next';
import { CompanionWidget } from '@/components/CompanionWidget';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: '灵屿 · 桌宠悬浮陪伴态',
  description: '极简无干扰的 2.5D 像素星球与今日微缩地块桌面陪伴浮窗',
};

export default function CompanionPage() {
  const publicDemo = process.env.LINGYU_PUBLIC_DEMO === '1';
  const cloudAvailable = Boolean(
    process.env.LINGYU_SUPABASE_URL && process.env.LINGYU_SUPABASE_PUBLISHABLE_KEY,
  );
  return <CompanionWidget publicDemo={publicDemo} cloudAvailable={cloudAvailable} />;
}
