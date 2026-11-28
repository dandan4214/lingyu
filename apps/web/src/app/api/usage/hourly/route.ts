import { NextResponse } from 'next/server';
import { ingestHourlyUsage, type IncomingHourlyBucket } from '@/server/store';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      buckets?: IncomingHourlyBucket[];
      mode?: 'set' | 'add';
    };
    if (!Array.isArray(body.buckets)) {
      return NextResponse.json({ error: 'buckets array is required' }, { status: 400 });
    }
    const result = ingestHourlyUsage(body.buckets, {
      mode: body.mode === 'add' ? 'add' : 'set',
    });
    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Invalid request body' },
      { status: 400 },
    );
  }
}
