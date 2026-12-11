from uuid import UUID
from typing import Literal

from pydantic import BaseModel, ConfigDict


class PertencerCriar(BaseModel):
    fk_usuario_id: UUID
    fk_casa_id: UUID
    score: Literal[0] = 0

    model_config = ConfigDict(extra="forbid")


class PertencerResposta(BaseModel):
    fk_usuario_id: UUID
    fk_casa_id: UUID
    score: int
    em_ferias: bool = False

    model_config = ConfigDict(from_attributes=True)


class PertencerFeriasAtualizar(BaseModel):
    em_ferias: bool

    model_config = ConfigDict(extra="forbid")


class PertencerFeriasResposta(PertencerResposta):
    tarefas_abertas_em_andamento: int = 0
    ocorrencias_redistribuidas: int = 0
