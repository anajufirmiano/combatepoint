"""E-mail do código: identidade visual, código em destaque e nada de imagem externa."""

from app.services.auth import _code_email


def test_code_email_html_tem_marca_codigo_e_escapa_nome():
    text, html_body = _code_email(
        "<b>Ana</b> Júlia",
        "Seu código de confirmação do CombatePoint é",
        "042917",
        15,
        "Se você não criou uma conta no CombatePoint, ignore este e-mail.",
    )
    assert "042917" in text and "042917" in html_body
    assert "CombatePoint" in html_body and "#F0B34A" in html_body and "#071113" in html_body
    assert "<b>Ana</b>" not in html_body and "&lt;b&gt;Ana&lt;/b&gt;" in html_body
    assert "<img" not in html_body and "http" not in html_body.replace("https", "")
    assert "15 minutos" in html_body
