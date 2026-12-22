'use client';

import LingyuStudio from './LingyuStudio';
import { CloudAccountGate } from './CloudAccountGate';

export default function StudioEntry({ publicDemo }: { publicDemo: boolean }) {
  if (publicDemo) return <LingyuStudio publicDemo />;
  return <CloudAccountGate>{(cloud) => <LingyuStudio cloud={cloud} />}</CloudAccountGate>;
}
