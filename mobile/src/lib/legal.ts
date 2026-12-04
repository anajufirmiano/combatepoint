import * as WebBrowser from 'expo-web-browser';
import { Alert } from 'react-native';

import { API_URL } from '@/api/config';

/** Termos de Uso e Política de Privacidade (servidos pela API, LGPD). */
export const TERMS_URL = `${API_URL}/legal/termos`;
export const PRIVACY_URL = `${API_URL}/legal/privacidade`;

export function openLegal(url: string) {
  WebBrowser.openBrowserAsync(url).catch(() => Alert.alert('Não foi possível abrir o documento.'));
}
