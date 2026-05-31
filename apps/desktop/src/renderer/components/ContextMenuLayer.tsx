import { useState, useEffect, useCallback } from 'react';
import { desktopApi } from '../api';

export interface ContextMenuItem {
  label?: string;
  action?: () => void;
  disabled?: boolean;
  separator?: boolean;
}

interface ContextMenuState {
  x: number;
  y: number;
  items: ContextMenuItem[];
}

let globalSetMenu: ((s: ContextMenuState | null) => void) | null = null;

export function showContextMenu(x: number, y: number, items: ContextMenuItem[]) {
  globalSetMenu?.({ x, y, items });
}

export function ContextMenuLayer() {
  const [menu, setMenu] = useState<ContextMenuState | null>(null);

  useEffect(() => {
    globalSetMenu = setMenu;
    return () => { globalSetMenu = null; };
  }, []);

  const close = useCallback(() => setMenu(null), []);

  useEffect(() => {
    if (!menu) return;
    const handler = () => close();
    document.addEventListener('click', handler);
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); });
    return () => {
      document.removeEventListener('click', handler);
      document.removeEventListener('keydown', (e) => { if (e.key === 'Escape') close(); });
    };
  }, [menu, close]);

  if (!menu) return null;

  // Clamp to viewport
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const menuW = 180;
  const menuH = menu.items.length * 30 + 8;
  const x = Math.min(menu.x, vw - menuW - 8);
  const y = Math.min(menu.y, vh - menuH - 8);

  return (
    <div className="context-menu-enter" style={{
      position: 'fixed', left: x, top: y, zIndex: 3000,
      background: 'var(--surface)',
      border: '1px solid var(--border)',
      borderRadius: 8,
      boxShadow: 'var(--shadow-soft)',
      padding: '4px 0',
      minWidth: 160,
      maxWidth: 220,
      userSelect: 'none',
    }}>
      {menu.items.map((item, i) => {
        if (item.separator) {
          return <div key={i} style={{ height: 1, background: 'var(--border)', margin: '4px 8px' }} />;
        }
        return (
          <button
            key={i}
            disabled={item.disabled}
            onClick={() => { item.action?.(); close(); }}
            style={{
              display: 'block', width: '100%', padding: '6px 14px',
              fontSize: 12, color: item.disabled ? 'var(--text-muted)' : 'var(--text-primary)',
              background: 'transparent', border: 'none', textAlign: 'left', cursor: item.disabled ? 'default' : 'pointer',
            }}
            onMouseEnter={(e) => { if (!item.disabled) (e.currentTarget as HTMLElement).style.background = 'var(--surface-hover)'; }}
            onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.background = 'transparent'; }}
          >
            {item.label || ''}
          </button>
        );
      })}
    </div>
  );
}

import React from 'react';
