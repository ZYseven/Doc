// Simple prompt dialog for rename / new file / new folder
// Uses an imperative global API for simplicity
import { useState, useEffect, useRef } from 'react';

interface InputDialogOptions {
  title: string;
  label?: string;
  defaultValue?: string;
  placeholder?: string;
  confirmLabel?: string;
  onConfirm: (value: string) => void;
  onCancel?: () => void;
}

let globalShow: ((opts: InputDialogOptions) => void) | null = null;

export function showInputDialog(opts: InputDialogOptions) {
  globalShow?.(opts);
}

export function InputDialogHost() {
  const [opts, setOpts] = useState<InputDialogOptions | null>(null);

  useEffect(() => {
    globalShow = setOpts;
    return () => { globalShow = null; };
  }, []);

  if (!opts) return null;

  return (
    <InputDialogImpl {...opts} onCancel={() => { opts.onCancel?.(); setOpts(null); }}
      onConfirm={(v) => { setOpts(null); opts.onConfirm(v); }} />
  );
}

function InputDialogImpl({ title, label, defaultValue = '', placeholder, confirmLabel = '确定', onConfirm, onCancel }: {
  title: string; label?: string; defaultValue?: string; placeholder?: string; confirmLabel?: string;
  onConfirm: (value: string) => void; onCancel: () => void;
}) {
  const [value, setValue] = useState(defaultValue);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => { inputRef.current?.focus(); inputRef.current?.select(); }, []);

  const handleConfirm = () => { const t = value.trim(); if (!t) return; onConfirm(t); };

  return (
    <div onClick={(e) => { if (e.target === e.currentTarget) onCancel(); }} style={{ position: 'fixed', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'rgba(17, 18, 24, 0.16)', backdropFilter: 'blur(8px)', zIndex: 2500 }}>
      <div style={{ background: 'var(--surface)', borderRadius: 14, boxShadow: 'var(--shadow-soft)', border: '1px solid var(--border)', padding: 24, minWidth: 320, maxWidth: 400, userSelect: 'none' }}>
        <h3 style={{ fontSize: 14, fontWeight: 600, color: 'var(--text-primary)', marginBottom: label ? 4 : 16 }}>{title}</h3>
        {label && <p style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 12 }}>{label}</p>}
        <input ref={inputRef} value={value} onChange={(e) => setValue(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') handleConfirm(); if (e.key === 'Escape') onCancel(); }} placeholder={placeholder} style={{ width: '100%', padding: '8px 12px', borderRadius: 10, border: '1px solid var(--border)', background: 'var(--page-bg)', color: 'var(--text-primary)', fontSize: 13, outline: 'none' }} />
        <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 16 }}>
          <button onClick={onCancel} style={btnMuted}>取消</button>
          <button onClick={handleConfirm} disabled={!value.trim()} style={btnPrimary(!value.trim())}>{confirmLabel}</button>
        </div>
      </div>
    </div>
  );
}

// Simple confirm dialog (no input)
let globalConfirm: ((opts: { title: string; message: string; confirmLabel?: string; onConfirm: () => void; onCancel?: () => void }) => void) | null = null;

export function showConfirmDialog(opts: { title: string; message: string; confirmLabel?: string; onConfirm: () => void; onCancel?: () => void }) {
  globalConfirm?.(opts);
}

export function ConfirmDialogHost() {
  const [opts, setOpts] = useState<{ title: string; message: string; confirmLabel?: string; onConfirm: () => void; onCancel?: () => void } | null>(null);
  useEffect(() => { globalConfirm = setOpts; return () => { globalConfirm = null; }; }, []);
  if (!opts) return null;
  return (
    <div onClick={e => { if (e.target === e.currentTarget) { opts.onCancel?.(); setOpts(null); } }} style={{ position: 'fixed', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'rgba(17, 18, 24, 0.16)', backdropFilter: 'blur(8px)', zIndex: 2500 }}>
      <div style={{ background: 'var(--surface)', borderRadius: 14, boxShadow: 'var(--shadow-soft)', border: '1px solid var(--border)', padding: 24, minWidth: 300, maxWidth: 400, userSelect: 'none' }}>
        <h3 style={{ fontSize: 14, fontWeight: 600, color: 'var(--text-primary)', marginBottom: 8 }}>{opts.title}</h3>
        <p style={{ fontSize: 12, color: 'var(--text-secondary)', marginBottom: 20 }}>{opts.message}</p>
        <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
          <button onClick={() => { opts.onCancel?.(); setOpts(null); }} style={btnMuted}>取消</button>
          <button onClick={() => { setOpts(null); opts.onConfirm(); }} style={btnPrimary(false)}>{opts.confirmLabel || '确定'}</button>
        </div>
      </div>
    </div>
  );
}

const btnMuted: React.CSSProperties = {
  padding: '8px 16px', borderRadius: 'var(--radius-pill)', fontSize: 13,
  background: 'var(--surface-muted)', color: 'var(--text-secondary)', border: '1px solid var(--border)',
  cursor: 'pointer',
};
const btnPrimary = (disabled: boolean): React.CSSProperties => ({
  padding: '8px 20px', borderRadius: 'var(--radius-pill)', fontSize: 13, fontWeight: 600,
  background: 'var(--accent-soft)', color: 'var(--accent)', border: '1px solid var(--accent-border)',
  opacity: disabled ? 0.5 : 1, cursor: disabled ? 'default' : 'pointer',
});

import React from 'react';
