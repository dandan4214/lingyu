import type { Metadata } from 'next';
import { SharedPlanetView } from '@/components/SharedPlanetView';

export const metadata: Metadata = {
  title: '灵屿 · 3D 像素星球只读展馆',
  description: '旋转参观好友用 AI Coding Token 消耗养成的专属 2.5D 像素微缩星球',
};

export default function SharePage() {
  return <SharedPlanetView />;
}
