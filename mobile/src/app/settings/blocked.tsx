import { Alert, FlatList, StyleSheet, View } from 'react-native';

import { errorMessage } from '@/api/client';
import { useBlockUser, useBlocks } from '@/api/queries';
import { Text } from '@/components/text';
import { Button, EmptyState, ErrorState, Loading } from '@/components/ui';
import { colors, font, fonts, radius, spacing } from '@/lib/theme';

export default function Blocked() {
  const blocks = useBlocks();
  const unblock = useBlockUser();

  if (blocks.isPending) return <Loading />;
  if (blocks.isError) return <ErrorState message={errorMessage(blocks.error)} onRetry={() => blocks.refetch()} />;

  return (
    <FlatList
      data={blocks.data}
      keyExtractor={(b) => b.user_id}
      contentContainerStyle={styles.container}
      ListHeaderComponent={
        <Text style={font.caption}>
          Quem você bloqueou não vê suas fotos nem aparece nas suas listas, e vice-versa. Academias bloqueadas não recebem seus pedidos de presença.
        </Text>
      }
      ListEmptyComponent={<EmptyState title="Ninguém bloqueado" />}
      renderItem={({ item }) => (
        <View style={styles.row}>
          <Text style={styles.name}>{item.name ?? 'Conta removida'}</Text>
          <Button
            title="Desbloquear"
            variant="secondary"
            loading={unblock.isPending && unblock.variables?.userId === item.user_id}
            onPress={() =>
              unblock.mutate({ userId: item.user_id, block: false }, { onError: (e) => Alert.alert(errorMessage(e)) })
            }
          />
        </View>
      )}
    />
  );
}

const styles = StyleSheet.create({
  container: { padding: spacing.lg, gap: spacing.md, flexGrow: 1 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.md,
    paddingLeft: spacing.lg,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  name: { flex: 1, fontFamily: fonts.bodySemi, color: colors.textPrimary, fontSize: 15 },
});
