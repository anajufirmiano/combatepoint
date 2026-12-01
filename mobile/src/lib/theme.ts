export const colors = {
  background: '#0B0B0D',
  surface: '#16161A',
  surfaceRaised: '#1F1F25',
  border: '#2A2A31',
  text: '#F5F5F7',
  textMuted: '#A1A1AA',
  textFaint: '#6B6B75',
  accent: '#E5383B',
  accentPressed: '#BA181B',
  accentSoft: 'rgba(229, 56, 59, 0.16)',
  success: '#34C759',
  warning: '#FFB020',
  grappling: '#4F8CFF',
  striking: '#E5383B',
  hybrid: '#B26BFF',
} as const;

export const spacing = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;
export const radius = { sm: 8, md: 12, lg: 16, pill: 999 } as const;
export const font = {
  title: { fontSize: 24, fontWeight: '800' as const, color: colors.text },
  heading: { fontSize: 18, fontWeight: '700' as const, color: colors.text },
  body: { fontSize: 15, color: colors.text },
  caption: { fontSize: 13, color: colors.textMuted },
};
