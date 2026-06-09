import { useNotificationStore } from '../stores/notification-store';

const kindStyles = {
  success: { accent: 'var(--accent, #22C55E)', bg: 'rgba(34,197,94,0.10)', border: 'rgba(34,197,94,0.18)' },
  error: { accent: 'var(--danger, #EF4444)', bg: 'rgba(239,68,68,0.10)', border: 'rgba(239,68,68,0.18)' },
  warning: { accent: 'var(--warning, #F59E0B)', bg: 'rgba(245,158,11,0.10)', border: 'rgba(245,158,11,0.18)' },
  info: { accent: 'var(--info, #3B82F6)', bg: 'rgba(59,130,246,0.10)', border: 'rgba(59,130,246,0.18)' },
} as const;

export function NotificationHost() {
  const notifications = useNotificationStore((s) => s.notifications);
  const dismiss = useNotificationStore((s) => s.dismiss);

  if (notifications.length === 0) return null;

  return (
    <div
      style={{
        position: 'fixed',
        bottom: 20,
        right: 20,
        zIndex: 3000,
        display: 'flex',
        flexDirection: 'column',
        gap: 8,
      }}
    >
      {notifications.map((n) => {
        const c = kindStyles[n.kind] ?? kindStyles.info;
        return (
          <div
            key={n.id}
            style={{
              padding: '10px 16px',
              borderRadius: 12,
              background: 'var(--page-bg)',
              border: '1px solid var(--border)',
              borderLeft: `3px solid ${c.accent}`,
              display: 'flex',
              alignItems: 'center',
              gap: 10,
              fontSize: 13,
              color: 'var(--text-primary)',
              backdropFilter: 'blur(20px)',
              WebkitBackdropFilter: 'blur(20px)',
              boxShadow: '0 4px 20px rgba(0,0,0,0.12)',
              animation: 'overlayIn 0.18s ease',
              maxWidth: 400,
            }}
          >
            <span style={{ color: c.accent, fontWeight: 500, flex: 1 }}>{n.title}</span>
            {n.actionLabel && n.onAction && (
              <button
                onClick={() => {
                  n.onAction?.();
                  dismiss(n.id);
                }}
                style={{
                  padding: '4px 10px',
                  borderRadius: 8,
                  fontSize: 11,
                  fontWeight: 500,
                  background: 'var(--surface-hover)',
                  color: c.accent,
                  border: `1px solid ${c.border}`,
                  cursor: 'pointer',
                  whiteSpace: 'nowrap',
                }}
              >
                {n.actionLabel}
              </button>
            )}
            <button
              onClick={() => dismiss(n.id)}
              style={{
                padding: '2px 6px',
                borderRadius: 8,
                fontSize: 14,
                border: 'none',
                background: 'transparent',
                color: 'var(--text-muted)',
                cursor: 'pointer',
              }}
            >
              ×
            </button>
          </div>
        );
      })}
    </div>
  );
}
