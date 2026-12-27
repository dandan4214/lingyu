import type { Metadata } from 'next';
import { SharedPlanetView } from '@/components/SharedPlanetView';

const SHARE_TITLE = '灵屿 Lingyu · 3D 像素星球只读展馆';
const SHARE_DESCRIPTION =
  '旋转参观好友用 AI Coding Token 消耗养成的专属 2.5D 像素微缩星球，探索 8 大地貌 136 套像素奇观。';

export const metadata: Metadata = {
  title: SHARE_TITLE,
  description: SHARE_DESCRIPTION,
  openGraph: {
    type: 'website',
    locale: 'zh_CN',
    url: 'https://lingyu.dandantv.site/share',
    siteName: '灵屿 Lingyu',
    title: SHARE_TITLE,
    description: SHARE_DESCRIPTION,
    images: [
      {
        url: '/og-cover.png',
        width: 1200,
        height: 630,
        alt: '灵屿 Lingyu · 3D 像素星球只读展馆',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: SHARE_TITLE,
    description: SHARE_DESCRIPTION,
    images: ['/og-cover.png'],
  },
};

export default function SharePage() {
  return <SharedPlanetView />;
}
