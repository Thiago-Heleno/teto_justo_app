from datetime import datetime
from typing import Literal, Optional
from uuid import UUID
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator

from schemas.usuario import FotoPerfilResposta


def validar_timezone(valor: str) -> str:
    try:
        ZoneInfo(valor)
    except (ZoneInfoNotFoundError, ValueError) as erro:
        raise ValueError("Informe um fuso horário IANA válido.") from erro
    return valor


PoliticaReclamacao = Literal["nenhuma", "uma_reclamacao", "votacao"]


class CasaCriar(BaseModel):
    nome: str
    endereco: str
    foto: Optional[str] = None
    timezone: str = "America/Sao_Paulo"
    politica_reclamacao: PoliticaReclamacao = "nenhuma"

    @field_validator("timezone")
    @classmethod
    def validar_timezone(cls, valor: str) -> str:
        return validar_timezone(valor)

    model_config = ConfigDict(extra="forbid")


class CasaAtualizar(BaseModel):
    nome: Optional[str] = None
    endereco: Optional[str] = None
    foto: Optional[str] = None
    timezone: Optional[str] = None
    politica_reclamacao: Optional[PoliticaReclamacao] = None

    @field_validator("timezone")
    @classmethod
    def validar_timezone(cls, valor: str | None) -> str | None:
        if valor is not None:
            validar_timezone(valor)
        return valor

    model_config = ConfigDict(extra="forbid")


class CasaResposta(BaseModel):
    id: UUID
    nome: str
    endereco: str
    foto: Optional[str] = None
    fk_usuario_id: UUID = Field(description="ID do administrador da casa.")
    timezone: str
    politica_reclamacao: PoliticaReclamacao


class EntrarCasaPedido(BaseModel):
    convite: str = Field(min_length=1)

    model_config = ConfigDict(extra="forbid")


class CasaConviteResposta(BaseModel):
    convite: str
    expira_em: datetime
    link: Optional[str] = None


class CasaTransferirAdmin(BaseModel):
    novo_administrador_id: UUID

    model_config = ConfigDict(extra="forbid")


class ErroCasaResposta(BaseModel):
    detail: str


class MoradorResposta(BaseModel):
    id: UUID
    nome: str
    email: EmailStr
    telefone: Optional[int] = None
    foto: Optional[FotoPerfilResposta] = None
    score: int
    em_ferias: bool = False


class MoradorPlacarResposta(BaseModel):
    usuario_id: UUID
    nome: str
    semanal: int
    mensal: int
    anual: int
    acumulado: int


class CasaPlacarResposta(BaseModel):
    casa_id: UUID
    fuso_horario: str
    moradores: list[MoradorPlacarResposta]


class DivergenciaScoreResposta(BaseModel):
    usuario_id: UUID
    saldo_materializado: int | None
    acumulado_eventos: int
    diferenca: int | None


class AuditoriaScoreResposta(BaseModel):
    casa_id: UUID
    divergencias: list[DivergenciaScoreResposta]
