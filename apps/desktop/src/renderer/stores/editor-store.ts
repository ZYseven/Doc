import { create } from 'zustand';
import type { EditorMode, SidebarTab, ThemeMode } from '@doc/core/types';

interface EditorStore {
  mode: EditorMode;
  sidebarTab: SidebarTab;
  sidebarCollapsed: boolean;
  themeMode: ThemeMode;
  outline: Array<{ id: string; level: number; title: string; line: number; active?: boolean }>;

  setMode: (mode: EditorMode) => void;
  setSidebarTab: (tab: SidebarTab) => void;
  toggleSidebar: () => void;
  setThemeMode: (mode: ThemeMode) => void;
  setOutline: (outline: Array<{ id: string; level: number; title: string; line: number; active?: boolean }>) => void;
}

export const useEditorStore = create<EditorStore>((set) => ({
  mode: 'preview',
  sidebarTab: 'files',
  sidebarCollapsed: false,
  themeMode: 'system',
  outline: [],

  setMode: (mode) => set({ mode }),
  setSidebarTab: (tab) => set({ sidebarTab: tab }),
  toggleSidebar: () => set((s) => ({ sidebarCollapsed: !s.sidebarCollapsed })),
  setThemeMode: (themeMode) => set({ themeMode }),
  setOutline: (outline) => set({ outline }),
}));
