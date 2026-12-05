import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Icon } from '@/components/icon';
import { Text } from '@/components/text';
import { openLegal, PRIVACY_URL, TERMS_URL } from '@/lib/legal';
import { colors, font, radius, spacing } from '@/lib/theme';

type CheckProps = {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
  children?: ReactNode;
  error?: string;
};

/** Caixa de seleção com área de toque de 44 pt (aceite de termos, autorização). */
export function ConsentCheck({ checked, onChange, label, children, error }: CheckProps) {
  return (
    <View style={{ gap: spacing.xs }}>
      <Pressable
        accessibilityRole="checkbox"
        accessibilityLabel={label}
        accessibilityState={{ checked }}
        onPress={() => onChange(!checked)}
        style={styles.row}>
        <View style={[styles.box, checked && styles.boxOn]}>
          {checked ? <Icon name="check" size={16} color={colors.background} /> : null}
        </View>
        <View style={{ flex: 1 }}>{children ?? <Text style={font.body}>{label}</Text>}</View>
      </Pressable>
      {error ? <Text style={styles.error}>{error}</Text> : null}
    </View>
  );
}

/** Texto do aceite com os links para os documentos. */
export function TermsLabel() {
  return (
    <Text style={font.body}>
      Li e aceito os{' '}
      <Text style={styles.link} accessibilityRole="link" onPress={() => openLegal(TERMS_URL)}>
        Termos de Uso
      </Text>{' '}
      e a{' '}
      <Text style={styles.link} accessibilityRole="link" onPress={() => openLegal(PRIVACY_URL)}>
        Política de Privacidade
      </Text>
      .
    </Text>
  );
}

export const TERMS_CHECK_LABEL = 'Aceito os Termos de Uso e a Política de Privacidade';
export const GUARDIAN_CHECK_LABEL = 'Sou o responsável legal ou tenho a autorização dele';
export const CHILD_GUARDIAN_CHECK_LABEL = 'Sou pai, mãe ou responsável legal e autorizo o cadastro desta criança';
export const ADULT_CHECK_LABEL = 'Declaro que tenho 18 anos ou mais';

/** Textos da autorização do responsável (LGPD art. 14), em destaque no cadastro. */
export const GUARDIAN_TEXT =
  'Menor de 18 anos: sou o responsável legal ou tenho a autorização dele para este cadastro.';
export const CHILD_GUARDIAN_TEXT =
  'Menor de 12 anos: sou pai, mãe ou responsável legal desta criança, estou fazendo este cadastro por ela e autorizo o CombatePoint a tratar os dados dela como explica a Política de Privacidade.';
export const ADULT_TEXT = 'Declaro que tenho 18 anos ou mais e que posso representar esta academia ou organização.';

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 44 },
  box: {
    width: 24,
    height: 24,
    borderRadius: radius.sm,
    borderWidth: 2,
    borderColor: colors.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  boxOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  link: { color: colors.primary, textDecorationLine: 'underline' },
  error: { color: colors.accent },
});
