import type { Metadata } from 'next';
import { CompanionWidget } from '@/components/CompanionWidget';

export const metadata: Metadata = {
  title: '灵屿 · 桌宠悬浮陪伴态',
  description: '极简无干扰的 2.5D 像素星球与今日微缩地皮桌面陪伴浮窗',
};

export default function CompanionPage() {
  return <CompanionWidget publicDemo={process.env.LINGYU_PUBLIC_DEMO === '1'} />;
}
