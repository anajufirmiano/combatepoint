/**
 * CombatePoint — Design Tokens de cor (Dark Mode nativo)
 * Brand Kit "Petróleo & Âmbar" (BRAND_BOOK.md, dez/2026)
 * - Cores QUENTES = ação (CTA, foco, "acontecendo hoje", centro do logo Tatame)
 * - Cores FRIAS = categoria do treino (Grappling círculo, Trocação losango)
 * Contrastes medidos contra `background` (WCAG 2.2).
 */
export const colors = {
  // Base (60%)
  background: '#071113', // Asfalto Petróleo: fundo de telas e do mapa
  surface: '#0D191C', // cards, bottom sheet recolhido, tab bar (30%)
  surfaceElevated: '#152326', // bottom sheet aberto, modais, menus
  border: '#273638', // divisores decorativos (não usar em inputs)
  borderStrong: '#5F6F72', // bordas de input/chips outline — 3,6:1 no fundo
  // Marca (30%)
  secondary: '#2C6B75', // Petróleo: splash, capas, convites
  onSecondary: '#EDE6DE', // texto sobre Petróleo (4,9:1, só títulos)
  // Ação (10%)
  primary: '#F0B34A', // Âmbar — CTAs, centro do logo, tab ativa (10,2:1)
  onPrimary: '#071113', // texto/ícone sobre primary (10,2:1)
  accent: '#FF7A8A', // Vermelho Alerta — erros, cancelado, lotado, badge (7,7:1)
  onAccent: '#071113', // texto sobre accent (7,7:1)
  // Modalidades (cores frias; só mapa, selos e filtros)
  grapplingTag: '#5ECBAE', // Verde Tatame — Jiu-Jitsu, Luta-Livre, Judô, Wrestling · círculo (9,7:1)
  strikingTag: '#7AB4FF', // Azul Córner — Muay Thai, Boxe, Taekwondo, MMA · losango (8,9:1)
  // Texto
  textPrimary: '#EDE6DE', // off-white "osso" (15,5:1)
  textSecondary: '#9DAFB2', // metadados, horários, distância (8,4:1)
  // Status de acesso / feedback do sistema
  success: '#8FD67E', // Entrada Gratuita (11:1)
  warning: '#FFD36B', // Sob Aprovação (13,5:1) — nunca como botão preenchido
  info: '#8EC9D3',
  dayUse: '#EDE6DE', // Day Use — chip outline neutro + ícone de ticket
} as const;

/** Fundos translúcidos para chips/tags (cor do texto = token cheio). */
export const tints = {
  primary: 'rgba(240, 179, 74, 0.16)',
  accent: 'rgba(255, 122, 138, 0.14)',
  grappling: 'rgba(94, 203, 174, 0.14)',
  striking: 'rgba(122, 180, 255, 0.14)',
  success: 'rgba(143, 214, 126, 0.14)',
  warning: 'rgba(255, 211, 107, 0.14)',
} as const;

/** Estados de interação por variação tonal (sem cores novas). */
export const states = {
  primaryPressed: '#D69A30', // texto escuro segue 7,8:1
  primaryDisabled: 'rgba(240, 179, 74, 0.35)',
  surfacePressed: '#122023',
  focusRing: '#F0B34A',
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
