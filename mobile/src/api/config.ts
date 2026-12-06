/**
 * Endereço da API. No celular, "localhost" é o próprio aparelho: em
 * desenvolvimento defina EXPO_PUBLIC_API_URL com o IP da sua máquina na rede
 * (ex.: http://192.168.0.10:8000) ou, no emulador Android, http://10.0.2.2:8000.
 * Em builds de produção/preview, sem a variável, cai na API de produção.
 */
const PRODUCTION_API_URL = 'https://combatepoint.autonflow.com.br';

const fromEnv = process.env.EXPO_PUBLIC_API_URL?.trim();

export const API_URL = (fromEnv || (__DEV__ ? 'http://localhost:8000' : PRODUCTION_API_URL)).replace(
  /\/$/,
  '',
);
