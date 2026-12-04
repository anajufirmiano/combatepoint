import { type ReactNode, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  type PressableProps,
  StyleSheet,
  TextInput,
  type TextInputInstance,
  type TextInputProps,
  View,
  type ViewStyle,
} from 'react-native';

import { Icon, type IconName } from '@/components/icon';
import { Text } from '@/components/text';
import { colors, font, fonts, radius, spacing, states, tints } from '@/lib/theme';

type ButtonProps = Omit<PressableProps, 'children' | 'style'> & {
  title: string;
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  loading?: boolean;
  style?: ViewStyle;
};

export function Button({ title, variant = 'primary', loading, disabled, style, ...rest }: ButtonProps) {
  const isDisabled = disabled || loading;
  const textColor = {
    primary: colors.onPrimary,
    secondary: colors.textPrimary,
    ghost: colors.primary,
    danger: colors.accent,
  }[variant];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!isDisabled, busy: !!loading }}
      disabled={isDisabled}
      style={({ pressed }) => [
        styles.button,
        styles[variant],
        pressed && variant === 'primary' && { backgroundColor: states.primaryPressed },
        pressed && variant !== 'primary' && { backgroundColor: states.surfacePressed },
        isDisabled && variant === 'primary' && { backgroundColor: states.primaryDisabled },
        isDisabled && variant !== 'primary' && { opacity: 0.5 },
        style,
      ]}
      {...rest}>
      {loading ? (
        <ActivityIndicator color={textColor} />
      ) : (
        <Text style={[styles.buttonText, { color: textColor }]}>{title}</Text>
      )}
    </Pressable>
  );
}

/**
 * Campo de texto com rótulo e erro. Com `secureTextEntry` (senha) ganha um botão de olho
 * para mostrar/ocultar os caracteres, sem apagar o que foi digitado nem tirar o foco.
 */
export function TextField({
  label,
  error,
  style,
  secureTextEntry,
  ...rest
}: TextInputProps & { label: string; error?: string }) {
  const inputRef = useRef<TextInputInstance>(null);
  const [hidden, setHidden] = useState(true);
  const isPassword = !!secureTextEntry;

  const toggle = () => {
    const focused = inputRef.current?.isFocused() ?? false;
    setHidden((h) => !h);
    // Trocar secureTextEntry pode fazer o teclado piscar: devolve o foco se estava no campo
    if (focused) requestAnimationFrame(() => inputRef.current?.focus());
  };

  return (
    <View style={{ gap: spacing.xs }}>
      <Text style={font.label}>{label}</Text>
      <View style={styles.inputRow}>
        <TextInput
          ref={inputRef}
          placeholderTextColor={colors.borderStrong}
          selectionColor={colors.primary}
          cursorColor={colors.primary}
          style={[
            styles.input,
            isPassword && styles.inputWithToggle,
            error && { borderColor: colors.accent },
            style,
          ]}
          accessibilityLabel={label}
          secureTextEntry={isPassword && hidden}
          autoCapitalize={isPassword ? 'none' : undefined}
          autoCorrect={isPassword ? false : undefined}
          {...rest}
        />
        {isPassword ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={hidden ? 'Mostrar senha' : 'Ocultar senha'}
            onPress={toggle}
            hitSlop={4}
            style={({ pressed }) => [styles.eye, pressed && { opacity: 0.6 }]}>
            <Icon name={hidden ? 'eye' : 'eyeSlash'} size={20} color={colors.textSecondary} />
          </Pressable>
        ) : null}
      </View>
      {error ? <Text style={styles.error}>{error}</Text> : null}
    </View>
  );
}

/** Link de texto (ação secundária: "Esqueci minha senha", "Criar conta"). Área de toque de 44 pt. */
export function TextLink({
  title,
  onPress,
  align = 'center',
  subtle,
}: {
  title: string;
  onPress: () => void;
  align?: 'center' | 'flex-end' | 'flex-start';
  /** Ação terciária: texto menor e neutro, sem cor de destaque (mantém 44 pt de toque). */
  subtle?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={title}
      onPress={onPress}
      hitSlop={8}
      style={({ pressed }) => [styles.link, { alignSelf: align }, pressed && { opacity: 0.6 }]}>
      <Text style={[styles.linkText, subtle && styles.linkSubtle]}>{title}</Text>
    </Pressable>
  );
}

/** Chip de seleção: outline firme; selecionado ganha o tom (âmbar por padrão). */
export function Chip({
  label,
  selected,
  onPress,
  color = colors.primary,
  tint = tints.primary,
}: {
  label: string;
  selected?: boolean;
  onPress?: () => void;
  color?: string;
  tint?: string;
}) {
  return (
    <Pressable
      accessibilityRole={onPress ? 'button' : 'text'}
      accessibilityState={{ selected: !!selected }}
      onPress={onPress}
      style={({ pressed }) => [
        styles.chip,
        pressed && { backgroundColor: states.surfacePressed },
        selected && { backgroundColor: tint, borderColor: color },
      ]}>
      <Text style={[styles.chipText, selected && { color }]}>{label}</Text>
    </Pressable>
  );
}

type Tone = 'neutral' | 'accent' | 'success' | 'warning' | 'primary';

const TONE: Record<Tone, { fg: string; bg: string }> = {
  neutral: { fg: colors.textSecondary, bg: colors.surfaceElevated },
  primary: { fg: colors.primary, bg: tints.primary },
  accent: { fg: colors.accent, bg: tints.accent },
  success: { fg: colors.success, bg: tints.success },
  warning: { fg: colors.warning, bg: tints.warning },
};

export function Badge({ label, tone = 'neutral' }: { label: string; tone?: Tone }) {
  const t = TONE[tone];
  return (
    <View style={[styles.badge, { backgroundColor: t.bg }]}>
      <Text style={[styles.badgeText, { color: t.fg }]}>{label}</Text>
    </View>
  );
}

export function Card({ children, style }: { children: ReactNode; style?: ViewStyle }) {
  return <View style={[styles.card, style]}>{children}</View>;
}

/** Título de seção com um traço âmbar à esquerda. */
export function SectionTitle({ children }: { children: ReactNode }) {
  return (
    <View style={styles.sectionRow}>
      <View style={styles.sectionMark} />
      <Text style={styles.sectionTitle} accessibilityRole="header">
        {children}
      </Text>
    </View>
  );
}

export function Loading() {
  return (
    <View style={styles.center}>
      <ActivityIndicator color={colors.primary} size="large" />
    </View>
  );
}

export function EmptyState({ title, message, action }: { title: string; message?: string; action?: ReactNode }) {
  return (
    <View style={[styles.center, { padding: spacing.xxl, gap: spacing.sm }]}>
      <Text style={[font.heading, { textAlign: 'center' }]}>{title}</Text>
      {message ? <Text style={[font.caption, { textAlign: 'center' }]}>{message}</Text> : null}
      {action}
    </View>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <EmptyState
      title="Não foi possível carregar"
      message={message}
      action={onRetry ? <Button title="Tentar de novo" variant="secondary" onPress={onRetry} /> : null}
    />
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: 50,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.lg,
  },
  primary: { backgroundColor: colors.primary },
  secondary: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.borderStrong },
  ghost: { backgroundColor: 'transparent' },
  danger: { backgroundColor: 'transparent', borderWidth: 1, borderColor: colors.accent },
  buttonText: { fontFamily: fonts.display, fontSize: 16, letterSpacing: 0.4, textTransform: 'uppercase' },
  input: {
    minHeight: 48,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: colors.surface,
    color: colors.textPrimary,
    paddingHorizontal: spacing.md,
    fontSize: 16,
    fontFamily: fonts.body,
  },
  inputRow: { justifyContent: 'center' },
  inputWithToggle: { paddingRight: 48 },
  // Área de toque de 44 pt, centralizada na altura do campo, colada à borda direita
  eye: {
    position: 'absolute',
    right: 2,
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  error: { color: colors.accent, fontSize: 13 },
  link: { minHeight: 44, justifyContent: 'center' },
  linkText: { fontFamily: fonts.bodySemi, fontSize: 15, color: colors.primary },
  linkSubtle: { fontSize: 14, color: colors.textSecondary, textDecorationLine: 'underline' },
  chip: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: colors.surface,
  },
  chipText: { color: colors.textSecondary, fontSize: 14, fontWeight: '600' },
  badge: { paddingHorizontal: spacing.sm, paddingVertical: 3, borderRadius: radius.sm },
  badgeText: { fontSize: 11, fontWeight: '700', letterSpacing: 0.5, textTransform: 'uppercase' },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    gap: spacing.sm,
  },
  sectionRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  sectionMark: { width: 3, height: 14, backgroundColor: colors.primary },
  sectionTitle: {
    fontFamily: fonts.displaySemi,
    color: colors.textPrimary,
    fontSize: 14,
    textTransform: 'uppercase',
    letterSpacing: 0.8,
  },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
});

/**
 * Seletor de duas ou mais visões da mesma tela (ex.: Atletas | Academias).
 * Cada opção tem 44 pt de altura e divide a largura por igual.
 */
export function Segmented<T extends string>({
  options,
  value,
  onChange,
}: {
  options: { value: T; label: string; icon?: IconName }[];
  value: T;
  onChange: (v: T) => void;
}) {
  return (
    <View style={segmentStyles.segment} accessibilityRole="tablist">
      {options.map((o) => {
        const on = value === o.value;
        return (
          <Pressable
            key={o.value}
            accessibilityRole="tab"
            accessibilityLabel={o.label}
            accessibilityState={{ selected: on }}
            onPress={() => onChange(o.value)}
            style={[segmentStyles.segmentItem, on && segmentStyles.segmentOn]}>
            {o.icon ? <Icon name={o.icon} size={16} color={on ? colors.onPrimary : colors.textSecondary} /> : null}
            <Text style={[segmentStyles.segmentText, on && { color: colors.onPrimary }]} numberOfLines={1}>
              {o.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const segmentStyles = StyleSheet.create({
  segment: {
    flexDirection: 'row',
    padding: 4,
    gap: 4,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  segmentItem: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    minHeight: 44,
    paddingHorizontal: spacing.sm,
    borderRadius: radius.sm,
  },
  segmentOn: { backgroundColor: colors.primary },
  segmentText: { fontFamily: fonts.displaySemi, fontSize: 14, color: colors.textSecondary },
});
