import { NextResponse } from 'next/server';
import { sealCurrentPlanetAndStartNext } from '@/server/store';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  try {
    const body = (await req.json().catch(() => ({}))) as {
      nextSeed?: string;
      force?: boolean;
    };
    const result = sealCurrentPlanetAndStartNext({
      nextSeed: body.nextSeed,
      force: Boolean(body.force),
    });
    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : '封存星球失败' },
      { status: 400 },
    );
  }
}
