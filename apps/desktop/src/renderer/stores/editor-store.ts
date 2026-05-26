import { create } from 'zustand';
import type { EditorMode, SidebarTab } from '@doc/core/types';

interface EditorStore {
  mode: EditorMode;
  sidebarTab: SidebarTab;
  sidebarCollapsed: boolean;
  themeMode: 'light' | 'dark';
  outline: Array<{ id: string; level: number; title: string; line: number; active?: boolean }>;

  setMode: (mode: EditorMode) => void;
  setSidebarTab: (tab: SidebarTab) => void;
  toggleSidebar: () => void;
  setThemeMode: (mode: 'light' | 'dark') => void;
  setOutline: (outline: Array<{ id: string; level: number; title: string; line: number; active?: boolean }>) => void;
}

export const useEditorStore = create<EditorStore>((set) => ({
  mode: 'source',
  sidebarTab: 'files',
  sidebarCollapsed: false,
  themeMode: 'light',
  outline: [],

  setMode: (mode) => set({ mode }),
  setSidebarTab: (tab) => set({ sidebarTab: tab }),
  toggleSidebar: () => set((s) => ({ sidebarCollapsed: !s.sidebarCollapsed })),
  setThemeMode: (themeMode) => set({ themeMode }),
  setOutline: (outline) => set({ outline }),
}));
