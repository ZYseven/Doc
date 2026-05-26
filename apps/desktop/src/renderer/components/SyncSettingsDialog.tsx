import { useState, useEffect } from 'react';
import { useModalStore } from '../stores/modal-store';
import { useSyncStore } from '../stores/sync-store';
import { desktopApi } from '../api';

export function SyncSettingsDialog() {
  const closeModal = useModalStore((s) => s.closeModal);
  const syncFolderPath = useSyncStore((s) => s.syncFolderPath);
  const setSyncFolderPath = useSyncStore((s) => s.setSyncFolderPath);
  const configureAndClone = useSyncStore((s) => s.configureAndClone);
  const configureLocal = useSyncStore((s) => s.configureLocal);

  const [remoteUrl, setRemoteUrl] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [token, setToken] = useState('');
  const [deviceName, setDeviceName] = useState('Windows PC');
  const [defaultBranch, setDefaultBranch] = useState('main');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    try {
      const raw = localStorage.getItem('doc.sync-settings');
      if (raw) {
        const s = JSON.parse(raw);
        setRemoteUrl(s.remoteUrl || '');
        setUsername(s.username || '');
        setEmail(s.email || '');
        setToken(s.token || '');
        setDeviceName(s.deviceName || 'Windows PC');
        setDefaultBranch(s.defaultBranch || 'main');
      }
    } catch { /* defaults */ }
  }, []);

  const handleSelectFolder = async () => {
    try {
      const folder = await desktopApi.dialog.openFolder();
      if (folder) setSyncFolderPath(folder);
    } catch { /* cancelled */ }
  };

  const handleSave = async () => {
    if (!syncFolderPath) return;
    setSaving(true);
    setError(null);

    const config = {
      remoteUrl: remoteUrl.trim(),
      username: username.trim() || 'Doc User',
      email: email.trim() || 'doc@local',
      token: token.trim() || undefined,
      deviceName: deviceName.trim() || 'Windows PC',
      defaultBranch: defaultBranch.trim() || 'main',
    };

    if (!config.remoteUrl) {
      setError('请输入远端仓库地址');
      setSaving(false);
      return;
    }

    const ok = await configureLocal(config, syncFolderPath);
    setSaving(false);

    if (ok) {
      closeModal();
    } else {
      setError('配置失败，请检查路径和Git设置');
    }
  };

  return (
    <div style={{
      background: 'var(--surface)',
      borderRadius: '20px',
      boxShadow: 'var(--shadow-soft)',
      border: '1px solid var(--border)',
      padding: 28,
      minWidth: 460,
      maxWidth: 540,
      maxHeight: '80vh',
      overflow: 'auto',
    }}>
      <h2 style={{ fontSize: 16, fontWeight: 600, marginBottom: 6, color: 'var(--text-primary)' }}>
        同步设置
      </h2>
      <p style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 24, lineHeight: 1.6 }}>
        选择一个本地文件夹作为同步文件夹，并配置 Git 远端仓库。
      </p>

      {error && (
        <div style={{
          padding: '8px 12px',
          marginBottom: 14,
          borderRadius: 'var(--radius-sm)',
          background: '#FEE2E2',
          color: 'var(--danger)',
          fontSize: 12,
        }}>
          {error}
        </div>
      )}

      <Field label="同步文件夹">
        <div style={{ display: 'flex', gap: 8 }}>
          <input
            value={syncFolderPath || ''}
            readOnly
            placeholder="选择本地文件夹..."
            style={inputStyle}
          />
          <button onClick={handleSelectFolder} style={smallBtnStyle}>选择</button>
        </div>
      </Field>

      <Field label="远端仓库地址">
        <input
          value={remoteUrl}
          onChange={(e) => setRemoteUrl(e.target.value)}
          placeholder="https://github.com/user/repo.git"
          style={inputStyle}
        />
      </Field>

      <Field label="用户名">
        <input
          value={username}
          onChange={(e) => setUsername(e.target.value)}
          placeholder="Git 用户名"
          style={inputStyle}
        />
      </Field>

      <Field label="邮箱">
        <input
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="git@example.com"
          style={inputStyle}
        />
      </Field>

      <Field label="Token（可选）">
        <input
          value={token}
          onChange={(e) => setToken(e.target.value)}
          type="password"
          placeholder="Git HTTPS Token"
          style={inputStyle}
        />
      </Field>

      <Field label="设备名称">
        <input
          value={deviceName}
          onChange={(e) => setDeviceName(e.target.value)}
          style={inputStyle}
        />
      </Field>

      <Field label="默认分支">
        <input
          value={defaultBranch}
          onChange={(e) => setDefaultBranch(e.target.value)}
          style={inputStyle}
        />
      </Field>

      <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 24 }}>
        <button onClick={closeModal} style={{
          padding: '8px 16px',
          borderRadius: 'var(--radius-pill)',
          fontSize: 13,
          background: 'var(--surface-muted)',
          color: 'var(--text-secondary)',
          border: '1px solid var(--border)',
        }}>
          取消
        </button>
        <button onClick={handleSave} disabled={saving || !syncFolderPath} style={{
          padding: '8px 20px',
          borderRadius: 'var(--radius-pill)',
          fontSize: 13,
          fontWeight: 600,
          background: 'var(--accent-soft)',
          color: 'var(--accent)',
          border: '1px solid var(--accent-border)',
          opacity: (saving || !syncFolderPath) ? 0.6 : 1,
        }}>
          {saving ? '保存中...' : '保存'}
        </button>
      </div>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div style={{ marginBottom: 16 }}>
      <label style={{ display: 'block', fontSize: 12, fontWeight: 500, color: 'var(--text-secondary)', marginBottom: 6 }}>
        {label}
      </label>
      {children}
    </div>
  );
}

const inputStyle: React.CSSProperties = {
  width: '100%',
  padding: '8px 12px',
  borderRadius: '10px',
  border: '1px solid var(--border)',
  background: 'var(--page-bg)',
  color: 'var(--text-primary)',
  fontSize: 13,
  outline: 'none',
};

const smallBtnStyle: React.CSSProperties = {
  padding: '8px 14px',
  borderRadius: '10px',
  fontSize: 12,
  background: 'var(--surface-muted)',
  color: 'var(--text-primary)',
  border: '1px solid var(--border)',
  whiteSpace: 'nowrap',
};

import React from 'react';
