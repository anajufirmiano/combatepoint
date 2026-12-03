import Constants from 'expo-constants';
import { type Href, Link } from 'expo-router';
import type { ReactNode } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { API_URL } from '@/api/config';
import { Icon, type IconName } from '@/components/icon';
import { APP_NAME } from '@/components/logo';
import { Text } from '@/components/text';
import { signOutAndUnregister } from '@/lib/sign-out';
import { colors, fonts, radius, spacing, states, tints } from '@/lib/theme';
import { useSession } from '@/stores/session';

/**
 * Configurações em três cartões: Perfil / Academia · Localização e
 * notificações · Segurança e saída. Nada solto fora dos cartões.
 */
export default function Settings() {
  const user = useSession((s) => s.user);
  const isGym = user?.role === 'gym';
  const initial = (user?.full_name ?? user?.email ?? '?').trim().charAt(0).toUpperCase();

  const confirmSignOut = () =>
    Alert.alert('Sair da conta?', undefined, [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Sair', style: 'destructive', onPress: () => void signOutAndUnregister() },
    ]);

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Group title={isGym ? 'Academia' : 'Perfil'} icon={isGym ? 'gym' : 'person'}>
        <View style={styles.account} accessibilityLabel={`Conta: ${user?.full_name ?? ''} ${user?.email ?? ''}`}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>{initial}</Text>
          </View>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={styles.label} numberOfLines={1}>
              {user?.full_name ?? 'Sem nome'}
            </Text>
            <Text style={styles.detail} numberOfLines={1}>
              {user?.email}
            </Text>
          </View>
          <View style={styles.roleBadge}>
            <Text style={styles.roleText}>{isGym ? 'Academia' : 'Atleta'}</Text>
          </View>
        </View>
        {isGym ? (
          <Item icon="gym" label="Editar academia" detail="Nome, logo, endereço, contatos e regras" href="/settings/gym" />
        ) : (
          <>
            <Item icon="person" label="Editar perfil" detail="Nome, foto, cidade, peso e graduações" href="/settings/profile" />
            <Item
              icon="gym"
              label="Academia que frequenta"
              detail={user?.home_gym_name ?? 'Aparece ao seu lado no ranking'}
              href="/settings/home-gym"
            />
          </>
        )}
      </Group>

      <Group title="Localização e notificações" icon="pin">
        {isGym ? null : (
          <Item icon="locate" label="Áreas de alerta" detail="Aviso de treino novo perto de você" href="/settings/areas" />
        )}
        <Item icon="bell" label="Caixa de avisos" detail="Presenças, cancelamentos e lembretes" href="/notifications" />
      </Group>

      <Group title="Segurança e conta" icon="lock">
        <Item icon="block" label="Bloqueados" detail="Quem não vê você nem suas fotos" href="/settings/blocked" />
        <Item icon="logout" label="Sair da conta" onPress={confirmSignOut} />
        <Item icon="trash" label="Excluir conta" detail="Apaga seus dados de vez" danger href="/settings/delete-account" />
        <View style={styles.version}>
          <Text style={styles.versionText}>
            {APP_NAME} {Constants.expoConfig?.version ?? ''}
            {__DEV__ ? ` · API: ${API_URL}` : ''}
          </Text>
        </View>
      </Group>
    </ScrollView>
  );
}

/** Cartão de seção: título dentro do contêiner, itens alinhados com o mesmo recuo. */
function Group({ title, icon, children }: { title: string; icon: IconName; children: ReactNode }) {
  return (
    <View style={styles.group}>
      <View style={styles.groupHeader}>
        <Icon name={icon} size={16} color={colors.primary} />
        <Text style={styles.groupTitle} accessibilityRole="header">
          {title}
        </Text>
      </View>
      {children}
    </View>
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
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [styles.item, pressed && { backgroundColor: states.surfacePressed }]}>
      <View style={[styles.itemIcon, danger && { backgroundColor: tints.accent }]}>
        <Icon name={icon} size={18} color={danger ? colors.accent : colors.textSecondary} />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={[styles.label, { color }]}>{label}</Text>
        {detail ? (
          <Text style={styles.detail} numberOfLines={1}>
            {detail}
          </Text>
        ) : null}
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

const ICON_BOX = 32;

const styles = StyleSheet.create({
  container: { padding: spacing.lg, gap: spacing.lg, paddingBottom: spacing.xxl * 2 },
  group: {
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    overflow: 'hidden',
  },
  groupHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.lg,
    paddingBottom: spacing.sm,
  },
  groupTitle: {
    fontFamily: fonts.bodySemi,
    fontSize: 12,
    letterSpacing: 0.6,
    textTransform: 'uppercase',
    color: colors.textSecondary,
  },
  account: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: tints.primary,
    borderWidth: 1,
    borderColor: colors.primary,
  },
  avatarText: { fontFamily: fonts.display, fontSize: 20, color: colors.primary },
  roleBadge: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.borderStrong,
  },
  roleText: { fontFamily: fonts.bodySemi, fontSize: 11, letterSpacing: 0.4, color: colors.textSecondary },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: 56,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  itemIcon: {
    width: ICON_BOX,
    height: ICON_BOX,
    borderRadius: radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceElevated,
  },
  label: { fontFamily: fonts.bodySemi, fontSize: 15, color: colors.textPrimary },
  detail: { fontFamily: fonts.body, fontSize: 13, color: colors.textSecondary },
  version: {
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  versionText: { fontFamily: fonts.body, fontSize: 12, color: colors.textSecondary },
});
