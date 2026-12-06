# Fornecedores e SDKs que tocam dados pessoais — CombatePoint

Levantado no código em 05/12/2026. A Política de Privacidade (`/legal/privacidade`) monta a
tabela de fornecedores a partir da configuração real da API (`backend/app/api/legal.py`,
função `processors`): se o `.env.prod` não usa um fornecedor, ele não aparece.

## 1. Fornecedores (operadores) — para fechar contrato de tratamento de dados (DPA)

A ANPD recomenda formalizar com cada operador o que ele pode fazer com os dados. A maioria
dos fornecedores grandes publica um DPA padrão que vale ao aceitar os termos; confira no site
de cada um e guarde uma cópia (PDF) com a data.

| Fornecedor | Para quê | Dados | Fora do Brasil? | Situação |
|---|---|---|---|---|
| DigitalOcean, LLC (VPS) | API, banco, fotos locais, logs | Todos | Sim (a DigitalOcean não tem data center no Brasil) | **Depende de você:** aceitar e guardar o DPA da DigitalOcean (digitalocean.com/legal/data-processing-agreement) |
| Google (Apps Script + Gmail) | E-mails de código | E-mail, nome, código | Sim (EUA) | **Atenção:** conta Gmail pessoal não tem DPA. Para ter, use Google Workspace (com o adendo de tratamento de dados) ou um serviço de e-mail transacional com DPA |
| Expo (650 Industries) + Google FCM + Apple APNs | Notificações push | Token do aparelho, texto do aviso | Sim (EUA) | Confira o DPA da Expo |
| Google Maps (Android) / Apple Maps (iOS) | Mapa dentro do app | Região vista no mapa, dados técnicos | Sim | Termos do Google Maps Platform / Apple Developer; a chave do Google Maps para o build Android ainda vai ser criada |
| Cloudflare R2 ou AWS S3 | Fotos (só se `STORAGE_BACKEND=s3`) | Fotos | Sim | Confira se é usado |
| Databricks | Estatísticas (só se `DATABRICKS_HOST` definido) | Uso pseudonimizado: sem nome, e-mail, bio nem localização pessoal | Sim | Confira se é usado; DPA nos termos da Databricks |
| Sentry | Erros da API (só se `SENTRY_DSN` definido) | Dados técnicos, sem PII | Sim (EUA) | Confira se é usado |

O app **não** usa: analytics de terceiros, publicidade, pixels, cookies, crash reporting no
celular, login social, gateway de pagamento ou IA.

## 2. SDKs do app (mobile/package.json) — o que cada um coleta

| SDK | O que faz com dados | Sai do aparelho? |
|---|---|---|
| expo-location | Lê o GPS quando a pessoa libera | Vai para a API só na busca (não é guardado) e no check-in (só confere a distância) |
| expo-notifications, expo-device, expo-constants | Gera o token de push e o tipo do aparelho | Token vai para a API e para a Expo |
| react-native-maps | Desenha o mapa (Google Maps no Android, Apple Maps no iOS) | O SDK do mapa fala com o Google/Apple |
| expo-camera | Lê o QR do check-in e tira fotos | Só a foto que a pessoa posta |
| expo-image-picker, expo-image-manipulator | Escolhe e recomprime a foto (o EXIF com GPS sai na recompressão) | Só a foto recomprimida |
| expo-secure-store | Guarda a sessão no cofre do aparelho | Não |
| expo-file-system | Arquivo temporário de "Baixar meus dados" | Não |
| expo-web-browser | Abre Termos e Política | Abre a página da própria API |
| expo-clipboard, expo-image, expo-font, @expo-google-fonts/* (fontes embutidas) | Interface | Não |
| expo-router, react-native-screens, gesture-handler, reanimated, worklets, safe-area, svg, glass-effect, @expo/ui, expo-symbols, expo-system-ui, expo-linking, expo-status-bar, expo-splash-screen | Interface e navegação | Não |
| @tanstack/react-query, zustand, react-hook-form, zod, openapi-fetch | Estado e formulários | Não |

Resultado: **nenhum SDK de rastreamento para tirar.** Os pacotes que não aparecem importados no
código (`@expo/ui`, `expo-glass-effect`, `expo-linking`, `expo-system-ui`, reanimated,
gesture-handler, screens, worklets) são dependências do Expo Router e das abas nativas, não
coletam dados e foram mantidos para não quebrar o build.

## 3. Backend (backend/pyproject.toml)

| Pacote | Dados | Observação |
|---|---|---|
| sentry-sdk | Erros técnicos | Só com `SENTRY_DSN`; sem PII por padrão |
| httpx | Chama o webhook de e-mail e a Expo | — |
| databricks-sdk, pandas, pyarrow | Exportação | Só no `databricks-sync`, sob demanda |

## 4. Mudanças feitas nesta revisão

- Exportação para o Databricks deixou de mandar **nome e bio** de atletas, **nome** de contas
  e qualquer coordenada pessoal (pseudonimização pelo id).
- O app parou de pedir a **localização de casa** e a API parou de guardar o **ponto do
  check-in** (migração 0010 apaga as colunas).
- O script do Apps Script passou a **recusar** pedidos sem `SECRET` configurado (antes,
  sem o segredo, qualquer pessoa com a URL mandava e-mail pela sua conta).
