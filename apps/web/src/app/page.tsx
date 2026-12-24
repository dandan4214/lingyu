import StudioEntry from '@/components/StudioEntry';

export const dynamic = 'force-dynamic';

export default function HomePage() {
  const publicDemo = process.env.LINGYU_PUBLIC_DEMO === '1';
  const cloudAvailable = Boolean(
    process.env.LINGYU_SUPABASE_URL && process.env.LINGYU_SUPABASE_PUBLISHABLE_KEY,
  );
  return <StudioEntry publicDemo={publicDemo} cloudAvailable={cloudAvailable} />;
}
