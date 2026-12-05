import Constants from 'expo-constants';
import { type Href, router } from 'expo-router';
import { type ReactNode, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { errorMessage } from '@/api/client';
import { API_URL } from '@/api/config';
import { Icon, type IconName } from '@/components/icon';
import { APP_NAME } from '@/components/logo';
import { PressableLink } from '@/components/pressable-link';
import { Text } from '@/components/text';
import { Button } from '@/components/ui';
import { downloadMyData } from '@/lib/data-export';
import { openLegal, PRIVACY_URL, TERMS_URL } from '@/lib/legal';
import { signOutAndUnregister } from '@/lib/sign-out';
import { colors, fonts, radius, spacing, states, tints } from '@/lib/theme';
import { useSession } from '@/stores/session';

/**
 * Configurações em três cartões: Perfil / Academia · Localização e
 * notificações · Segurança e conta. Grid de 8 pt: todo cartão tem padding 16,
 * a ação principal ocupa a largura toda e as linhas têm 48 pt de toque, com
 * ícone, texto e seta distribuídos em space-between. Nada encosta na borda.
 */
export default function Settings() {
  const user = useSession((s) => s.user);
  const isGym = user?.role === 'gym';
  const initial = (user?.full_name ?? user?.email ?? '?').trim().charAt(0).toUpperCase();
  const [exporting, setExporting] = useState(false);

  const exportData = async () => {
    if (exporting) return;
    setExporting(true);
    try {
      await downloadMyData();
    } catch (e) {
      Alert.alert('Não foi possível baixar seus dados', errorMessage(e));
    } finally {
      setExporting(false);
    }
  };

  const confirmSignOut = () =>
    Alert.alert('Sair da conta?', undefined, [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Sair', style: 'destructive', onPress: () => void signOutAndUnregister() },
    ]);

  return (
    <SafeAreaView edges={['bottom']} style={styles.safe}>
      <ScrollView contentContainerStyle={styles.container}>
        <Group title={isGym ? 'Academia' : 'Perfil'} icon={isGym ? 'gym' : 'person'}>
          <View style={styles.account} accessibilityLabel={`Conta: ${user?.full_name ?? ''} ${user?.email ?? ''}`}>
            <View style={styles.avatar}>
              <Text style={styles.avatarText}>{initial}</Text>
            </View>
            <View style={styles.accountText}>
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
          <Button
            title={isGym ? 'Editar academia' : 'Editar perfil'}
            variant="secondary"
            onPress={() => router.push(isGym ? '/settings/gym' : '/settings/profile')}
          />
          {isGym ? null : (
            <Rows>
              <Item
                icon="gym"
                label="Academia que frequenta"
                detail={user?.home_gym_name ?? 'Aparece ao seu lado no ranking'}
                href="/settings/home-gym"
              />
            </Rows>
          )}
        </Group>

        <Group title="Localização e notificações" icon="pin">
          <Rows>
            {isGym ? null : (
              <Item icon="locate" label="Áreas de alerta" detail="Aviso de treino novo perto de você" href="/settings/areas" />
            )}
            <Item icon="bell" label="Caixa de avisos" detail="Presenças, cancelamentos e lembretes" href="/notifications" />
          </Rows>
        </Group>

        <Group title="Segurança e conta" icon="lock">
          <Rows>
            <Item icon="block" label="Bloqueados" detail="Quem não vê você nem suas fotos" href="/settings/blocked" />
            <Item
              icon="download"
              label={exporting ? 'Preparando seus dados…' : 'Baixar meus dados'}
              detail="Cópia de tudo o que guardamos sobre você"
              onPress={exportData}
            />
            <Item icon="trash" label="Excluir conta" detail="Apaga seus dados de vez" danger href="/settings/delete-account" />
            <Item icon="shield" label="Política de Privacidade" detail="Como usamos seus dados (LGPD)" onPress={() => openLegal(PRIVACY_URL)} />
            <Item icon="copy" label="Termos de Uso" detail="Regras do app e dos treinos" onPress={() => openLegal(TERMS_URL)} />
          </Rows>
          <Button title="Sair da conta" variant="secondary" onPress={confirmSignOut} />
          <Text style={styles.versionText}>
            {APP_NAME} {Constants.expoConfig?.version ?? ''}
            {__DEV__ ? ` · API: ${API_URL}` : ''}
          </Text>
        </Group>
      </ScrollView>
    </SafeAreaView>
  );
}

/** Cartão de seção: padding 16 em volta e 16 entre blocos (título, ação, linhas). */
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

/** Lista de linhas com divisória entre elas (não nas pontas). */
function Rows({ children }: { children: ReactNode }) {
  const items = (Array.isArray(children) ? children : [children]).filter(Boolean);
  return (
    <View>
      {items.map((child, i) => (
        <View key={i} style={i > 0 ? styles.divider : undefined}>
          {child}
        </View>
      ))}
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
  const rowProps = {
    accessibilityRole: 'button' as const,
    accessibilityLabel: label,
    style: ({ pressed }: { pressed: boolean }) => [styles.item, pressed && { backgroundColor: states.surfacePressed }],
  };
  const body = (
    <>
      <View style={[styles.itemIcon, danger && { backgroundColor: tints.accent }]}>
        <Icon name={icon} size={18} color={danger ? colors.accent : colors.textSecondary} />
      </View>
      <View style={styles.itemText} testID="settings-row-text">
        <Text style={[styles.label, { color }]} numberOfLines={1}>
          {label}
        </Text>
        {detail ? (
          <Text style={styles.detail} numberOfLines={1}>
            {detail}
          </Text>
        ) : null}
      </View>
      {href ? (
        <View style={styles.itemTrail} testID="settings-chevron">
          <Icon name="chevron" size={16} color={colors.borderStrong} />
        </View>
      ) : null}
    </>
  );
  return href ? (
    <PressableLink href={href} {...rowProps}>
      {body}
    </PressableLink>
  ) : (
    <Pressable onPress={onPress} {...rowProps}>
      {body}
    </Pressable>
  );
}

const ICON_BOX = 32; // 4 × 8
const PAD = spacing.lg; // 16: respiro interno de todos os cartões

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  container: { padding: PAD, gap: spacing.xl, paddingBottom: spacing.xxl * 2 },
  group: {
    padding: PAD,
    gap: PAD,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  groupHeader: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 24 },
  groupTitle: {
    fontFamily: fonts.bodySemi,
    fontSize: 12,
    letterSpacing: 0.6,
    textTransform: 'uppercase',
    color: colors.textSecondary,
  },
  account: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 48 },
  accountText: { flex: 1, gap: 2 },
  avatar: {
    width: 48,
    height: 48,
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
    paddingVertical: spacing.xs,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.borderStrong,
  },
  roleText: { fontFamily: fonts.bodySemi, fontSize: 11, letterSpacing: 0.4, color: colors.textSecondary },
  divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  // A linha fica no mesmo eixo do resto do cartão (16 da borda); o destaque ao
  // tocar avança 8 para dentro do respiro, sem encostar na borda.
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
    minHeight: 56,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.sm,
    marginHorizontal: -spacing.sm,
    borderRadius: radius.sm,
  },
  itemIcon: {
    width: ICON_BOX,
    height: ICON_BOX,
    borderRadius: radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceElevated,
  },
  // O texto ocupa o espaço que sobra e deixa 12 de folga antes da seta
  itemText: { flex: 1, minWidth: 0, gap: 2, paddingRight: 12 },
  // A seta nunca encolhe nem desce de linha
  itemTrail: { flexShrink: 0, alignItems: 'center', justifyContent: 'center' },
  label: { fontFamily: fonts.bodySemi, fontSize: 15, color: colors.textPrimary },
  detail: { fontFamily: fonts.body, fontSize: 13, color: colors.textSecondary },
  versionText: { fontFamily: fonts.body, fontSize: 12, color: colors.textSecondary, textAlign: 'center' },
});
