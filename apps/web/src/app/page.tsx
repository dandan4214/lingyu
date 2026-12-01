import LingyuStudio from '@/components/LingyuStudio';

export default function HomePage() {
  return <LingyuStudio publicDemo={process.env.LINGYU_PUBLIC_DEMO === '1'} />;
}
