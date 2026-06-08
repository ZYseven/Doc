import { useCallback, useEffect, useRef } from 'react';
import { desktopApi } from '../api';

interface ExportToastProps {
  type: 'success' | 'error' | 'missing-pandoc';
  message: string;
  path?: string;
  onClose: () => void;
}

export function ExportToast({ type, message, path, onClose }: ExportToastProps) {
  const autoCloseTimer = useRef<ReturnType<typeof setTimeout>>();

  useEffect(() => {
    if (type === 'success') {
      autoCloseTimer.current = setTimeout(onClose, 5000);
    }
    return () => {
      if (autoCloseTimer.current) clearTimeout(autoCloseTimer.current);
    };
  }, [type, onClose]);

  const openPandocSite = useCallback(() => {
    if (typeof window !== 'undefined' && window.docApi) {
      window.docApi.invoke('shell:open-external', { url: 'https://pandoc.org/installing.html' });
    } else {
      window.open('https://pandoc.org/installing.html', '_blank');
    }
  }, []);

  const accentColor = type === 'success' ? 'var(--accent, #22C55E)' :
    type === 'error' ? 'var(--danger, #EF4444)' :
    'var(--warning, #F59E0B)';

  const bgColor = type === 'success' ? 'rgba(34, 197, 94, 0.10)' :
    type === 'error' ? 'rgba(239, 68, 68, 0.10)' :
    'rgba(245, 158, 11, 0.10)';

  const borderColor = type === 'success' ? 'rgba(34, 197, 94, 0.18)' :
    type === 'error' ? 'rgba(239, 68, 68, 0.18)' :
    'rgba(245, 158, 11, 0.18)';

  return (
    <div style={{
      position: 'fixed',
      bottom: 20,
      right: 20,
      zIndex: 3000,
      padding: '10px 16px',
      borderRadius: 12,
      background: bgColor,
      border: `1px solid ${borderColor}`,
      display: 'flex',
      alignItems: 'center',
      gap: 10,
      fontSize: 13,
      color: 'var(--text-primary)',
      backdropFilter: 'blur(12px)',
      boxShadow: '0 4px 16px rgba(0,0,0,0.08)',
      animation: 'overlayIn 0.18s ease',
      maxWidth: 400,
    }}>
      <span style={{ color: accentColor, fontWeight: 500, flex: 1 }}>
        {message}
      </span>
      {type === 'success' && path && (
        <>
          <button onClick={() => { desktopApi.export.openPath(path).catch(()=>{}); onClose(); }}
            style={{ padding: '4px 10px', borderRadius: 8, fontSize: 11, fontWeight: 500,
              background: 'var(--accent-soft)', color: 'var(--accent)', border: '1px solid var(--accent-border)', cursor: 'pointer' }}>
            打开文件
          </button>
          <button onClick={() => { desktopApi.export.showInFolder(path).catch(()=>{}); onClose(); }}
            style={{ padding: '4px 10px', borderRadius: 8, fontSize: 11, fontWeight: 500,
              background: 'var(--surface-muted)', color: 'var(--text-primary)', border: '1px solid var(--border)', cursor: 'pointer' }}>
            显示
          </button>
        </>
      )}
      {type === 'missing-pandoc' && (
        <button onClick={openPandocSite}
          style={{ padding: '4px 10px', borderRadius: 8, fontSize: 11, fontWeight: 500,
            background: 'rgba(245, 158, 11, 0.10)', color: 'var(--warning)', border: '1px solid rgba(245, 158, 11, 0.18)', cursor: 'pointer' }}>
          安装
        </button>
      )}
      {type === 'error' && (
        <button onClick={onClose}
          style={{ padding: '4px 8px', borderRadius: 8, fontSize: 12, border: 'none',
            background: 'transparent', color: 'var(--text-muted)', cursor: 'pointer' }}>
          ×
        </button>
      )}
    </div>
  );
}
