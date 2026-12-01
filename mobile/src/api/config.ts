/**
 * Endereço da API. No celular, "localhost" é o próprio aparelho: defina
 * EXPO_PUBLIC_API_URL com o IP da sua máquina na rede (ex.: http://192.168.0.10:8000)
 * ou, no emulador Android, http://10.0.2.2:8000.
 */
export const API_URL = (process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:8000').replace(
  /\/$/,
  '',
);
