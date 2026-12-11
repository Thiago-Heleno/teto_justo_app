import base64
import binascii
import hashlib
import hmac
import json
import os
import secrets
from datetime import datetime, timedelta, timezone
from urllib.parse import parse_qs, urlparse
from uuid import UUID

from fastapi import HTTPException
from postgrest.exceptions import APIError


_DURACAO_CONVITE = timedelta(hours=24)
_CAMPOS_CONVITE = {"v", "casa_id", "emissor_id", "exp"}
_ALFABETO_CODIGO = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
_TAMANHO_CODIGO = 8


def _chave_convite() -> bytes:
    segredo = os.getenv("CASA_CONVITE_SECRET", "").encode("utf-8")
    if len(segredo) < 32:
        raise HTTPException(status_code=503, detail="Serviço de convites indisponível.")
    return segredo


def _base64url(conteudo: bytes) -> str:
    return base64.urlsafe_b64encode(conteudo).rstrip(b"=").decode("ascii")


def _decodificar_base64url(valor: str) -> bytes:
    conteudo = base64.b64decode(valor + "=" * (-len(valor) % 4), altchars=b"-_", validate=True)
    if _base64url(conteudo) != valor:
        raise ValueError("Base64 não canônico")
    return conteudo


def _gerar_codigo_curto() -> str:
    bruto = "".join(secrets.choice(_ALFABETO_CODIGO) for _ in range(_TAMANHO_CODIGO))
    return f"{bruto[:4]}-{bruto[4:]}"


def _normalizar_codigo_curto(valor: str) -> str | None:
    limpo = "".join(ch for ch in valor.strip().upper() if ch.isalnum())
    if len(limpo) != _TAMANHO_CODIGO or any(ch not in _ALFABETO_CODIGO for ch in limpo):
        return None
    return f"{limpo[:4]}-{limpo[4:]}"


def extrair_codigo_convite(valor: str) -> str:
    texto = valor.strip()
    if texto.startswith(("http://", "https://")):
        consulta = parse_qs(urlparse(texto).query)
        parametro = (consulta.get("codigo") or consulta.get("convite") or [""])[0].strip()
        if parametro:
            return parametro
    return texto


def montar_link_convite(codigo: str) -> str | None:
    base = os.getenv("WEB_APP_URL", "").strip().rstrip("/")
    if not base:
        return None
    if not (
        base.startswith("https://")
        or base.startswith("http://localhost")
        or base.startswith("http://127.0.0.1")
    ):
        return None
    return f"{base}/convite?codigo={codigo}"


def _expiracao_em_utc(valor: object) -> datetime | None:
    if isinstance(valor, datetime):
        expiracao = valor
    elif isinstance(valor, str):
        try:
            expiracao = datetime.fromisoformat(valor.replace("Z", "+00:00"))
        except ValueError:
            return None
    else:
        return None
    if expiracao.tzinfo is None:
        expiracao = expiracao.replace(tzinfo=timezone.utc)
    return expiracao.astimezone(timezone.utc)


class ServicoConviteCasa:
    def __init__(self, cliente_supabase=None):
        self.supabase = cliente_supabase

    def emitir(self, id_casa: UUID, id_administrador: UUID) -> dict:
        if self.supabase is None:
            return self._emitir_legado(id_casa, id_administrador)

        expira_em = datetime.now(timezone.utc) + _DURACAO_CONVITE
        for _ in range(5):
            codigo = _gerar_codigo_curto()
            try:
                resposta = (
                    self.supabase.table("convite_casa")
                    .insert(
                        {
                            "codigo": codigo,
                            "fk_casa_id": str(id_casa),
                            "fk_emissor_id": str(id_administrador),
                            "expira_em": expira_em.isoformat(),
                        }
                    )
                    .execute()
                )
            except APIError as erro:
                if erro.code == "23505":
                    continue
                raise
            if resposta.data:
                return {
                    "convite": codigo,
                    "expira_em": expira_em,
                    "link": montar_link_convite(codigo),
                }
        raise HTTPException(status_code=503, detail="Não foi possível gerar o convite.")

    def _emitir_legado(self, id_casa: UUID, id_administrador: UUID) -> dict:
        chave = _chave_convite()
        exp = int((datetime.now(timezone.utc) + _DURACAO_CONVITE).timestamp())
        dados = {
            "v": 1,
            "casa_id": str(id_casa),
            "emissor_id": str(id_administrador),
            "exp": exp,
        }
        conteudo = json.dumps(dados, sort_keys=True, separators=(",", ":")).encode("utf-8")
        assinatura = hmac.new(chave, conteudo, hashlib.sha256).digest()
        convite = f"{_base64url(conteudo)}.{_base64url(assinatura)}"
        return {
            "convite": convite,
            "expira_em": datetime.fromtimestamp(exp, timezone.utc),
            "link": montar_link_convite(convite),
        }

    def verificar(self, convite: str) -> tuple[UUID, UUID]:
        if not isinstance(convite, str):
            raise HTTPException(status_code=400, detail="Convite inválido ou expirado.")

        extraido = extrair_codigo_convite(convite)
        if "." in extraido:
            return self._verificar_legado(extraido)

        if self.supabase is None:
            _chave_convite()
            raise HTTPException(status_code=400, detail="Convite inválido ou expirado.")

        codigo = _normalizar_codigo_curto(extraido)
        if not codigo:
            raise HTTPException(status_code=400, detail="Convite inválido ou expirado.")

        registros = (
            self.supabase.table("convite_casa")
            .select("fk_casa_id,fk_emissor_id,expira_em")
            .eq("codigo", codigo)
            .limit(1)
            .execute()
        ).data or []
        if not registros:
            raise HTTPException(status_code=400, detail="Convite inválido ou expirado.")

        registro = registros[0]
        expira_em = _expiracao_em_utc(registro.get("expira_em"))
        if expira_em is None or expira_em <= datetime.now(timezone.utc):
            raise HTTPException(status_code=400, detail="Convite inválido ou expirado.")

        try:
            return UUID(str(registro["fk_casa_id"])), UUID(str(registro["fk_emissor_id"]))
        except (ValueError, TypeError) as erro:
            raise HTTPException(status_code=400, detail="Convite inválido ou expirado.") from erro

    def _verificar_legado(self, convite: str) -> tuple[UUID, UUID]:
        chave = _chave_convite()
        try:
            parte_dados, parte_assinatura = convite.split(".")
            conteudo = _decodificar_base64url(parte_dados)
            assinatura = _decodificar_base64url(parte_assinatura)
            assinatura_esperada = hmac.new(chave, conteudo, hashlib.sha256).digest()
            if not hmac.compare_digest(assinatura, assinatura_esperada):
                raise ValueError("Assinatura inválida")

            dados = json.loads(conteudo)
            if (
                not isinstance(dados, dict)
                or set(dados) != _CAMPOS_CONVITE
                or type(dados["v"]) is not int
                or dados["v"] != 1
                or type(dados["exp"]) is not int
                or type(dados["casa_id"]) is not str
                or type(dados["emissor_id"]) is not str
                or dados["exp"] <= datetime.now(timezone.utc).timestamp()
            ):
                raise ValueError("Convite expirado ou malformado")
            id_casa = UUID(dados["casa_id"])
            id_emissor = UUID(dados["emissor_id"])
        except (
            binascii.Error,
            ValueError,
            TypeError,
            UnicodeDecodeError,
            json.JSONDecodeError,
        ) as erro:
            raise HTTPException(status_code=400, detail="Convite inválido ou expirado.") from erro
        return id_casa, id_emissor
