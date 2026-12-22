import { TIER_SPECS } from '@lingyu/engine';

const number = new Intl.NumberFormat('zh-CN');

export function TileGrowthMeter({ tokens }: { tokens: number }) {
  const level = Math.max(0, TIER_SPECS.findLastIndex((tier) => tokens >= tier.minTokens));
  const tier = TIER_SPECS[level]!;
  const next = TIER_SPECS[level + 1];

  return (
    <div className="space-y-1.5 text-[11px]" aria-label="地皮成长进度">
      <div className="flex justify-between gap-2">
        <strong>{tier.backendName} · {tier.code}</strong>
        <span>{next ? `距${next.backendName}还差 ${number.format(next.minTokens - tokens)} Token` : '今日已满阶'}</span>
      </div>
      <ol className="grid grid-cols-7 gap-1" aria-label="七阶成长">
        {TIER_SPECS.slice(1).map((item, i) => (
          <li key={item.code} className="grid justify-items-center gap-0.5" aria-current={item.code === tier.code ? 'step' : undefined}>
            <span className={`block h-1.5 w-full border border-current ${i < level ? 'bg-[#e89b2d] text-[#e89b2d]' : 'opacity-30'}`} />
            <span>{item.backendName}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}
