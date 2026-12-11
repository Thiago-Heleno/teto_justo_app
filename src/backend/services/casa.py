import base64
from uuid import UUID

from fastapi import HTTPException
from postgrest.exceptions import APIError

from core.fuso import FUSO_UTC, fuso_armazenado
from schemas.casa import CasaAtualizar, CasaCriar
from schemas.pertencer import PertencerCriar
from services.autorizacao import ServicoAutorizacaoCasa, papel_na_casa
from services.foto import foto_para_banco
from services.pertencer import ServicoPertencer


class ServicoCasa:
    def __init__(self, cliente_supabase):
        self.supabase = cliente_supabase

    @staticmethod
    def _foto_para_resposta(foto: str | None) -> str | None:
        if foto is None:
            return None

        if not isinstance(foto, str) or not foto.startswith("\\x"):
            raise HTTPException(
                status_code=500,
                detail="Formato de foto inválido no banco.",
            )

        try:
            conteudo = bytes.fromhex(foto[2:])
        except ValueError as erro:
            raise HTTPException(
                status_code=500,
                detail="Formato de foto inválido no banco.",
            ) from erro

        return base64.b64encode(conteudo).decode("ascii")

    def _montar_resposta(self, casa: dict) -> dict:
        return {
            "id": casa["id"],
            "nome": casa["nome"],
            "endereco": casa["endereco"],
            "foto": self._foto_para_resposta(casa.get("foto")),
            "fk_usuario_id": casa["fk_usuario_id"],
            "timezone": (fuso_armazenado(casa.get("timezone")) or FUSO_UTC).key,
            "politica_reclamacao": casa.get("politica_reclamacao") or "nenhuma",
        }

    def _buscar_casa_bruta(self, id_casa: UUID):
        resposta = self.supabase.table("casa").select("*").eq("id", str(id_casa)).execute()

        if not resposta.data:
            raise HTTPException(
                status_code=404,
                detail="Casa não encontrada.",
            )

        return resposta.data[0]

    def criar_casa(self, dados_casa: CasaCriar, id_administrador: UUID):
        dados = dados_casa.model_dump(mode="json")
        dados["fk_usuario_id"] = str(id_administrador)

        if dados["foto"] is not None:
            dados["foto"] = foto_para_banco(dados["foto"])

        resposta = self.supabase.table("casa").insert(dados).execute()

        if not resposta.data:
            raise HTTPException(
                status_code=500,
                detail="Erro ao criar casa no banco.",
            )

        casa = resposta.data[0]
        try:
            vinculo = (
                self.supabase.table("pertencer")
                .insert(
                    {
                        "fk_usuario_id": str(id_administrador),
                        "fk_casa_id": casa["id"],
                        "score": 0,
                    }
                )
                .execute()
            )
            if not vinculo.data:
                raise RuntimeError("Vínculo do administrador não foi criado.")
        except Exception as erro:
            self.supabase.table("casa").delete().eq("id", casa["id"]).execute()
            raise HTTPException(
                status_code=500,
                detail="Erro ao vincular o administrador à casa.",
            ) from erro

        return self._montar_resposta(casa)

    def buscar_casa(self, id_casa: UUID):
        return self._montar_resposta(self._buscar_casa_bruta(id_casa))

    def listar_casas(self, id_usuario: UUID, inicio: int = 0, limite: int = 100):
        autorizacao = ServicoAutorizacaoCasa(self.supabase)
        ids_casas = autorizacao.ids_casas_acessiveis(id_usuario)
        casas = autorizacao.registros_por_ids("casa", "id", ids_casas, "*", ("id",))
        pagina = sorted(casas, key=lambda casa: str(casa["id"]))[inicio : inicio + limite]
        return [self._montar_resposta(casa) for casa in pagina]

    def entrar_casa(self, id_casa: UUID, id_emissor: UUID, id_usuario: UUID):
        casa = self._buscar_casa_bruta(id_casa)
        if papel_na_casa(id_emissor, casa["fk_usuario_id"], False) != "administrador":
            raise HTTPException(status_code=400, detail="Convite inválido ou expirado.")

        resposta = self._montar_resposta(casa)
        vinculo_ativo = (
            self.supabase.table("pertencer")
            .select("fk_usuario_id")
            .eq("fk_usuario_id", str(id_usuario))
            .eq("fk_casa_id", str(id_casa))
            .eq("ativo", True)
            .execute()
        )
        if vinculo_ativo.data:
            return resposta

        try:
            ServicoPertencer(self.supabase).criar_pertencer(
                PertencerCriar(fk_usuario_id=id_usuario, fk_casa_id=id_casa)
            )
        except HTTPException as erro:
            if (erro.status_code == 400 and erro.detail == "Usuário já pertence a esta casa.") or (
                erro.status_code == 409 and erro.detail == "O vínculo mudou. Tente novamente."
            ):
                if self._vinculo_ativo(id_casa, id_usuario):
                    return resposta
            raise
        except APIError as erro:
            if erro.code != "23505":
                raise
            if not self._vinculo_ativo(id_casa, id_usuario):
                raise
        return resposta

    def _vinculo_ativo(self, id_casa: UUID, id_usuario: UUID) -> bool:
        return bool(
            (
                self.supabase.table("pertencer")
                .select("fk_usuario_id")
                .eq("fk_usuario_id", str(id_usuario))
                .eq("fk_casa_id", str(id_casa))
                .eq("ativo", True)
                .execute()
            ).data
        )

    def atualizar_casa(
        self,
        id_casa: UUID,
        dados_casa: CasaAtualizar,
        id_usuario_atual: UUID,
    ):
        ServicoAutorizacaoCasa(self.supabase).garantir_administrador_da_casa(
            id_casa,
            id_usuario_atual,
        )
        dados = dados_casa.model_dump(
            mode="json",
            exclude_unset=True,
            exclude_none=True,
        )
        if "foto" in dados_casa.model_fields_set:
            dados["foto"] = foto_para_banco(dados_casa.foto)

        if not dados:
            raise HTTPException(
                status_code=400,
                detail="Nenhum dado para atualização.",
            )

        resposta = self.supabase.table("casa").update(dados).eq("id", str(id_casa)).execute()

        if not resposta.data:
            raise HTTPException(
                status_code=404,
                detail="Casa não encontrada.",
            )

        return self._montar_resposta(resposta.data[0])

    def excluir_casa(self, id_casa: UUID, id_usuario_atual: UUID):
        ServicoAutorizacaoCasa(self.supabase).garantir_administrador_da_casa(
            id_casa,
            id_usuario_atual,
        )
        casa_id = str(id_casa)
        rotatividades = (
            self.supabase.table("rotatividade")
            .select("id")
            .eq("fk_casa_id", casa_id)
            .execute()
        ).data or []
        ids_rotatividades = [
            str(registro["id"]) for registro in rotatividades if registro.get("id")
        ]

        self.supabase.table("score_event").delete().eq("fk_casa_id", casa_id).execute()
        self.supabase.table("tarefa").delete().eq("fk_casa_id", casa_id).execute()
        if ids_rotatividades:
            (
                self.supabase.table("rotatividade_participante")
                .delete()
                .in_("fk_rotatividade_id", ids_rotatividades)
                .execute()
            )
        self.supabase.table("rotatividade").delete().eq("fk_casa_id", casa_id).execute()
        self.supabase.table("multa_casa").delete().eq("fk_casa_id", casa_id).execute()
        self.supabase.table("regra_casa").delete().eq("fk_casa_id", casa_id).execute()
        self.supabase.table("lista_compra").delete().eq("fk_casa_id", casa_id).execute()
        self.supabase.table("convite_casa").delete().eq("fk_casa_id", casa_id).execute()
        self.supabase.table("pertencer").delete().eq("fk_casa_id", casa_id).execute()

        try:
            resposta = self.supabase.table("casa").delete().eq("id", casa_id).execute()
        except APIError as erro:
            if erro.code == "23503":
                raise HTTPException(
                    status_code=409,
                    detail="A casa possui dados vinculados e não pode ser excluída.",
                ) from erro
            raise

        if not resposta.data:
            raise HTTPException(
                status_code=404,
                detail="Casa não encontrada.",
            )

        return True

    def transferir_administrador(
        self,
        id_casa: UUID,
        id_usuario_atual: UUID,
        novo_administrador_id: UUID,
    ):
        ServicoAutorizacaoCasa(self.supabase).garantir_administrador_da_casa(
            id_casa,
            id_usuario_atual,
        )
        if str(novo_administrador_id) == str(id_usuario_atual):
            raise HTTPException(
                status_code=422,
                detail="Você já é o administrador desta casa.",
            )

        if not self._vinculo_ativo(id_casa, novo_administrador_id):
            raise HTTPException(
                status_code=422,
                detail="O novo administrador precisa ser um morador ativo da casa.",
            )

        if not self._vinculo_ativo(id_casa, id_usuario_atual):
            ServicoPertencer(self.supabase).criar_pertencer(
                PertencerCriar(fk_usuario_id=id_usuario_atual, fk_casa_id=id_casa)
            )

        resposta = (
            self.supabase.table("casa")
            .update({"fk_usuario_id": str(novo_administrador_id)})
            .eq("id", str(id_casa))
            .execute()
        )
        if not resposta.data:
            raise HTTPException(
                status_code=404,
                detail="Casa não encontrada.",
            )
        return self._montar_resposta(resposta.data[0])

    def listar_moradores(self, id_casa: UUID):
        self._buscar_casa_bruta(id_casa)

        resposta_pertencer = (
            self.supabase.table("pertencer")
            .select("fk_usuario_id, score, em_ferias")
            .eq("fk_casa_id", str(id_casa))
            .eq("ativo", True)
            .execute()
        )

        if not resposta_pertencer.data:
            return []

        vinculos_por_usuario = {
            registro["fk_usuario_id"]: registro for registro in resposta_pertencer.data
        }

        resposta_usuarios = (
            self.supabase.table("usuario")
            .select("id, nome, email, telefone, foto")
            .in_("id", list(vinculos_por_usuario.keys()))
            .execute()
        )

        return [
            {
                **usuario,
                "score": vinculos_por_usuario[usuario["id"]]["score"],
                "em_ferias": bool(vinculos_por_usuario[usuario["id"]].get("em_ferias", False)),
            }
            for usuario in resposta_usuarios.data
        ]
