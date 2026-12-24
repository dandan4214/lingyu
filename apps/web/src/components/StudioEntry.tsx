'use client';

import LingyuStudio from './LingyuStudio';
import { CloudAccountGate } from './CloudAccountGate';

export default function StudioEntry({
  publicDemo,
  cloudAvailable = false,
}: {
  publicDemo: boolean;
  cloudAvailable?: boolean;
}) {
  if (publicDemo && !cloudAvailable) return <LingyuStudio publicDemo />;
  return (
    <CloudAccountGate allowGuestDemo={publicDemo && cloudAvailable}>
      {(session) =>
        session.guestDemo ? (
          <LingyuStudio
            key="guest-demo"
            publicDemo
            onCloudLogin={session.onRequestLogin}
          />
        ) : (
          <LingyuStudio
            key={session.enabled ? `cloud-${session.email ?? 'user'}` : 'local'}
            cloud={session.enabled}
            cloudEmail={session.email}
            cloudLogoutBusy={session.logoutBusy}
            onCloudLogout={session.onLogout}
          />
        )
      }
    </CloudAccountGate>
  );
}
