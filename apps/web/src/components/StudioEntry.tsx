'use client';

import LingyuStudio from './LingyuStudio';
import { CloudAccountGate } from './CloudAccountGate';

export default function StudioEntry({ publicDemo }: { publicDemo: boolean }) {
  if (publicDemo) return <LingyuStudio publicDemo />;
  return (
    <CloudAccountGate>
      {(session) => (
        <LingyuStudio
          cloud={session.enabled}
          cloudEmail={session.email}
          cloudLogoutBusy={session.logoutBusy}
          onCloudLogout={session.onLogout}
        />
      )}
    </CloudAccountGate>
  );
}
