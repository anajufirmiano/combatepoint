/**
 * Webhook de e-mail do CombatePoint (Google Apps Script).
 *
 * A API faz POST JSON { secret, to, subject, text, html } por HTTPS (porta 443),
 * útil quando a VPS bloqueia a porta SMTP.
 *
 * Como publicar:
 * 1. Logada na conta oficial do projeto (combatepoint.app@gmail.com), não no Gmail pessoal:
 *    script.google.com > Novo projeto > cole este arquivo. Os e-mails do app saem
 *    da conta que publica o script.
 * 2. Configurações do projeto > Propriedades do script > adicione SECRET com o mesmo
 *    valor de EMAIL_WEBHOOK_SECRET do backend/.env.prod.
 * 3. Implantar > Nova implantação > Tipo "App da Web" > Executar como: Eu >
 *    Quem pode acessar: Qualquer pessoa > Implantar e autorize o Gmail.
 * 4. Copie a URL que termina em /exec para EMAIL_WEBHOOK_URL.
 * Depois de editar o script, publique uma nova versão em "Gerenciar implantações".
 */
function doPost(e) {
  var data;
  try {
    data = JSON.parse(e.postData.contents);
  } catch (err) {
    return reply({ ok: false, error: 'json inválido' });
  }
  // Sem SECRET configurado o script recusa tudo: senão qualquer pessoa com a URL
  // mandaria e-mail pela sua conta Google (LGPD art. 46: segurança).
  var secret = PropertiesService.getScriptProperties().getProperty('SECRET');
  if (!secret || data.secret !== secret) {
    return reply({ ok: false, error: 'segredo inválido ou não configurado' });
  }
  if (!data.to || !data.subject || !data.text) {
    return reply({ ok: false, error: 'faltam to, subject ou text' });
  }
  try {
    MailApp.sendEmail({
      to: data.to,
      subject: data.subject,
      body: data.text,
      htmlBody: data.html || undefined,
      name: 'CombatePoint',
    });
    return reply({ ok: true });
  } catch (err) {
    return reply({ ok: false, error: String(err) });
  }
}

function reply(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(
    ContentService.MimeType.JSON,
  );
}
