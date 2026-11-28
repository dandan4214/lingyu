import { NextResponse } from 'next/server';
import { getLogicalDate, ingestHourlyUsage } from '@/server/store';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      logicalDate?: string;
      hour?: number;
      tokens?: number;
      mode?: 'add' | 'set';
    };
    const tokens = Number(body.tokens);
    if (!Number.isFinite(tokens) || tokens < 0) {
      return NextResponse.json({ error: 'tokens must be a non-negative number' }, { status: 400 });
    }
    const now = new Date();
    const logicalDate =
      typeof body.logicalDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.logicalDate)
        ? body.logicalDate
        : getLogicalDate(now);
    const hour =
      typeof body.hour === 'number' && Number.isInteger(body.hour) && body.hour >= 0 && body.hour <= 23
        ? body.hour
        : now.getHours();

    const result = ingestHourlyUsage([{ logicalDate, hour, tokens }], {
      mode: body.mode === 'set' ? 'set' : 'add',
      now,
    });
    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Invalid request body' },
      { status: 400 },
    );
  }
}
