import type { ReactNode } from 'react';

export function DesktopAppShell({ children }: { children: ReactNode }) {
  return (
    <div style={{
      height: '100%',
      display: 'flex',
      flexDirection: 'column',
      background: 'var(--bg)',
    }}>
      {children}
    </div>
  );
}
