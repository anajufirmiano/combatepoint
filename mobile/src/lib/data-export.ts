import * as FileSystem from 'expo-file-system/legacy';
import { Platform, Share } from 'react-native';

import { api, unwrap } from '@/api/client';

/** Nome do arquivo com a data do dia, ex.: combatepoint-meus-dados-2026-12-05.json */
export function exportFileName(now = new Date()): string {
  return `combatepoint-meus-dados-${now.toISOString().slice(0, 10)}.json`;
}

/**
 * Baixa a cópia dos dados da conta (LGPD art. 18) e abre o menu de
 * compartilhar do celular para a pessoa salvar ou enviar o arquivo.
 * No iOS vai o arquivo .json; no Android, o texto do JSON (o menu do
 * Android não recebe arquivo pelo Share do React Native).
 */
export async function downloadMyData(): Promise<void> {
  const data = await unwrap(api.GET('/api/v1/me/export'));
  const json = JSON.stringify(data, null, 2);
  const title = 'Meus dados no CombatePoint';
  if (Platform.OS === 'ios' && FileSystem.cacheDirectory) {
    const uri = `${FileSystem.cacheDirectory}${exportFileName()}`;
    await FileSystem.writeAsStringAsync(uri, json);
    await Share.share({ url: uri, title });
    return;
  }
  await Share.share({ message: json, title });
}
