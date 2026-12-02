# Teste de carga da API (k6)

## Objetivo

Estimar quantos usuários simultâneos o backend atende antes de degradar. O script é manual e não roda na CI.

## Arquivo

`src/backend/tests/carga/leituras.js`: só leitura, não cria nem altera dados.

- Faz login uma vez no `setup()` (o limitador de login permite 5 tentativas por e-mail em 15 min) e reaproveita o token em todos os usuários virtuais (VUs).
- Cada VU chama `GET /health`, `/usuarios/eu`, `/casas/`, `/tarefas/`, `/casas/{id}/placar` e `/tarefas/casa/{id}` (as duas últimas usam a primeira casa do usuário; sem casa, são puladas) e pausa.
- Carga em degraus de 1 min (20 s subindo + 40 s estável): 5, 10, 20, 40, 60, 80 e 100 VUs.
- Aborta se `http_req_failed` passar de 1% ou o p95 passar de 10 s (avaliado após 30 s). A meta p95 < 3 s é só reportada no fim.

## Pré-requisitos

- Docker e k6 instalados (no Windows, `winget install k6`; se o `k6` não for reconhecido, use `$env:Path += ";C:\Program Files\k6"` na sessão).
- `.env` na raiz (modelo em `.env.example`) apontando para um Supabase de teste, não de produção.
- Um usuário de teste existente nesse banco, de preferência com ao menos uma casa e tarefas.

## Como rodar

Todos os comandos partem da raiz do repositório, em dois terminais.

Terminal 1, backend sem `--reload` (medições mais fiéis):

```powershell
docker compose run --rm --service-ports backend uvicorn main:app --host 0.0.0.0 --port 8000
```

Confirme em `http://127.0.0.1:8000/health`.

Terminal 2, teste:

```powershell
$env:K6_EMAIL="<email_do_usuario_de_teste>"; $env:K6_SENHA="<senha_do_usuario_de_teste>"; $env:K6_WEB_DASHBOARD="true"
```

```powershell
k6 run src/backend/tests/carga/leituras.js
```

O painel em `http://localhost:5665` mostra a latência ao longo do tempo.

## Variáveis

| Variável | Padrão | Efeito |
|---|---|---|
| `K6_EMAIL`, `K6_SENHA` | (obrigatórias) | Credenciais do usuário de teste |
| `BASE_URL` | `http://localhost:8000` | API testada |
| `PAUSA` | `5` | Segundos entre rodadas de requisições de cada VU |
| `TAREFAS` | ligado | `0` desliga o `GET /tarefas/` |
| `K6_WEB_DASHBOARD_EXPORT` | (vazio) | Nome de um `.html` para salvar o painel |

## Como ler o resultado

- Se o teste abortar, a linha `running (...), NN/100 VUs` mostra os VUs ativos no momento: é o limite aproximado.
- Se terminar sem abortar, a API aguentou 100 VUs nesse ritmo; aumente os degraus em `degraus`.
- O p95 do resumo é cumulativo; para achar o degrau em que a latência subiu, use o gráfico do painel (exporte com `K6_WEB_DASHBOARD_EXPORT`).

## Resultados medidos (2026-12-01)

Ambiente: backend em container local, Supabase remoto, um único usuário de teste.

- Com `GET /tarefas/`: travou com cerca de 6 VUs (uma chamada estourou o timeout de 60 s). Causa pela leitura do código: `ServicoTarefa.listar_tarefas_acessiveis` (`src/backend/services/tarefa.py`) monta cada tarefa sem passar `relacoes`, o que gera uma consulta de atribuições por tarefa; `listar_tarefas_por_casa` busca em lote.
- Sem `GET /tarefas/`: 0% de erros, mas abortou em 80 VUs com p95 de 10,09 s; média 4,17 s; vazão estável em ~5,5 req/s.
- Com carga mínima, `/casas/` e `/usuarios/eu` já levavam 2 a 3,6 s; `/health` respondeu em milissegundos.

## Limitações e pendências

- Não representa produção: container local, um usuário, só leituras.
- Não foi separado se a latência de base vem da distância até o Supabase ou de várias consultas por rota.
- Pendente: corrigir `listar_tarefas_acessiveis` e repetir o teste com `/tarefas/` ligado.
