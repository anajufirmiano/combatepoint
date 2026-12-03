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

    - Atleta: nome, data de nascimento, sexo e modalidade com graduação, nesta
      ordem no app; academia que frequenta opcional (`home_gym_id` de uma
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
    modality: AthleteModalityIn | None = None
    gym: GymCreate | None = None

    @field_validator("full_name", "home_gym_name")
    @classmethod
    def _strip(cls, v: str | None) -> str | None:
        return _squash(v)

    @model_validator(mode="after")
    def _by_role(self):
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
            if self.modality is None:
                raise ValueError("Escolha a modalidade")
            if self.home_gym_id is not None:
                self.home_gym_name = None
        else:
            if self.gym is None:
                raise ValueError("Informe os dados da academia")
            self.full_name = _squash(self.gym.name)
            self.birth_date = self.sex = self.modality = None
            self.home_gym_id = None
            self.home_gym_name = None
        return self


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


class AuthOut(TokenPair):
    user: UserOut
