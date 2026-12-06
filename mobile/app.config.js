/**
 * Completa o app.json com o que vem de variáveis de ambiente do build.
 *
 * GOOGLE_MAPS_ANDROID_API_KEY: chave do "Maps SDK for Android" (Google Cloud).
 * Sem ela o mapa aparece como "indisponível" no Android, mas o app não fecha.
 * Cadastre no EAS com:
 *   npx eas-cli env:create --environment preview --environment production \
 *     --name GOOGLE_MAPS_ANDROID_API_KEY --value <chave> --visibility sensitive
 */
module.exports = ({ config }) => {
  const mapsKey = process.env.GOOGLE_MAPS_ANDROID_API_KEY || '';
  return {
    ...config,
    android: {
      ...config.android,
      ...(mapsKey
        ? { config: { ...(config.android?.config ?? {}), googleMaps: { apiKey: mapsKey } } }
        : {}),
    },
    extra: { ...config.extra, googleMapsAndroid: !!mapsKey },
  };
};
