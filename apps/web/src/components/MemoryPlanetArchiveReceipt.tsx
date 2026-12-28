import { PixelIcon } from './PixelIcons';

export function MemoryPlanetArchiveReceipt({ planetName }: { planetName: string }) {
  return (
    <div
      role="status"
      data-testid="memory-archive-receipt"
      className="flex w-full items-center gap-3 border border-[#4a5d87] bg-[#161f36] px-3 py-2.5 text-left shadow-[3px_3px_0_#090d16]"
    >
      <div aria-hidden="true" className="relative grid h-10 w-12 shrink-0 place-items-center overflow-hidden border border-dashed border-[#65799f] bg-[#0e1424] text-[#ffdb92]">
        <span className="absolute inset-x-0 top-1/2 border-t border-[#344468]" />
        <span className="relative bg-[#0e1424] p-1 motion-safe:animate-[lyMemoryArchiveDock_650ms_ease-out_both]">
          <PixelIcon name="planet" size={20} />
        </span>
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-xs text-[#a4b8dc]">我的星系 · 0 号回忆星</p>
        <p className="mt-0.5 break-words text-sm font-semibold text-[#f5efe0]">{planetName}</p>
      </div>
      <span className="flex shrink-0 items-center gap-1 border border-[#7ef3cc]/55 bg-[#142b2e] px-1.5 py-1 text-xs font-bold text-[#97f4cb] motion-safe:animate-[lyMemoryArchiveSeal_180ms_ease-out_500ms_both]">
        <PixelIcon name="check" size={12} />
        已入库
      </span>
    </div>
  );
}
