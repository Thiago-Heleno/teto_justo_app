# Teste de carga da API (k6)

## Objetivo

Estimar quantos usuários simultâneos o backend atende antes de degradar. O script é manual e não roda na CI.

## Arquivo

`src/backend/tests/carga/leituras.js`: usa rotas de leitura, sem criar casas ou tarefas. O login cria uma sessão e a consulta de tarefas pode atualizar estados vencidos e gerar notificações. Execute com dados de teste.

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

- Não representa produção: container local, um usuário e rotas de leitura, com os efeitos de autenticação e sincronização descritos acima.
- Não foi separado se a latência de base vem da distância até o Supabase ou de várias consultas por rota.
- A correção local de `listar_tarefas_acessiveis` e a nova medição com `/tarefas/` ligado estão registradas abaixo.

## Otimização local da listagem de tarefas (2026-12-01)

### Objetivo e alterações

- Reduzir as consultas HTTP ao Supabase e o volume de tarefas carregadas pelo `GET /tarefas/`, preservando a resposta e as regras existentes.
- `src/backend/services/tarefa.py`: aplica ordenação por ID e paginação na consulta das casas autorizadas, em vez de carregar todas as tarefas antes de recortar a página.
- A consulta lê em páginas limitadas pelo `TAMANHO_PAGINA` existente. Para mais casas que o `TAMANHO_LOTE`, mescla iteradores ordenados dos lotes e só então aplica o intervalo global. Esse caso pode precisar ler registros anteriores ao início solicitado para preservar a mesma ordenação entre casas.
- As relações são carregadas somente para as tarefas da página, agrupadas por casa, reutilizando `_relacoes_da_listagem`. Reclamações continuam separadas por tarefa e ciclo.
- O fuso consultado de cada casa é reutilizado na instância do serviço, sem cache global entre requisições. O fuso próprio da tarefa continua tendo precedência.
- A montagem da resposta mantém a sincronização de estado e o descarte das relações pré-carregadas quando a sincronização substitui a tarefa. Transições de estado ainda podem exigir escritas, notificações e consultas individuais.
- `src/backend/tests/test_listagem_tarefa_unitario.py`: testes com Supabase em memória para paginação, leitura em lotes, reclamações, fusos, ausência de casas, mudança concorrente e encerramento por prazo.
- Não houve migração nem alteração de estrutura no banco, no frontend ou nas dependências do projeto.

### Validação executada

- TDD: antes da implementação, os novos testes tiveram 4 falhas e 7 sucessos; as falhas demonstraram o carregamento fora do intervalo, as consultas individuais de relações e a repetição da consulta de fuso.
- Após a implementação, os 11 testes novos passaram.
- A suíte completa de arquivos `*unitario.py` passou: 837 testes. Foram emitidos dois avisos de depreciação do TestClient/AnyIO; não houve falhas.
- `git diff --check` passou.

### Nova execução de carga (2026-12-02)

- Ambiente: Windows, backend nativo com um processo Uvicorn, sem reload, Supabase configurado no ambiente local e conta existente indicada pelo usuário. Docker não estava disponível. k6 v2.4.0 obtido como executável temporário, sem instalação no sistema.
- Script e carga mantidos: `src/backend/tests/carga/leituras.js`, `/tarefas/` ligado, pausa de 5 segundos e degraus de 5 a 100 VUs. Apenas os comentários do script foram corrigidos para explicitar os efeitos existentes do login e das consultas de tarefas.
- Resultado: interrupção automática no degrau de 60 VUs, por p95 geral acima de 10 segundos. A execução não completou a rampa de 100 VUs e não cumpriu a meta de p95 abaixo de 3 segundos.
- Requisições concluídas: 1.250, incluindo as duas do setup. As 1.248 verificações de status passaram. Erros HTTP: 0%. Houve 175 iterações completas; a interrupção pode deixar iterações em andamento.
- Latência geral: média de 3,25 s, mediana de 2,29 s, p90 de 7,92 s, p95 de 10,08 s e máxima de 19,07 s. Vazão média de 4,66 requisições/s.

| Rota | Chamadas concluídas | Média | p95 | Máxima |
|---|---:|---:|---:|---:|
| `/health` | 235 | 0,07 s | 0,62 s | 1,71 s |
| `/usuarios/eu` | 226 | 1,63 s | 4,63 s | 8,94 s |
| `/casas/` | 214 | 3,43 s | 7,98 s | 10,53 s |
| `/tarefas/` | 201 | 6,53 s | 16,30 s | 19,07 s |
| `/casas/{id}/placar` | 191 | 4,22 s | 10,38 s | 12,78 s |
| `/tarefas/casa/{id}` | 181 | 4,54 s | 11,50 s | 14,58 s |

- As métricas por rota foram calculadas a partir dos pontos exportados pelo k6. Os arquivos locais, ignorados pelo Git, estão em `.venv/carga/`: `depois.html` (painel), `depois_resumo.json`, `depois_metricas.jsonl` e `depois_por_rota.json`.
- As credenciais foram fornecidas por entrada sem eco, sem gravá-las no repositório. O campo de autenticação `setup_data` foi removido do resumo exportado; os artefatos foram verificados quanto à ausência de marcadores de autenticação. O backend iniciado para o teste foi encerrado e sua indisponibilidade local foi confirmada.

### Interpretação e limites

- Nesta execução, `/tarefas/` concluiu 201 chamadas sem o timeout de 60 segundos observado antes da alteração. Ainda apresentou latência alta sob carga, e o teste interrompeu por desempenho.
- A execução anterior com `/tarefas/` interrompeu perto de 6 VUs; a nova chegou ao degrau de 60 VUs. Isso não demonstra um fator isolado de ganho: o relatório anterior usou Docker e esta execução foi nativa, e não houve medição de controle da versão anterior neste mesmo ambiente e conta.
- A lentidão aumentou em várias rotas; o gargalo residual não foi isolado. A meta de latência continua pendente. O resultado não estabelece capacidade de produção nem um limite seguro de 60 usuários.

## Revisão dos testes afetados (2026-12-02)

### Ajustes de cobertura

- `src/backend/tests/test_listagem_tarefa_unitario.py`: os responsáveis agora são diferentes por tarefa e os reclamantes variam entre ciclos. Esses dados permitem detectar relações misturadas, que os dados simétricos anteriores não distinguiam. A paginação cobre tanto um único lote quanto múltiplos lotes, incluindo página vazia e filtro de proprietário/morador ativo antes do recorte.
- `src/backend/tests/test_reclamacao_unitario.py`: o teste de responsáveis e votos em lote passa a exercitar as listagens por casa e geral, preservando a separação por tarefa e ciclo.
- `src/backend/tests/test_ciclo_vida_tarefa_unitario.py`: a listagem geral também verifica roleta expirada sem responsável e transições por atraso sem alteração de pontos.
- `src/backend/tests/test_tarefas_integracao.py`: novo teste real de `GET /tarefas/`, comparando respostas completas de páginas com três tarefas temporárias, incluindo responsáveis, ordenação por ID e página vazia. Reutiliza as fixtures de criação e limpeza de registros exclusivos dos testes.
- Os mocks e as expectativas dos testes existentes de serviço, router, visibilidade e frontend continuaram compatíveis com a implementação. O contrato HTTP e as regras de negócio não exigiram alteração de expectativas.
- A seleção anterior `*unitario.py` omitia os 14 testes de `test_pertencer_unitarios.py`. A revisão usou a seleção já adotada pela CI: todos os testes, excluindo apenas `*_integracao.py`. Não houve mudança no workflow.

### Validação desta revisão

- Partindo de `src/backend`: `../../.venv/Scripts/python.exe -m pytest -q tests --ignore-glob='*_integracao.py' --tb=short`: 860 testes passaram, com os mesmos dois avisos de depreciação do TestClient/AnyIO.
- Partindo de `src/backend`: `../../.venv/Scripts/python.exe -m pytest tests/test_tarefas_integracao.py -q --tb=short`: 15 testes de integração passaram no Supabase configurado, em 139,03 segundos, usando registros temporários próprios.
- Partindo de `src/frontend`: executados os argumentos do script `test:tarefas` com Node.js 24.22.3: 117 testes passaram. A tentativa inicial com o Node.js 16 instalado na máquina falhou por falta de suporte a `--test` e `--experimental-test-module-mocks`; não foi necessário modificar os testes para corrigir o ambiente.
- `git diff --check` passou.
- A configuração e os cenários E2E foram revisados por leitura, sem execução. As demais suítes de integração com banco real não foram executadas nesta revisão.
- Esta revisão alterou somente testes e este registro; não houve nova alteração na lógica de produção nem mudança nas metas do teste de carga.
