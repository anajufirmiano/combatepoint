import * as FileSystem from 'expo-file-system/legacy';
import { SaveFormat, manipulateAsync } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { Alert } from 'react-native';

import { api, unwrap } from '@/api/client';

export type MediaPurpose = 'avatar' | 'gym_logo' | 'gym_cover' | 'gallery';
export type PickedImage = { uri: string; width: number; height: number };

const MAX_SIDE: Record<MediaPurpose, number> = { avatar: 800, gym_logo: 800, gym_cover: 1600, gallery: 1920 };

/** Recorte fixo no editor: quadrado para foto/logo, 16:9 para a capa. */
const ASPECT: Partial<Record<MediaPurpose, [number, number]>> = { avatar: [1, 1], gym_logo: [1, 1], gym_cover: [16, 9] };

/** Maior lado limitado mantendo a proporção. */
export function fitWithin(width: number, height: number, max: number): { width: number; height: number } {
  if (width <= max && height <= max) return { width, height };
  const scale = max / Math.max(width, height);
  return { width: Math.round(width * scale), height: Math.round(height * scale) };
}

/** Pergunta câmera ou galeria. Devolve null se a pessoa desistir. */
export function chooseSource(): Promise<'camera' | 'library' | null> {
  return new Promise((resolve) =>
    Alert.alert('Adicionar foto', undefined, [
      { text: 'Câmera', onPress: () => resolve('camera') },
      { text: 'Galeria', onPress: () => resolve('library') },
      { text: 'Cancelar', style: 'cancel', onPress: () => resolve(null) },
    ]),
  );
}

/**
 * Abre câmera ou galeria e já reduz/comprime a imagem em JPEG, para o
 * envio ficar leve no 4G e abaixo do limite de 10 MB do servidor.
 */
export async function pickImages(
  purpose: MediaPurpose,
  source: 'camera' | 'library',
  /** true = até 10 fotos; um número = até essa quantidade (ex.: o que resta da cota do mural) */
  multiple: boolean | number = false,
): Promise<PickedImage[]> {
  const aspect = ASPECT[purpose];
  const max = typeof multiple === 'number' ? Math.max(1, multiple) : multiple ? 10 : 1;
  const perm =
    source === 'camera'
      ? await ImagePicker.requestCameraPermissionsAsync()
      : await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!perm.granted) {
    Alert.alert(source === 'camera' ? 'Sem acesso à câmera' : 'Sem acesso às fotos', 'Libere nas configurações do aparelho.');
    return [];
  }
  const options: ImagePicker.ImagePickerOptions = {
    mediaTypes: ['images'],
    quality: 1,
    allowsEditing: !!aspect,
    aspect,
    allowsMultipleSelection: max > 1 && !aspect,
    selectionLimit: max,
  };
  const result =
    source === 'camera' ? await ImagePicker.launchCameraAsync(options) : await ImagePicker.launchImageLibraryAsync(options);
  if (result.canceled) return [];

  return Promise.all(
    result.assets.slice(0, max).map(async (a) => {
      const size = fitWithin(a.width, a.height, MAX_SIDE[purpose]);
      const out = await manipulateAsync(a.uri, size.width !== a.width ? [{ resize: size }] : [], {
        compress: 0.8,
        format: SaveFormat.JPEG,
      });
      return { uri: out.uri, width: out.width, height: out.height };
    }),
  );
}

/** Pede a URL de envio, manda o arquivo e confirma. Devolve o id da mídia. */
export async function uploadImage(purpose: MediaPurpose, image: PickedImage): Promise<string> {
  const info = await FileSystem.getInfoAsync(image.uri);
  const size = info.exists && 'size' in info ? info.size : 0;
  const ticket = await unwrap(
    api.POST('/api/v1/uploads', { body: { purpose, content_type: 'image/jpeg', size_bytes: size } }),
  );
  const res = await FileSystem.uploadAsync(ticket.upload_url, image.uri, {
    httpMethod: ticket.method === 'POST' ? 'POST' : 'PUT',
    headers: ticket.headers as Record<string, string>,
    uploadType: FileSystem.FileSystemUploadType.BINARY_CONTENT,
  });
  if (res.status < 200 || res.status >= 300) throw new Error('Não foi possível enviar a foto. Tente de novo.');
  await unwrap(
    api.POST('/api/v1/uploads/{media_id}/complete', {
      params: { path: { media_id: ticket.media_id } },
      body: { width: image.width, height: image.height },
    }),
  );
  return ticket.media_id;
}
