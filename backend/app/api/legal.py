"""Termos de Uso e Política de Privacidade (LGPD), servidos pela própria API.

O app abre estas páginas no navegador do celular a partir do cadastro e das
Configurações; as lojas (Google Play / App Store) também pedem a URL da política.
Ao mudar o texto de forma relevante, suba TERMS_VERSION: todo mundo aceita de novo.

A lista de empresas que tratam dados sai da configuração real da API (e-mail,
fotos, Databricks, Sentry), para a política nunca citar um fornecedor que não é
usado nem esquecer um que é. Estas páginas não gravam cookies nem carregam nada
de terceiros.
"""

import os
from html import escape
from urllib.parse import urlparse

from fastapi import APIRouter
from fastapi.responses import HTMLResponse

from app.core.config import settings
from app.services import retention

router = APIRouter(prefix="/legal", tags=["legal"])

_STYLE = """
body{font-family:-apple-system,Segoe UI,Roboto,sans-serif;max-width:760px;margin:0 auto;
padding:24px 16px 64px;line-height:1.6;color:#E8F0F0;background:#071113}
h1{font-size:1.6rem}h2{font-size:1.15rem;margin-top:2rem;color:#F0B34A}
a{color:#7AB4FF}small{color:#9FB3B5}li{margin:.3rem 0}
table{border-collapse:collapse;width:100%}td,th{border:1px solid #2A3A3D;padding:6px 8px;
text-align:left;vertical-align:top}th{color:#F0B34A}
footer{margin-top:3rem;padding-top:1rem;border-top:1px solid #2A3A3D;color:#9FB3B5}
"""


def _contact() -> str:
    return escape(settings.privacy_contact_email)


def _officer() -> str:
    name = settings.privacy_officer_name
    return f"{escape(name)}, " if name else ""


def _page(title: str, body: str) -> HTMLResponse:
    contact = _contact()
    html = (
        f'<!doctype html><html lang="pt-BR"><head><meta charset="utf-8">'
        f'<meta name="viewport" content="width=device-width,initial-scale=1">'
        f"<title>{escape(title)} · CombatePoint</title><style>{_STYLE}</style></head>"
        f"<body><main><h1>{escape(title)}</h1>"
        f"<small>Versão {escape(settings.terms_version)} · "
        f"Controlador: {escape(settings.legal_controller)}</small>{body}</main>"
        f'<footer><nav aria-label="Documentos legais"><a href="termos">Termos de Uso</a> · '
        f'<a href="privacidade">Política de Privacidade</a> · '
        f'Privacidade: {_officer()}<a href="mailto:{contact}">{contact}</a></nav></footer>'
        f"</body></html>"
    )
    return HTMLResponse(html, headers={"Cache-Control": "public, max-age=3600"})


def _host(url: str | None) -> str:
    return (urlparse(url or "").hostname or "").lower()


def processors() -> list[tuple[str, str, str]]:
    """(empresa, para quê, quais dados) de cada fornecedor que a configuração usa."""
    items: list[tuple[str, str, str]] = []
    hosting = settings.hosting_provider or "Provedor do servidor (VPS)"
    stored = "todos os dados do app (banco de dados)"
    if settings.storage_backend == "local":
        stored += " e as fotos"
    items.append(
        (hosting, "hospedagem da API, do banco de dados e dos registros de acesso", stored)
    )

    if settings.storage_backend == "s3":
        host = _host(settings.s3_endpoint_url)
        if "r2.cloudflarestorage" in host:
            name = "Cloudflare (R2)"
        elif not host or "amazonaws" in host:
            name = "Amazon Web Services (S3)"
        else:
            name = f"Armazenamento de arquivos ({escape(host)})"
        items.append(
            (name, "guarda e entrega das fotos", "fotos de perfil, de academias e treinos")
        )

    if settings.email_webhook_url:
        host = _host(settings.email_webhook_url)
        name = "Google (Apps Script e Gmail)" if "google" in host else escape(host)
        items.append((name, "envio dos e-mails do app", "e-mail, nome e códigos de confirmação"))
    elif settings.smtp_host:
        items.append(
            (
                f"Servidor de e-mail ({escape(settings.smtp_host)})",
                "envio dos e-mails do app",
                "e-mail, nome e códigos de confirmação",
            )
        )

    items.append(
        (
            "Expo (650 Industries, EUA), com Google Firebase e Apple Push",
            "entrega das notificações no celular",
            "identificador do aparelho e o texto do aviso",
        )
    )
    items.append(
        (
            "Google Maps (Android) e Apple Maps (iOS)",
            "exibição do mapa dentro do app",
            "a região do mapa que você está vendo e dados técnicos do aparelho, "
            "conforme a política de cada empresa",
        )
    )
    if os.environ.get("DATABRICKS_HOST"):
        items.append(
            (
                "Databricks",
                "estatísticas internas de uso",
                "dados de uso pseudonimizados: sem nome, e-mail, senha, bio nem localização "
                "pessoal",
            )
        )
    if settings.sentry_dsn:
        items.append(
            (
                "Sentry (Functional Software, EUA)",
                "alerta de erros técnicos da API",
                "dados técnicos do erro, sem dados pessoais de propósito",
            )
        )
    return items


def _processors_table() -> str:
    rows = "".join(
        f"<tr><td>{name}</td><td>{why}</td><td>{what}</td></tr>" for name, why, what in processors()
    )
    return (
        "<table><thead><tr><th>Empresa</th><th>Para quê</th><th>Quais dados</th></tr></thead>"
        f"<tbody>{rows}</tbody></table>"
    )


def _retention_table() -> str:
    r = retention
    rows = [
        (
            "Conta, perfil, academias, treinos, presenças, fotos e favoritos",
            "Enquanto a conta existir; apagados na hora em que você exclui a conta",
        ),
        (
            "Histórico de aceites (Termos, autorização do responsável)",
            "Enquanto a conta existir, como prova do aceite",
        ),
        ("Cadastro que nunca confirmou o e-mail", f"{r.UNVERIFIED_ACCOUNT_DAYS} dias"),
        (
            "Códigos de confirmação e de troca de senha",
            "15 a 30 minutos de validade; apagados 1 dia depois de vencer",
        ),
        ("Sessões (login)", "30 dias; apagadas 1 dia depois de vencer"),
        ("Avisos da caixa de entrada", f"{r.NOTIFICATION_DAYS} dias"),
        ("Aparelho para notificações", f"{r.IDLE_PUSH_DEVICE_DAYS} dias sem abrir o app"),
        ("Denúncias", f"{r.REPORT_DAYS} dias"),
        (
            "Registros de acesso (IP, data e hora)",
            "6 meses, por obrigação legal (Marco Civil da Internet, art. 15)",
        ),
        ("Cópias de segurança", "Sobrescritas no ciclo normal de backup"),
    ]
    body = "".join(f"<tr><td>{a}</td><td>{b}</td></tr>" for a, b in rows)
    head = "<thead><tr><th>Dado</th><th>Por quanto tempo</th></tr></thead>"
    return f"<table>{head}<tbody>{body}</tbody></table>"


@router.get("/privacidade", response_class=HTMLResponse, summary="Política de Privacidade")
async def privacy() -> HTMLResponse:
    contact = _contact()
    return _page(
        "Política de Privacidade",
        f"""
<p>Esta política explica quais dados pessoais o CombatePoint trata, por quê, com quem
compartilha, por quanto tempo guarda e como você exerce seus direitos, conforme a Lei Geral
de Proteção de Dados (Lei 13.709/2018 — LGPD).</p>

<h2>1. Quem responde pelos seus dados</h2>
<p>Controlador: {escape(settings.legal_controller)}. Contato de privacidade (encarregado):
{_officer()}<a href="mailto:{contact}">{contact}</a>.</p>

<h2>2. Dados que tratamos</h2>
<ul>
<li><b>Conta:</b> e-mail, senha (guardada só como hash irreversível), perfil (atleta ou
academia) e o histórico dos seus aceites destes documentos (versão, data, hora e o IP de
onde o aceite foi feito).</li>
<li><b>Perfil do atleta:</b> nome, data de nascimento, sexo, modalidades e graduações,
academia que frequenta e, se você quiser informar, foto, cidade/bairro, peso aproximado e
bio.</li>
<li><b>Academia/organizador:</b> nome, endereço e ponto no mapa, contatos, regras e fotos.</li>
<li><b>Localização:</b> a posição do celular é usada na hora para mostrar treinos perto de
você e para conferir o check-in por GPS (até {settings.checkin_radius_m} m da academia).
<b>Não guardamos a sua posição</b>: fica registrado só que o check-in foi feito e quando.
As áreas de aviso que você cria (centro e raio) ficam guardadas para mandar os avisos.</li>
<li><b>Uso do app:</b> presenças, check-ins, favoritos, fotos postadas, denúncias, bloqueios
e o identificador do aparelho para notificações.</li>
</ul>

<h2>3. Para que usamos e base legal</h2>
<ul>
<li>Criar e manter sua conta, mostrar treinos, confirmar presença e check-in, ranking e
notificações: <b>execução do contrato</b> (art. 7º, V).</li>
<li>Segurança da comunidade (denúncias, bloqueios, prevenção de fraude e abuso) e
estatísticas internas com dados pseudonimizados: <b>legítimo interesse</b> (art. 7º, IX).</li>
<li>Peso e idade aparecem só para você e para a academia em cujo treino você pediu vaga
(triagem de sparring), com base no seu <b>consentimento</b> ao informá-los.</li>
<li>Guarda de registros de acesso por 6 meses: <b>obrigação legal</b> (Marco Civil da
Internet, art. 15).</li>
</ul>

<h2>4. Crianças e adolescentes</h2>
<p>Quem tem de 12 a 17 anos só se cadastra com a autorização do responsável legal. Para
crianças (menos de 12 anos), o cadastro é feito pelo pai, mãe ou responsável legal, que se
identifica pelo nome e dá o consentimento específico e em destaque exigido pelo art. 14,
§ 1º. Guardamos o registro dessa autorização. Dados de menores são tratados no seu melhor
interesse: idade e peso não ficam públicos. Contas de academia são só para maiores de 18
anos. Se você é responsável e quer revogar a autorização, escreva para
<a href="mailto:{contact}">{contact}</a> ou exclua a conta pelo app.</p>

<h2>5. Com quem compartilhamos</h2>
<p>Não vendemos dados e não usamos publicidade. As empresas abaixo tratam dados em nosso
nome, só para a finalidade indicada. Algumas ficam fora do Brasil; nesses casos a
transferência segue o art. 33 da LGPD.</p>
{_processors_table()}
<p>O CombatePoint não intermedeia pagamentos: taxas de visitante são combinadas direto com a
academia.</p>

<h2>6. Inteligência artificial</h2>
<p>Não usamos seus dados para treinar modelos de inteligência artificial nem para tomar
decisões automatizadas sobre você, e o app não mostra conteúdo gerado por IA. Se isso mudar,
avisaremos antes, com clareza, e você poderá recusar.</p>

<h2>7. Cookies, rastreadores e comunicações</h2>
<p>O app não usa cookies, ferramentas de analytics de terceiros nem rastreadores de
publicidade, e estas páginas não gravam cookies. Mandamos só e-mails de serviço (códigos
de confirmação e de senha) e as notificações que você ativa. Não mandamos marketing; se um
dia mandarmos, vamos pedir um aceite separado, desmarcado por padrão, com link de
descadastro em todo e-mail.</p>

<h2>8. O que outras pessoas veem</h2>
<p>Outros usuários veem seu nome, foto, sexo, modalidade/graduação, cidade/bairro, bio e as
fotos que você posta. Quem você bloqueia deixa de ver seu perfil e suas fotos, e vice-versa.</p>

<h2>9. Por quanto tempo guardamos</h2>
{_retention_table()}

<h2>10. Seus direitos (art. 18)</h2>
<p>Você pode confirmar o tratamento, acessar, corrigir, pedir portabilidade, anonimização ou
eliminação, saber com quem compartilhamos e revogar o consentimento, sem custo. Pelo próprio
app: <b>Configurações → Baixar meus dados</b> (cópia completa em JSON), editar o perfil e
<b>Configurações → Excluir conta</b> (apaga tudo, menos os registros de acesso que a lei
obriga a guardar). Para o resto, escreva para <a href="mailto:{contact}">{contact}</a>;
respondemos em até 15 dias. Você também pode reclamar à ANPD (gov.br/anpd).</p>

<h2>11. Segurança e incidentes</h2>
<p>Conexão sempre criptografada (HTTPS), senhas com hash Argon2, sessões que expiram e
limite de tentativas de login. Se houver um incidente que possa causar risco ou dano
relevante, avisaremos a ANPD e as pessoas afetadas em até 3 dias úteis (art. 48 e
Resolução CD/ANPD 15/2024).</p>

<h2>12. Mudanças nesta política</h2>
<p>Se esta política mudar de forma relevante, o app pede um novo aceite antes de continuar.</p>
""",
    )


@router.get("/termos", response_class=HTMLResponse, summary="Termos de Uso")
async def terms() -> HTMLResponse:
    contact = _contact()
    moderation = escape(settings.moderation_email or settings.privacy_contact_email)
    return _page(
        "Termos de Uso",
        f"""
<p>Ao criar uma conta você concorda com estes Termos e com a
<a href="privacidade">Política de Privacidade</a>.</p>

<h2>1. O que é o CombatePoint</h2>
<p>Um app gratuito para encontrar e divulgar treinos livres de artes marciais (open mats,
sparrings). O CombatePoint apenas conecta atletas e academias: <b>não organiza, não
supervisiona e não cobra pelos treinos</b>, e não intermedeia pagamentos. Se um dia houver
algo pago no app, preço total, renovação e cancelamento serão informados antes da
contratação.</p>

<h2>2. Riscos da prática esportiva</h2>
<p>Esportes de combate envolvem contato físico e risco de lesão. Você treina por sua conta e
risco, deve respeitar as regras da academia anfitriã e só participar se estiver em condições
de saúde para isso. A academia é responsável pelo local, pela supervisão e pela segurança do
treino que divulga.</p>

<h2>3. Sua conta</h2>
<ul>
<li>As informações do cadastro devem ser verdadeiras, inclusive graduação e idade.</li>
<li>De 12 a 17 anos, só com autorização do responsável legal. Menores de 12 anos são
cadastrados pelo pai, mãe ou responsável legal.</li>
<li>Contas de academia/organizador são só para maiores de 18 anos.</li>
<li>Você é responsável por manter sua senha em sigilo.</li>
</ul>

<h2>4. Conteúdo e conduta</h2>
<p>É proibido postar fotos sem autorização das pessoas que aparecem ou de quem tem os
direitos sobre elas, conteúdo ofensivo, discriminatório, sexual, violento fora do contexto
esportivo ou que exponha menores, e usar o app para assédio ou spam. Podemos remover
conteúdo e suspender contas que violem estes Termos, e removemos conteúdo quando houver
ordem judicial (Marco Civil, art. 19).</p>

<h2>5. Denúncias e direitos autorais</h2>
<p>No app, toque em uma foto ou pessoa e use <b>Denunciar</b> (conteúdo impróprio ou uso sem
autorização de imagem ou direito autoral). Quem não tem conta, ou é titular de direitos
sobre uma imagem, pode notificar por e-mail em
<a href="mailto:{moderation}">{moderation}</a>, informando: quem é você, qual conteúdo (print
ou descrição e onde aparece), qual direito foi violado e um contato. Analisamos cada denúncia
e removemos o que violar a lei ou estes Termos.</p>

<h2>6. Academias e organizadores</h2>
<p>Quem divulga treinos garante que tem direito de usar o local, que as informações (horário,
taxa de visitante, regras) estão corretas e que cumpre as normas aplicáveis.</p>

<h2>7. Disponibilidade e responsabilidade</h2>
<p>O app é oferecido sem garantia de funcionamento ininterrupto: pode ficar fora do ar para
manutenção ou por falhas. Não respondemos por lesões, desentendimentos, cobranças ou
cancelamentos de treinos entre atletas e academias, nem por indisponibilidades temporárias,
sem prejuízo dos direitos garantidos pelo Código de Defesa do Consumidor.</p>

<h2>8. Encerramento e mudanças</h2>
<p>Você pode excluir sua conta a qualquer momento pelo app. Se estes Termos mudarem de forma
relevante, pediremos um novo aceite.</p>

<h2>9. Contato e foro</h2>
<p><a href="mailto:{contact}">{contact}</a>. Fica eleito o foro do domicílio do usuário.</p>
""",
    )
