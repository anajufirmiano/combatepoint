# ruff: noqa: E501  (HTML de e-mail com estilos inline: linhas longas de propósito)
"""HTML dos e-mails transacionais com a identidade do CombatePoint (Brand Kit "Petróleo & Âmbar").

Regras para chegar bem na caixa de entrada:
- Layout em tabelas com estilos inline (Gmail, Outlook e Apple Mail).
- Nenhuma imagem externa nem fonte remota: o logo é o quadrado âmbar + nome em texto.
- Corpo claro (#FFFFFF) com cabeçalho Asfalto Petróleo, para o modo escuro dos
  clientes de e-mail não inverter o código de forma ilegível.
- Todo texto vindo do usuário passa por `html.escape`.
"""

import html

# Cores oficiais (mobile/src/lib/theme.ts)
BG = "#071113"  # Asfalto Petróleo
SURFACE = "#0D191C"
AMBER = "#F0B34A"  # Âmbar (CTA, centro do logo)
BONE = "#EDE6DE"  # Osso
MIST = "#9DAFB2"  # Névoa
PETROL = "#2C6B75"
PAGE = "#EEF1F1"  # fundo externo claro, neutro-petróleo
INK = "#071113"
MUTED = "#5F6F72"
SLOGAN = "Seu próximo treino está no mapa."

FONT_DISPLAY = "'Space Grotesk','Segoe UI',Roboto,Helvetica,Arial,sans-serif"
FONT_BODY = "Inter,'Segoe UI',Roboto,Helvetica,Arial,sans-serif"


def code_email_html(hello: str, intro: str, code: str, minutes: int, footer: str) -> str:
    """E-mail com o código de 6 dígitos em destaque. Todos os textos são escapados aqui."""
    hello_e = html.escape(hello)
    intro_e = html.escape(intro)
    footer_e = html.escape(footer)
    code_e = html.escape(code)
    preheader = html.escape(f"{intro} {code}. Vale por {minutes} minutos.")
    return f"""<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light only">
<meta name="supported-color-schemes" content="light">
<title>CombatePoint</title>
</head>
<body style="margin:0;padding:0;background:{PAGE};">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:{PAGE};font-size:1px;line-height:1px">{preheader}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:{PAGE};">
<tr><td align="center" style="padding:32px 16px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:520px;border-collapse:separate;">
  <tr><td style="background:{BG};border-radius:10px 10px 0 0;padding:22px 28px;border-bottom:3px solid {AMBER}">
    <table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
      <td valign="middle" style="width:16px;font-size:0;line-height:0"><div style="width:16px;height:16px;background:{AMBER};border-radius:3px;font-size:0;line-height:0">&nbsp;</div></td>
      <td style="padding-left:10px;font-family:{FONT_DISPLAY};font-size:20px;font-weight:700;letter-spacing:-0.4px;color:{BONE}">CombatePoint</td>
    </tr></table>
  </td></tr>
  <tr><td style="background:#FFFFFF;padding:32px 28px 8px;font-family:{FONT_BODY};color:{INK}">
    <p style="margin:0 0 12px;font-family:{FONT_DISPLAY};font-size:22px;font-weight:700;letter-spacing:-0.3px;color:{INK}">{hello_e}</p>
    <p style="margin:0 0 24px;font-size:15px;line-height:22px;color:#273638">{intro_e}:</p>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
      <tr><td align="center" style="background:#FDF4E4;border:1px solid {AMBER};border-radius:8px;padding:22px 12px">
        <div style="font-family:{FONT_BODY};font-size:12px;font-weight:600;letter-spacing:1px;text-transform:uppercase;color:{MUTED};margin-bottom:8px">Seu código</div>
        <div style="font-family:'Courier New',Consolas,monospace;font-size:36px;font-weight:700;letter-spacing:10px;color:{INK};padding-left:10px">{code_e}</div>
      </td></tr>
    </table>
    <p style="margin:20px 0 0;font-size:14px;line-height:21px;color:#273638">Ele vale por <strong>{minutes} minutos</strong>. Digite no app para continuar.</p>
  </td></tr>
  <tr><td style="background:#FFFFFF;padding:20px 28px 28px;border-radius:0 0 10px 10px;font-family:{FONT_BODY}">
    <div style="border-top:1px solid #E1E6E6;padding-top:16px;font-size:13px;line-height:19px;color:{MUTED}">{footer_e}<br>Nunca compartilhe este código com ninguém, nem com a equipe do CombatePoint.</div>
  </td></tr>
  <tr><td align="center" style="padding:18px 12px 0;font-family:{FONT_BODY};font-size:12px;line-height:18px;color:{MUTED}">
    <strong style="color:{PETROL}">CombatePoint</strong> · {html.escape(SLOGAN)}<br>
    E-mail automático, não precisa responder.
  </td></tr>
</table>
</td></tr>
</table>
</body>
</html>"""
