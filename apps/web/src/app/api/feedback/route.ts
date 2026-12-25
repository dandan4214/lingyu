import fs from 'node:fs';
import path from 'node:path';
import { NextRequest, NextResponse } from 'next/server';
import { verifyLocalWriteRequest } from '@/server/requestGuard';
import { resolveDataRootDir } from '@/server/store';

export const dynamic = 'force-dynamic';

const VALID_CATEGORIES = new Set(['bug', 'missing_tool', 'suggestion']);

/**
 * POST /api/feedback
 * 接收用户反馈（Bug 报告 / 未收录工具或内容 / 体验建议），追加落盘到 .lingyu-data/feedback.jsonl 供开发者查验。
 */
export async function POST(req: NextRequest) {
  const guard = verifyLocalWriteRequest(req);
  if (!guard.ok) {
    return NextResponse.json({ error: guard.error }, { status: guard.status });
  }

  try {
    const body = (await req.json()) as {
      category?: string;
      content?: string;
      contact?: string;
    };
    const category = typeof body.category === 'string' && VALID_CATEGORIES.has(body.category)
      ? body.category
      : 'suggestion';
    const content = typeof body.content === 'string' ? body.content.trim().slice(0, 1000) : '';
    const contact = typeof body.contact === 'string' ? body.contact.trim().slice(0, 120) : '';

    if (content.length < 2) {
      return NextResponse.json({ error: '请填写至少 2 个字的反馈内容' }, { status: 400 });
    }

    const record = {
      id: `fb_${Date.now().toString(36)}`,
      createdAt: new Date().toISOString(),
      category,
      content,
      contact: contact || undefined,
    };

    if (process.env.VERCEL === '1') {
      // Vercel Serverless 为只读文件系统，直接结构化输出到服务端运行日志，避免 EROFS 500
      console.info('[lingyu-feedback]', JSON.stringify(record));
    } else {
      const rootDir = resolveDataRootDir();
      fs.mkdirSync(rootDir, { recursive: true });
      const filePath = path.join(rootDir, 'feedback.jsonl');
      fs.appendFileSync(filePath, `${JSON.stringify(record)}\n`, 'utf8');
    }

    return NextResponse.json({ ok: true, id: record.id });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : '提交反馈失败，请稍后重试' },
      { status: 500 },
    );
  }
}
