export interface ThemeTokens {
  bg: string;
  pageBg: string;
  surface: string;
  surfaceMuted: string;
  surfaceHover: string;
  border: string;
  borderStrong: string;
  textPrimary: string;
  textSecondary: string;
  textMuted: string;
  accent: string;
  accentHover: string;
  accentSoft: string;
  accentSofter: string;
  accentBorder: string;
  success: string;
  warning: string;
  danger: string;
  info: string;
  shadowSoft: string;
  radiusSm: string;
  radiusMd: string;
  radiusLg: string;
  radiusPill: string;
}

export const lightTheme: ThemeTokens = {
  bg: '#FAFAFA',
  pageBg: '#FFFFFF',
  surface: '#FFFFFF',
  surfaceMuted: '#F6F6F8',
  surfaceHover: '#F1F1F4',
  border: '#E8E8EE',
  borderStrong: '#D7D7E2',
  textPrimary: '#1F1F23',
  textSecondary: '#6F6F7A',
  textMuted: '#A0A0AA',
  accent: '#8B5CF6',
  accentHover: '#7C3AED',
  accentSoft: '#F2ECFF',
  accentSofter: '#F8F5FF',
  accentBorder: '#D8C7FF',
  success: '#22C55E',
  warning: '#F59E0B',
  danger: '#EF4444',
  info: '#3B82F6',
  shadowSoft: '0 8px 28px rgba(15, 15, 20, 0.06)',
  radiusSm: '8px',
  radiusMd: '12px',
  radiusLg: '18px',
  radiusPill: '999px',
};

export const darkTheme: ThemeTokens = {
  bg: '#1E1E21',
  pageBg: '#26262A',
  surface: '#26262A',
  surfaceMuted: '#2F2F35',
  surfaceHover: '#3A3A42',
  border: '#3A3A42',
  borderStrong: '#4A4A55',
  textPrimary: '#F2F2F3',
  textSecondary: '#B8B8C0',
  textMuted: '#7D7D88',
  accent: '#A78BFA',
  accentHover: '#C4B5FD',
  accentSoft: '#332A4A',
  accentSofter: '#2D243F',
  accentBorder: '#5B4A82',
  success: '#4ADE80',
  warning: '#FBBF24',
  danger: '#F87171',
  info: '#60A5FA',
  shadowSoft: '0 8px 28px rgba(0, 0, 0, 0.3)',
  radiusSm: '8px',
  radiusMd: '12px',
  radiusLg: '18px',
  radiusPill: '999px',
};
