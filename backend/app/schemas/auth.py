import uuid
from datetime import date

from pydantic import BaseModel, EmailStr, Field, field_validator, model_validator

from app.models.enums import Sex, UserRole
from app.schemas.athlete import AthleteModalityIn
from app.schemas.gym import GymCreate


def _squash(v: str | None) -> str | None:
    if v is None:
        return None
    v = " ".join(v.split())
    return v or None


class RegisterIn(BaseModel):
    """Cadastro por perfil.

    - Atleta: nome, data de nascimento, sexo e uma ou mais modalidades, cada
      uma com a sua graduação (`modalities`), nesta ordem no app. O formato
      antigo com uma só modalidade (`modality`) continua aceito e vira uma
      lista de um item; academia que frequenta opcional (`home_gym_id` de uma
      academia cadastrada ou `home_gym_name` digitado). O perfil de atleta
      nasce junto com a conta.
    - Academia / Organizador: `gym` obrigatório (nome, endereço, ponto no mapa,
      modalidades e Instagram); o nome da academia vira o nome da conta.
    """

    full_name: str | None = Field(default=None, max_length=120)
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)
    role: UserRole
    home_gym_id: uuid.UUID | None = None
    home_gym_name: str | None = Field(default=None, max_length=120)
    birth_date: date | None = None
    sex: Sex | None = None
    modalities: list[AthleteModalityIn] | None = Field(default=None, max_length=8)
    # Formato antigo (uma modalidade só): mantido para clientes já publicados
    modality: AthleteModalityIn | None = None
    gym: GymCreate | None = None
    # LGPD: aceite expresso dos Termos de Uso e da Política de Privacidade
    accept_terms: bool = False
    # Atleta menor de 18: o responsável legal autoriza o cadastro (LGPD art. 14)
    guardian_consent: bool | None = None

    @field_validator("full_name", "home_gym_name")
    @classmethod
    def _strip(cls, v: str | None) -> str | None:
        return _squash(v)

    @model_validator(mode="after")
    def _by_role(self):
        if not self.accept_terms:
            raise ValueError("Aceite os Termos de Uso e a Política de Privacidade")
        if self.role == UserRole.ATHLETE:
            if not self.full_name or len(self.full_name) < 2:
                raise ValueError("Informe seu nome")
            if self.gym is not None:
                raise ValueError("Dados de academia só valem para o perfil Academia")
            if self.birth_date is None:
                raise ValueError("Informe sua data de nascimento")
            if self.birth_date >= date.today():
                raise ValueError("Data de nascimento inválida")
            if self.sex is None:
                raise ValueError("Informe o sexo")
            if self.modalities and self.modality is not None:
                raise ValueError("Envie as modalidades só em `modalities`")
            if not self.modalities:
                self.modalities = [self.modality] if self.modality is not None else None
            self.modality = None
            if not self.modalities:
                raise ValueError("Escolha pelo menos uma modalidade")
            if is_minor(self.birth_date) and not self.guardian_consent:
                raise ValueError("Menores de 18 anos precisam da autorização do responsável legal")
            if self.home_gym_id is not None:
                self.home_gym_name = None
        else:
            if self.gym is None:
                raise ValueError("Informe os dados da academia")
            self.full_name = _squash(self.gym.name)
            self.birth_date = self.sex = self.modality = self.modalities = None
            self.home_gym_id = None
            self.home_gym_name = None
        return self


def is_minor(birth_date: date | None) -> bool:
    if birth_date is None:
        return False
    today = date.today()
    had_birthday = (today.month, today.day) >= (birth_date.month, birth_date.day)
    age = today.year - birth_date.year - (0 if had_birthday else 1)
    return age < 18


class AcceptTermsIn(BaseModel):
    accept_terms: bool
    guardian_consent: bool | None = None


class HomeGymIn(BaseModel):
    home_gym_id: uuid.UUID | None = None
    home_gym_name: str | None = Field(default=None, max_length=120)

    @field_validator("home_gym_name")
    @classmethod
    def _strip(cls, v: str | None) -> str | None:
        return _squash(v)


class LoginIn(BaseModel):
    email: EmailStr
    password: str


class RefreshIn(BaseModel):
    refresh_token: str


class TokenPair(BaseModel):
    access_token: str
    refresh_token: str
    token_type: str = "bearer"
    expires_in: int


class ForgotPasswordIn(BaseModel):
    email: EmailStr


class ForgotPasswordOut(BaseModel):
    detail: str
    # Só aparece com PASSWORD_RESET_DEBUG=true (desenvolvimento sem SMTP)
    debug_code: str | None = None


class ResetPasswordIn(BaseModel):
    email: EmailStr
    code: str = Field(pattern=r"^\d{6}$")
    new_password: str = Field(min_length=8, max_length=128)


class UserOut(BaseModel):
    id: uuid.UUID
    email: EmailStr
    full_name: str | None = None
    role: UserRole
    profile_completed: bool
    home_gym_id: uuid.UUID | None = None
    # Nome da academia cadastrada ou o nome digitado pelo atleta
    home_gym_name: str | None = None
    # true quando a conta ainda não aceitou a versão atual dos Termos/Política
    terms_pending: bool = False


class AuthOut(TokenPair):
    user: UserOut


class RegisterOut(BaseModel):
    """Conta criada, mas a sessão só sai depois de confirmar o e-mail com o código."""

    detail: str
    email: EmailStr
    verification_required: bool = True
    # Segundos até poder pedir outro código
    resend_in_seconds: int
    user: UserOut
    # Só aparece com PASSWORD_RESET_DEBUG=true (desenvolvimento sem SMTP)
    debug_code: str | None = None


class VerifyEmailIn(BaseModel):
    email: EmailStr
    code: str = Field(pattern=r"^\d{6}$")


class ResendVerificationIn(BaseModel):
    email: EmailStr


class ResendVerificationOut(BaseModel):
    detail: str
    resend_in_seconds: int
    # Só aparece com PASSWORD_RESET_DEBUG=true (desenvolvimento sem SMTP)
    debug_code: str | None = None


class ChangeEmailIn(BaseModel):
    """Corrige o e-mail digitado errado no cadastro (só antes de confirmar)."""

    email: EmailStr
    password: str
    new_email: EmailStr
