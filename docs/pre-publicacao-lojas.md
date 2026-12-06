# Checklist pré-publicação — CombatePoint (Google Play e App Store)

Cópia do checklist do Notion (Pré-Deploy & Qualidade › Checklists de Lançamento).
Cada item diz quem faz: **Claude** (código, arquivos e textos no repositório) ou **Ana** (contas, pagamentos, painéis das lojas, DNS e revisão jurídica).

Atualizado em 06/12/2026.

## Já resolvido no código (PR desta lista)

- [x] `mobile/eas.json` criado com os perfis `preview` (gera `.apk` para teste) e `production` (gera `.aab` / `.ipa`), os dois apontando para `https://combatepoint.autonflow.com.br`. Versão controlada pelo EAS (`appVersionSource: remote` + `autoIncrement`).
- [x] Identificador do app trocado de `app.combatspot` (nome antigo) para `br.com.autonflow.combatepoint` no Android (`package`) e no iOS (`bundleIdentifier`). Depois do primeiro envio às lojas ele não muda mais.
- [x] `slug` do Expo trocado de `combatspot` para `combatepoint` (nome do projeto no EAS).
- [x] iOS: `usesNonExemptEncryption: false` (o app só usa HTTPS), para o App Store Connect não travar cada build pedindo a declaração de exportação.
- [x] Ícones das lojas gerados a partir do `icon.png` oficial: `mobile/store-assets/icone-google-play-512.png` (512 × 512, sem transparência) e `mobile/store-assets/icone-app-store-1024.png` (1024 × 1024, sem transparência e sem cantos arredondados).

## Auditoria de `app.json` e `eas.json`

| Item | Situação |
| --- | --- |
| Nome exibido | ok: `CombatePoint` |
| Pacote Android / Bundle iOS | corrigido: `br.com.autonflow.combatepoint` |
| URL de produção | corrigido: `EXPO_PUBLIC_API_URL` nos perfis do `eas.json` (antes o build caía em `localhost`) |
| Permissão de localização (iOS e Android) | ok, em português: "Usamos sua localização para mostrar treinos livres perto de você." |
| Permissão de câmera | ok, em português (QR de check-in e fotos dos treinos) |
| Permissão de galeria | ok, em português (fotos dos treinos e do perfil) |
| Notificações | o iOS não aceita texto próprio no pedido de notificação; o pedido já acontece em contexto no app |
| Ícone 1024 sem transparência | ok (`assets/images/icon.png`, RGB) |
| Ícone adaptativo Android | ok (foreground, background e monochrome 1024) |
| Splash | ok (`#071113`, símbolo Tatame) |
| `projectId` do EAS | **falta**: sem ele o push não gera token no build. Sai do `eas init` (ação da Ana, abaixo) |
| Esquema de link `combatspot://` | mantido de propósito: é o conteúdo do QR de check-in lido pelo próprio app; trocar quebraria QR já impresso. Não aparece para o usuário |

## 1. Infraestrutura, e-mail e conteúdo inicial

- [ ] **Claude:** trocar o envio de e-mail do Google Apps Script por Resend (3.000/mês grátis) ou Brevo (300/dia grátis) via API HTTPS (a VPS bloqueia SMTP 587). Configuração por `.env.prod`.
- [ ] **Ana:** criar a conta no Resend ou Brevo e gerar a chave de API.
- [ ] **Ana:** no Registro.br (`autonflow.com.br`), cadastrar os registros `SPF`, `DKIM` e `DMARC` que o provedor mostrar, para enviar por `codigo@combatepoint.autonflow.com.br`.
- [ ] **Ana:** cadastrar a primeira academia e os primeiros horários reais de open mat / sparring em produção, para o mapa não abrir vazio.
- [ ] **Ana:** rodar `eas init` uma vez na pasta `mobile/` (logada na conta Expo) para criar o projeto e gravar o `projectId`. Depois, `eas build --platform android --profile preview` gera o `.apk`.
- [ ] **Ana:** testar o `.apk` fora do Expo Go: cadastro real, código de 6 dígitos chegando, upload de fotos, check-in por GPS, push, ícone e splash.
- [ ] **Claude:** conferir no manifesto do `.apk` se aparece `READ_MEDIA_IMAGES` / `READ_EXTERNAL_STORAGE`; se aparecer, bloquear no `app.json` (o Google Play restringe essas permissões quando o app só escolhe fotos pontualmente).

## 2. Jurídico e conformidade (LGPD)

- [ ] **Ana:** aceitar e baixar os PDFs dos DPAs da DigitalOcean, do provedor de e-mail e dos demais serviços (lista em `docs/lgpd/fornecedores-e-sdks.md`).
- [ ] **Ana:** levar os Termos de Uso (`https://combatepoint.autonflow.com.br/legal/termos`) e a Política de Privacidade (`https://combatepoint.autonflow.com.br/legal/privacidade`) para revisão de advogado.
- [ ] **Claude:** aplicar no código as mudanças de texto que o advogado pedir e subir `TERMS_VERSION` para forçar novo aceite.
- [ ] **Ana:** manter monitorado o canal de titulares (e-mail pessoal da Ana ou `privacidade@combatepoint.autonflow.com.br`) e preencher `LEGAL_CONTROLLER` / `PRIVACY_CONTACT_EMAIL` no `.env.prod`.

## 3. Materiais visuais e ficha das lojas

- [x] **Claude:** ícone 512 × 512 (Google Play) e 1024 × 1024 (App Store), sem transparência.
- [ ] **Claude:** banner de destaque do Google Play (1024 × 500) com a identidade Petróleo & Âmbar.
- [ ] **Claude:** redigir título (CombatePoint), descrição curta (até 80 caracteres), descrição completa em português, categoria Esportes e link da Política de Privacidade.
- [ ] **Ana:** tirar de 4 a 8 capturas reais do app (Mapa escuro, Agenda "Hoje", Detalhes do treino, Check-in / Galeria), no celular Android e num iPhone 6.7" / 6.5" (ou simulador da Expo). Claude pode montar as molduras depois.

## 4. Google Play Store (Android)

- [ ] **Ana:** criar a conta no Google Play Console e concluir a verificação de identidade (US$ 25, taxa única).
- [ ] **Ana:** teste fechado com pelo menos 12 testadores inscritos por 14 dias seguidos (regra para conta pessoal nova) antes da produção.
- [ ] **Ana:** preencher Segurança dos Dados: e-mail, nome, data de nascimento, fotos, localização aproximada e exata (mapa e check-in); sem venda de dados; exclusão de conta no app. **Claude** entrega o rascunho das respostas a partir do código.
- [ ] **Ana:** link web para pedir exclusão de conta sem instalar o app (exigência do Google). **Claude** pode criar a página `/legal/excluir-conta` na API.
- [ ] **Ana:** questionário IARC e público-alvo, declarando o cadastro de menores com consentimento do responsável.
- [ ] **Claude:** criar no seed de produção (ou documentar) uma conta demo de atleta e uma de academia, já com e-mail confirmado. **Ana** cola usuário e senha no Play Console.
- [ ] **Ana:** `eas build --platform android --profile production` (gera o `.aab`) e enviar (`eas submit --platform android` ou upload manual).

## 5. Apple App Store (iOS)

- [ ] **Ana:** inscrever-se no Apple Developer Program e concluir a validação (US$ 99/ano).
- [ ] **Ana:** `eas build --platform ios --profile production` e `eas submit --platform ios` (roda na nuvem da Expo, sem Mac).
- [ ] **Ana:** questionário App Privacy conforme a Política de Privacidade; confirmar a exclusão de conta dentro do app (já existe em Configurações › Excluir conta). **Claude** entrega o rascunho das respostas.
- [x] **Claude:** textos de permissão em português (localização, câmera, galeria) conferidos no `app.json`.
- [ ] **Ana:** cadastrar as credenciais demo (atleta e academia) no App Store Connect.
