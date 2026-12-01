/**
 * CombatePoint — Design Tokens de cor (Dark Mode nativo)
 * Conceito: "Asfalto & Tatame"
 * - Cores FRIAS = identidade permanente (modalidade do treino)
 * - Cores QUENTES = ação e tempo (CTA, "Hoje", status de acesso)
 * Contrastes medidos contra `background` (WCAG 2.2).
 */
export const colors = {
  // Base (60%)
  background: '#121416', // asfalto: fundo de telas e do mapa
  surface: '#1B1E21', // cards, bottom sheet recolhido, tab bar (30%)
  surfaceElevated: '#262A2E', // bottom sheet aberto, modais, menus
  border: '#383D42', // divisores decorativos (não usar em inputs)
  borderStrong: '#6E767E', // bordas de input/chips outline — ≥3:1 em surface
  // Marca e ação (10%)
  primary: '#FF7A2E', // Laranja Brasa — CTAs, "E" do logo, tab ativa (7.1:1)
  onPrimary: '#1A0B02', // texto/ícone sobre primary (7.4:1)
  accent: '#FF4D5E', // Vermelho Sinal — selo "ACONTECENDO HOJE" (5.7:1)
  onAccent: '#140809', // texto sobre accent (6.1:1)
  // Modalidades (cores frias)
  grapplingTag: '#A98BFF', // Roxo Faixa — Jiu-Jitsu, Luta-Livre, Judô, Wrestling (6.9:1)
  strikingTag: '#3FC1D9', // Azul Córner — Muay Thai, Boxe, Taekwondo, MMA (8.7:1)
  // Texto
  textPrimary: '#ECE7DF', // off-white "osso" (15:1)
  textSecondary: '#A39D94', // metadados, horários, distância (6.9:1)
  // Status de acesso
  success: '#3DD68C', // Entrada Gratuita (9.8:1)
  warning: '#F5B841', // Sob Aprovação (10.4:1)
  dayUse: '#ECE7DF', // Day Use — chip outline neutro + ícone de ticket
} as const;

/** Fundos translúcidos para chips/tags (cor do texto = token cheio). */
export const tints = {
  primary: 'rgba(255, 122, 46, 0.14)',
  accent: 'rgba(255, 77, 94, 0.16)',
  grappling: 'rgba(169, 139, 255, 0.14)',
  striking: 'rgba(63, 193, 217, 0.14)',
  success: 'rgba(61, 214, 140, 0.14)',
  warning: 'rgba(245, 184, 65, 0.14)',
} as const;

/** Estados de interação por variação tonal (sem cores novas). */
export const states = {
  primaryPressed: '#E5651C',
  primaryDisabled: 'rgba(255, 122, 46, 0.35)',
  surfacePressed: '#22262A',
  focusRing: '#FF7A2E',
} as const;

export type ColorToken = keyof typeof colors;

/** Famílias carregadas em app/_layout.tsx. Space Grotesk = presença; Inter = leitura. */
export const fonts = {
  display: 'SpaceGrotesk_700Bold',
  displaySemi: 'SpaceGrotesk_600SemiBold',
  displayMedium: 'SpaceGrotesk_500Medium',
  body: 'Inter_400Regular',
  bodyMedium: 'Inter_500Medium',
  bodySemi: 'Inter_600SemiBold',
  bodyBold: 'Inter_700Bold',
} as const;

export const spacing = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;
/** Cantos firmes: nada de arredondado de iOS. `pill` fica só na barra de navegação. */
export const radius = { sm: 6, md: 8, lg: 10, pill: 999 } as const;

export const font = {
  title: { fontFamily: fonts.display, fontSize: 26, letterSpacing: -0.5, color: colors.textPrimary },
  heading: { fontFamily: fonts.display, fontSize: 19, letterSpacing: -0.2, color: colors.textPrimary },
  body: { fontFamily: fonts.body, fontSize: 15, lineHeight: 21, color: colors.textPrimary },
  caption: { fontFamily: fonts.body, fontSize: 13, lineHeight: 18, color: colors.textSecondary },
  /** Horários e distâncias: números com peso. */
  numeric: { fontFamily: fonts.displaySemi, fontVariant: ['tabular-nums' as const], color: colors.textPrimary },
  label: {
    fontFamily: fonts.bodySemi,
    fontSize: 12,
    letterSpacing: 0.6,
    textTransform: 'uppercase' as const,
    color: colors.textSecondary,
  },
};

/** Espaço livre no fim das telas de aba para a barra flutuante não cobrir conteúdo. */
export const TAB_BAR_CLEARANCE = 104;
