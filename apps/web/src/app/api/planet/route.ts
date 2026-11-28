import { NextResponse } from 'next/server';
import { buildPlanetSnapshot, loadProfile, updatePlanetSettings } from '@/server/store';
import type { PlanetTheme } from '@lingyu/engine';

export const dynamic = 'force-dynamic';

export async function GET() {
  const profile = loadProfile();
  return NextResponse.json(buildPlanetSnapshot(profile));
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      planetSeed?: string;
      themeOverride?: PlanetTheme | 'auto';
      resetDays?: boolean;
    };
    const snapshot = updatePlanetSettings({
      planetSeed: body.planetSeed,
      themeOverride: body.themeOverride,
      resetDays: Boolean(body.resetDays),
    });
    return NextResponse.json(snapshot);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Invalid request body' },
      { status: 400 },
    );
  }
}
