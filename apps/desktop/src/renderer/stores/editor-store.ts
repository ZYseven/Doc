import { create } from 'zustand';
import type { EditorMode, SidebarTab, ThemeMode } from '@doc/core/types';

interface EditorStore {
  mode: EditorMode;
  sidebarTab: SidebarTab;
  sidebarCollapsed: boolean;
  sidebarHidden: boolean;
  themeMode: ThemeMode;
  accentColor: string;
  outline: Array<{ id: string; level: number; title: string; line: number; active?: boolean }>;
  activeOutlineId: string | null;

  setMode: (mode: EditorMode) => void;
  setSidebarTab: (tab: SidebarTab) => void;
  toggleSidebar: () => void;
  toggleSidebarHidden: () => void;
  setThemeMode: (mode: ThemeMode) => void;
  setAccentColor: (color: string) => void;
  setOutline: (outline: Array<{ id: string; level: number; title: string; line: number; active?: boolean }>) => void;
  setActiveOutlineId: (id: string | null) => void;
}

export const useEditorStore = create<EditorStore>((set) => ({
  mode: 'preview',
  sidebarTab: 'files',
  sidebarCollapsed: false,
  sidebarHidden: false,
  themeMode: 'system',
  accentColor: '#7E6BE8',
  outline: [],
  activeOutlineId: null,

  setMode: (mode) => set({ mode }),
  setSidebarTab: (tab) => set({ sidebarTab: tab }),
  toggleSidebar: () => set((s) => ({ sidebarCollapsed: !s.sidebarCollapsed })),
  toggleSidebarHidden: () => set((s) => ({ sidebarHidden: !s.sidebarHidden })),
  setThemeMode: (themeMode) => set({ themeMode }),
  setAccentColor: (accentColor) => set({ accentColor }),
  setOutline: (outline) => set({ outline }),
  setActiveOutlineId: (activeOutlineId) => set({ activeOutlineId }),
}));
