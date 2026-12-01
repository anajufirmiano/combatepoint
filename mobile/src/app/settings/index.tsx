import Constants from 'expo-constants';
import { type Href, Link } from 'expo-router';
import { Alert, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { API_URL } from '@/api/config';
import { Icon, type IconName } from '@/components/icon';
import { APP_NAME } from '@/components/logo';
import { Text } from '@/components/text';
import { SectionTitle } from '@/components/ui';
import { signOutAndUnregister } from '@/lib/sign-out';
import { colors, fonts, radius, spacing } from '@/lib/theme';
import { useSession } from '@/stores/session';

export default function Settings() {
  const user = useSession((s) => s.user);
  const isGym = user?.role === 'gym';

  const confirmSignOut = () =>
    Alert.alert('Sair da conta?', undefined, [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Sair', style: 'destructive', onPress: () => void signOutAndUnregister() },
    ]);

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <SectionTitle>Perfil</SectionTitle>
      <View style={styles.group}>
        {isGym ? (
          <Item icon="shield" label="Editar academia" detail="Nome, logo, endereço, contatos e regras" href="/settings/gym" />
        ) : (
          <Item icon="person" label="Editar perfil" detail="Nome, foto, cidade, peso e graduações" href="/settings/profile" />
        )}
      </View>

      <SectionTitle>Avisos</SectionTitle>
      <View style={styles.group}>
        <Item icon="bell" label="Caixa de avisos" href="/notifications" />
        {isGym ? null : (
          <Item icon="pin" label="Áreas de alerta" detail="Receba aviso de treino novo perto de você" href="/settings/areas" />
        )}
      </View>

      <SectionTitle>Conta</SectionTitle>
      <View style={styles.group}>
        <View style={styles.item}>
          <Icon name="person" size={20} color={colors.textSecondary} />
          <View style={{ flex: 1 }}>
            <Text style={styles.label}>{user?.email}</Text>
            <Text style={styles.detail}>{isGym ? 'Conta de academia' : 'Conta de atleta'}</Text>
          </View>
        </View>
        <Item icon="block" label="Bloqueados" href="/settings/blocked" />
        <Item icon="logout" label="Sair" onPress={confirmSignOut} />
        <Item icon="trash" label="Excluir conta" danger href="/settings/delete-account" />
      </View>

      <Text style={styles.footer}>
        {APP_NAME} {Constants.expoConfig?.version ?? ''}
        {__DEV__ ? `\nAPI: ${API_URL}` : ''}
      </Text>
    </ScrollView>
  );
}

function Item({
  icon,
  label,
  detail,
  href,
  onPress,
  danger,
}: {
  icon: IconName;
  label: string;
  detail?: string;
  href?: Href;
  onPress?: () => void;
  danger?: boolean;
}) {
  const color = danger ? colors.accent : colors.textPrimary;
  const content = (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [styles.item, pressed && { backgroundColor: colors.surfaceElevated }]}>
      <Icon name={icon} size={20} color={danger ? colors.accent : colors.textSecondary} />
      <View style={{ flex: 1 }}>
        <Text style={[styles.label, { color }]}>{label}</Text>
        {detail ? <Text style={styles.detail}>{detail}</Text> : null}
      </View>
      {href ? <Icon name="chevron" size={16} color={colors.borderStrong} /> : null}
    </Pressable>
  );
  return href ? (
    <Link href={href} asChild>
      {content}
    </Link>
  ) : (
    content
  );
}

const styles = StyleSheet.create({
  container: { padding: spacing.lg, gap: spacing.md, paddingBottom: spacing.xxl * 2 },
  group: {
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    overflow: 'hidden',
  },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md + 2,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  label: { fontFamily: fonts.bodySemi, fontSize: 15, color: colors.textPrimary },
  detail: { fontFamily: fonts.body, fontSize: 13, color: colors.textSecondary },
  footer: { color: colors.borderStrong, fontSize: 12, textAlign: 'center', marginTop: spacing.lg },
});
