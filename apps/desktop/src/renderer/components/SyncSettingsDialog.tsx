import { useState, useEffect } from 'react';
import { useModalStore } from '../stores/modal-store';
import { useSyncStore } from '../stores/sync-store';
import { desktopApi } from '../api';

export function SyncSettingsDialog() {
  const closeModal = useModalStore((s) => s.closeModal);
  const syncFolderPath = useSyncStore((s) => s.syncFolderPath);
  const configureAndClone = useSyncStore((s) => s.configureAndClone);
  const configureLocal = useSyncStore((s) => s.configureLocal);

  const [remoteUrl, setRemoteUrl] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [token, setToken] = useState('');
  const [deviceName, setDeviceName] = useState('Desktop');
  const [defaultBranch, setDefaultBranch] = useState('main');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    desktopApi.settings.get().then((config) => {
      if (config?.sync) {
        setRemoteUrl(config.sync.remoteUrl || '');
        setUsername(config.sync.username || '');
        setEmail(config.sync.email || '');
        setToken(config.sync.token || '');
        setDeviceName(config.sync.deviceName || 'Desktop');
        setDefaultBranch(config.sync.defaultBranch || 'main');
      }
    }).catch(() => {
      // Fallback to localStorage
      try {
        const raw = localStorage.getItem('doc.sync-settings');
        if (raw) {
          const s = JSON.parse(raw);
          setRemoteUrl(s.remoteUrl || '');
          setUsername(s.username || '');
          setEmail(s.email || '');
          setToken(s.token || '');
          setDeviceName(s.deviceName || 'Desktop');
          setDefaultBranch(s.defaultBranch || 'main');
        }
      } catch { /* defaults */ }
    });
  }, []);

  const handleSave = async () => {
    if (!syncFolderPath) return;
    setSaving(true);
    setError(null);

    const config = {
      remoteUrl: remoteUrl.trim(),
      username: username.trim() || 'Doc User',
      email: email.trim() || 'doc@local',
      token: token.trim() || undefined,
      deviceName: deviceName.trim() || 'Desktop',
      defaultBranch: defaultBranch.trim() || 'main',
    };

    if (!config.remoteUrl) {
      setError('请输入远端仓库地址');
      setSaving(false);
      return;
    }

    // Save config first
    const ok = await configureLocal(config, syncFolderPath);
    if (!ok) {
      setSaving(false);
      setError('配置保存失败');
      return;
    }

    // Trigger clone-first initialization
    try {
      const result = await desktopApi.git.ensureSyncRepo(syncFolderPath, config);
      if (result.status === 'cloned') {
        console.log('[sync] Clone successful');
      } else if (result.status === 'error') {
        setError(result.message || '克隆远端仓库失败');
        setSaving(false);
        return;
      }
    } catch (e) {
      console.error('[sync] Clone failed:', e);
      setError('克隆远端仓库失败，请检查 remoteUrl 和网络连接');
      setSaving(false);
      return;
    }

    setSaving(false);
    closeModal();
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
        配置 Git 远端仓库。同步区由 Doc. 自动管理。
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

      <Field label="同步区位置">
        <input
          value={syncFolderPath || '（未初始化）'}
          readOnly
          style={{ ...inputStyle, color: 'var(--text-muted)', background: 'var(--surface-muted)' }}
        />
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
        <button onClick={handleSave} disabled={saving} style={{
          padding: '8px 20px',
          borderRadius: 'var(--radius-pill)',
          fontSize: 13,
          fontWeight: 600,
          background: 'var(--accent-soft)',
          color: 'var(--accent)',
          border: '1px solid var(--accent-border)',
          opacity: saving ? 0.6 : 1,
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

import React from 'react';