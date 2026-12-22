import StudioEntry from '@/components/StudioEntry';

export default function HomePage() {
  return <StudioEntry publicDemo={process.env.LINGYU_PUBLIC_DEMO === '1'} />;
}
