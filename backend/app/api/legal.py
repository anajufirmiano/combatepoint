"""Termos de Uso e Política de Privacidade (LGPD), servidos pela própria API.

O app abre estas páginas no navegador do celular a partir do cadastro e das
Configurações; as lojas (Google Play / App Store) também pedem a URL da política.
Ao mudar o texto de forma relevante, suba TERMS_VERSION: todo mundo aceita de novo.
"""

from html import escape

from fastapi import APIRouter
from fastapi.responses import HTMLResponse

from app.core.config import settings

router = APIRouter(prefix="/legal", tags=["legal"])

_STYLE = """
body{font-family:-apple-system,Segoe UI,Roboto,sans-serif;max-width:760px;margin:0 auto;
padding:24px 16px 64px;line-height:1.6;color:#E8F0F0;background:#071113}
h1{font-size:1.6rem}h2{font-size:1.15rem;margin-top:2rem;color:#F0B34A}
a{color:#7AB4FF}small{color:#9FB3B5}li{margin:.3rem 0}
"""


def _page(title: str, body: str) -> HTMLResponse:
    html = (
        f'<!doctype html><html lang="pt-BR"><head><meta charset="utf-8">'
        f'<meta name="viewport" content="width=device-width,initial-scale=1">'
        f"<title>{escape(title)} · CombatePoint</title><style>{_STYLE}</style></head>"
        f"<body><h1>{escape(title)}</h1>"
        f"<small>Versão {escape(settings.terms_version)} · "
        f"Controlador: {escape(settings.legal_controller)}</small>{body}</body></html>"
    )
    return HTMLResponse(html, headers={"Cache-Control": "public, max-age=3600"})


@router.get("/privacidade", response_class=HTMLResponse, summary="Política de Privacidade")
async def privacy() -> HTMLResponse:
    contact = escape(settings.privacy_contact_email)
    return _page(
        "Política de Privacidade",
        f"""
<p>Esta política explica quais dados pessoais o CombatePoint trata, por quê, com quem
compartilha e como você exerce seus direitos, conforme a Lei Geral de Proteção de Dados
(Lei 13.709/2018 — LGPD).</p>

<h2>1. Dados que tratamos</h2>
<ul>
<li><b>Conta:</b> e-mail, senha (guardada só como hash irreversível), perfil (atleta ou
academia) e data do aceite destes termos.</li>
<li><b>Perfil do atleta:</b> nome, data de nascimento, sexo, modalidade e graduação, academia
que frequenta e, se você quiser informar, foto, cidade/bairro, peso aproximado, bio e região
de casa.</li>
<li><b>Academia/organizador:</b> nome, endereço e ponto no mapa, contatos, regras e fotos.</li>
<li><b>Localização:</b> a posição do celular é usada na hora para mostrar treinos perto de
você e <b>não é guardada</b> nas buscas. No check-in por GPS, guardamos o ponto para comprovar
que você estava no local (até 300 m da academia).</li>
<li><b>Uso do app:</b> presenças, check-ins, favoritos, fotos postadas, denúncias, bloqueios
e o identificador do aparelho para notificações.</li>
</ul>

<h2>2. Para que usamos e base legal</h2>
<ul>
<li>Criar e manter sua conta, mostrar treinos, confirmar presença e check-in, ranking e
notificações: <b>execução do contrato</b> (art. 7º, V).</li>
<li>Segurança da comunidade (denúncias, bloqueios, prevenção de fraude e abuso) e
estatísticas internas com dados agregados ou com localização arredondada (~1 km):
<b>legítimo interesse</b> (art. 7º, IX).</li>
<li>Peso e idade aparecem só para você e para a academia em cujo treino você pediu vaga
(triagem de sparring), com base no seu <b>consentimento</b> ao informá-los.</li>
<li>Guarda de registros de acesso por 6 meses: <b>obrigação legal</b> (Marco Civil da
Internet, art. 15).</li>
</ul>

<h2>3. Crianças e adolescentes</h2>
<p>Menores de 18 anos só podem se cadastrar com autorização do responsável legal, que
declara essa autorização no cadastro (art. 14). Dados de menores são tratados no seu melhor
interesse: idade e peso não ficam públicos.</p>

<h2>4. Com quem compartilhamos</h2>
<p>Não vendemos dados. Usamos fornecedores que processam dados em nosso nome: hospedagem
da API e do banco, armazenamento de fotos, envio de e-mail, notificações push (Expo) e
plataforma de análise de dados (Databricks), esta sem e-mail, senha e com localização
pessoal arredondada. Alguns podem estar fora do Brasil, com as garantias do art. 33.
O CombatePoint não intermedeia pagamentos: taxas de visitante são combinadas direto com a
academia.</p>

<h2>5. O que outras pessoas veem</h2>
<p>Outros usuários veem seu nome, foto, sexo, modalidade/graduação e as fotos que você posta.
Quem você bloqueia deixa de ver seu perfil e suas fotos, e vice-versa.</p>

<h2>6. Por quanto tempo</h2>
<p>Enquanto sua conta existir. Ao excluir a conta (Configurações → Excluir conta), apagamos
perfil, presenças, fotos e notificações na hora; cópias de segurança são
sobrescritas no ciclo normal de backup.</p>

<h2>7. Seus direitos (art. 18)</h2>
<p>Confirmar o tratamento, acessar, corrigir (pelo próprio app), pedir portabilidade,
anonimização ou eliminação, saber com quem compartilhamos e revogar o consentimento.
Fale com o encarregado de dados em <a href="mailto:{contact}">{contact}</a>. Você também pode
reclamar à ANPD.</p>

<h2>8. Segurança</h2>
<p>Conexão sempre criptografada (HTTPS), senhas com hash Argon2, sessões que expiram e
limite de tentativas de login. Avisaremos você e a ANPD em caso de incidente relevante.</p>
""",
    )


@router.get("/termos", response_class=HTMLResponse, summary="Termos de Uso")
async def terms() -> HTMLResponse:
    contact = escape(settings.privacy_contact_email)
    return _page(
        "Termos de Uso",
        f"""
<p>Ao criar uma conta você concorda com estes Termos e com a
<a href="privacidade">Política de Privacidade</a>.</p>

<h2>1. O que é o CombatePoint</h2>
<p>Um app para encontrar e divulgar treinos livres de artes marciais (open mats, sparrings).
O CombatePoint apenas conecta atletas e academias: <b>não organiza, não supervisiona e não
cobra pelos treinos</b>, e não intermedeia pagamentos.</p>

<h2>2. Riscos da prática esportiva</h2>
<p>Esportes de combate envolvem contato físico e risco de lesão. Você treina por sua conta e
risco, deve respeitar as regras da academia anfitriã e só participar se estiver em condições
de saúde para isso. A academia é responsável pelo local, pela supervisão e pela segurança do
treino que divulga.</p>

<h2>3. Sua conta</h2>
<ul>
<li>As informações do cadastro devem ser verdadeiras, inclusive graduação e idade.</li>
<li>Menores de 18 anos só com autorização do responsável legal.</li>
<li>Você é responsável por manter sua senha em sigilo.</li>
</ul>

<h2>4. Conteúdo e conduta</h2>
<p>É proibido postar fotos sem autorização das pessoas que aparecem, conteúdo ofensivo,
discriminatório, sexual, violento fora do contexto esportivo ou que exponha menores, e usar o
app para assédio ou spam. Você pode denunciar conteúdo e bloquear usuários pelo app.
Podemos remover conteúdo e suspender contas que violem estes Termos, e removemos conteúdo
quando houver ordem judicial (Marco Civil, art. 19).</p>

<h2>5. Academias e organizadores</h2>
<p>Quem divulga treinos garante que tem direito de usar o local, que as informações (horário,
taxa de visitante, regras) estão corretas e que cumpre as normas aplicáveis.</p>

<h2>6. Responsabilidade</h2>
<p>Não respondemos por lesões, desentendimentos, cobranças ou cancelamentos de treinos entre
atletas e academias, nem por indisponibilidades temporárias do app, sem prejuízo dos direitos
garantidos pelo Código de Defesa do Consumidor.</p>

<h2>7. Encerramento e mudanças</h2>
<p>Você pode excluir sua conta a qualquer momento pelo app. Se estes Termos mudarem de forma
relevante, pediremos um novo aceite.</p>

<h2>8. Contato e foro</h2>
<p><a href="mailto:{contact}">{contact}</a>. Fica eleito o foro do domicílio do usuário.</p>
""",
    )
