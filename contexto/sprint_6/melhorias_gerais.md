# Sprint 6 — Melhorias Gerais (Web/PWA, Mobile e Backend)

As alterações desta entrega foram organizadas na branch `feat/melhorias-gerais` para abertura de PR contra `main`. A migração `docs/migrations/42.sql` acompanha o PR e permanece pendente de aplicação manual no Supabase.

## Objetivo

Executar um pacote amplo de 15 melhorias de consistência visual, convites por link/código curto, administração e saída da casa, modo férias, correções de layout mobile web, fluxo de fotos, notificações no PWA instalado, tutorial de instalação no iPhone, página de Termos de Uso, padronização de fontes multiplataforma e correção do filtro de tarefas.

## Arquivos e comportamentos alterados

### Banco de dados local (migração pendente de aplicação)
- `docs/migrations/42.sql`: adiciona `pertencer.em_ferias BOOLEAN NOT NULL DEFAULT FALSE` e cria a tabela `convite_casa` (`codigo` PK, `fk_casa_id`, `fk_emissor_id`, `expira_em`, `criado_em`, índice e permissões para `service_role`).

### Backend (`src/backend`)
- **Convites curtos e URL direta**: `services/convite_casa.py`, `schemas/casa.py`, `routers/casa.py`. Geração e normalização de códigos curtos `XXXX-XXXX` armazenados em `convite_casa`, montagem de `link` com `WEB_APP_URL` quando configurado, `extrair_codigo_convite` aceitando URL ou código e fallback HMAC para tokens legados contendo `.`.
- **Exclusão de casa, transferência de admin e saída do admin**: `services/casa.py`, `services/pertencer.py`, `schemas/casa.py`, `routers/casa.py`. `excluir_casa` limpa dependências (`score_event`, `tarefa`, `rotatividade_participante`, `rotatividade`, `multa_casa`, `regra_casa`, `lista_compra`, `convite_casa`, `pertencer`) antes de remover a casa. Adicionados `PATCH /casas/{id_casa}/administrador` e suporte a `novo_administrador_id` em `DELETE /casas/{id_casa}/sair`.
- **Modo férias**: `schemas/pertencer.py`, `schemas/casa.py`, `routers/pertencer.py`, `services/pertencer.py`, `services/casa.py`, `services/autorizacao.py`, `services/regra_casa.py`, `services/tarefa.py`, `services/rotatividade_agendamento.py`, `services/notificacao.py`. Adicionado `PATCH /pertencer/{fk_usuario_id}/{fk_casa_id}/ferias` (redistribui ocorrências futuras sem roleta iniciada e retorna `tarefas_abertas_em_andamento` e `ocorrencias_redistribuidas`), exposição de `em_ferias` em `GET /casas/{id_casa}/moradores`, exclusão de moradores em férias das novas atribuições, sorteios, agendamentos automáticos e notificações, preservando edições de metadados de tarefas já atribuídas (`permitir_ids_em_ferias`) e regras financeiras da casa.
- **Foto no `/usuarios/eu` e troca de senha**: `services/sessao.py`, `routers/usuario.py`, `schemas/usuario.py`, `services/usuario.py`. Retira `foto` da consulta de sessão por token e mantém o retorno completo de `foto` em `GET /usuarios/eu`. Adicionado `PATCH /usuarios/eu/senha` (`AlterarSenhaEntrada`, `ServicoUsuario.alterar_senha`) validando a senha atual com `bcrypt`, exigindo nova senha diferente com até 72 bytes, atualizando o hash e revogando apenas as demais sessões do usuário.

### Frontend (`src/frontend`)
- **Padronização visual Caldera, troca de senha e feedback de ação**: `components/gerenciamento-ui.tsx` (`Acao` com `carregando` e `variante`), `components/perfil.tsx` (seção expansível `SEGURANÇA` com alteração de senha em `services/perfil-api.ts` e `validarAlteracaoSenha` em `utils/cadastro.ts`), `app/login.tsx`, `components/login.tsx`, `components/cadastro.tsx`, `components/recuperar-senha.tsx`, `components/redefinir-senha.tsx`, `components/verificacao-email.tsx`, `components/selecao-casa.tsx`, `components/criar-casa.tsx`, `components/entrar-casa.tsx`, `components/seletor-politica-reclamacao.tsx`, `components/formulario-rotatividade.tsx`, `components/app-tabs.web.tsx` (rótulo `"Início"`).
- **Fontes unificadas (Android APK, iOS IPA e Web)**: `assets/fonts/` (`BarlowCondensed_700Bold.ttf`, `Inter_400Regular.ttf`, `Inter_500Medium.ttf`, `Inter_600SemiBold.ttf`, `Inter_700Bold.ttf`), `app.json` (`expo-font`), `src/constants/theme.ts` (`CompactFont`, `BodyFont`), `src/global.css`, `src/app/_layout.tsx` (`useFonts`), além de ajustes em `roleta-responsavel.tsx`, `grafico-desempenho.tsx`, `themed-text.tsx`.
- **Links de convite e código curto**: `src/utils/convite.ts`, `src/services/convite-storage.ts`, `src/services/sessao-store.ts`, `src/services/casas-api.ts`, `src/app/convite.tsx`, `src/components/convidar-morador.tsx`, `src/app/login.tsx`, `src/components/cadastro.tsx`, `src/components/selecao-casa.tsx`, `src/app/_layout.tsx`.
- **Pull-to-refresh (nativo e web/PWA)**: `src/components/scroll-atualizavel.tsx` aplicado em `(app)/index.tsx`, `(app)/tarefas.tsx`, `(app)/pontuacao.tsx`, `gerenciar-casa.tsx`, `rotatividades.tsx`, `regras-casa.tsx`, `lista-compras.tsx`, `components/perfil.tsx`, `components/selecao-casa.tsx`.
- **Correções mobile web (Home e Tarefas do Dia)**: `src/app/(app)/index.tsx` (`heroCopySmall` e `houseCardSmall` com `flexBasis: "auto", flexGrow: 0`), `src/components/calendario-tarefas.tsx` e `src/app/regras-casa.tsx` (`flex: 2` / `flex: 1` restritos a larguras `>= 1000`, `minWidth: 0`).
- **Fotos (perfil e casa) com compressão e feedback**: `src/utils/foto.ts` (`chaveFoto`, `calcularDimensoesFoto`), `src/utils/selecionar-foto.web.ts` (input anexado ao DOM + fallback de cancelamento no foco da janela + compressão JPEG em canvas), `src/utils/selecionar-foto.ts` (`expo-image-manipulator`), `src/components/avatar.tsx`, `src/components/detalhes-casa.tsx`, `src/components/perfil.tsx`, `src/app/gerenciar-casa.tsx` (`acaoAtiva` e mensagens de processamento/envio).
- **Modo férias, administração e saída da casa**: `src/services/casas-api.ts`, `src/utils/criacao-tarefa.ts`, `src/utils/edicao-tarefa.ts`, `src/components/moradores-casa.tsx`, `src/app/(app)/index.tsx`, `src/app/gerenciar-casa.tsx`, `src/app/(app)/nova-tarefa.tsx`, `src/components/editar-tarefa.tsx`, `src/components/roleta-responsavel.tsx`.
- **Notificações no PWA instalado, guia iPhone e Termos de Uso**: `src/utils/notificacoes-pwa.ts`, `src/services/web-push.web.ts`, `src/services/web-push.ts`, `src/components/prompt-notificacoes-pwa.tsx`, `src/app/+html.tsx`, `src/app/instalar-iphone.tsx` (ilustrações visuais passo a passo encapsuladas para eventual troca por capturas reais), `src/app/termos.tsx`.
- **Filtro "Todas" e contagem com 1 tarefa**: `src/utils/filtros-tarefa.ts` (`rotuloContagemResultados`) e `src/app/(app)/tarefas.tsx`.

## Decisões técnicas

- Mantida compatibilidade com tokens de convite legados assinados com HMAC (`.`) enquanto novos convites usam `XXXX-XXXX` persistido em tabela `convite_casa` com limite de 24h e link público `/convite?codigo=...` compatível com exportação estática (`vercel.json` com `cleanUrls`).
- Em `PromptNotificacoesPwa`, `ativarWebPush()` é importado estaticamente de `@/services/web-push` (resolvido para `.web.ts` na web e stub no nativo) para chamar `Notification.requestPermission()` diretamente dentro do clique, preservando a ativação de usuário exigida pelo iOS Safari PWA.
- Em Android/iOS, o uso de fontes específicas por peso (`Inter_400Regular`, `Inter_500Medium`, `Inter_600SemiBold`, `Inter_700Bold`, `BarlowCondensed_700Bold`) evita pareamento com `fontWeight` numérico para não cair para a fonte padrão do sistema.
- Adicionados os diretórios de saída de build (`dist/`, `dist-web/`, `web-build/`, `playwright-report/`, `test-results/`) em `src/frontend/.eslintignore` para evitar travamento do `eslint .` sobre bundles minificados.

- Correção posterior das fontes: todo `Text`/`TextInput` e os rótulos das abas nativas passaram a declarar `fontFamily`; `fontWeight` saiu dos estilos (o peso vem da família). `src/frontend/scripts/fontes.test.mjs` cobre a regra. Validado: `npm test` (236 aprovados), `tsc --noEmit` e `eslint` sem erros. Sem conferência visual em aparelho.

## Validações executadas

Comandos executados após as últimas edições de código:

- Backend (a partir de `src/backend`):
  - `./.venv/Scripts/python.exe -m ruff check .` -> `All checks passed!`
  - `./.venv/Scripts/python.exe -m pytest -q tests --ignore-glob='*_integracao.py'` -> `882 passed, 1 warning` (testes de unidade sem banco oficial).
- Frontend (a partir de `src/frontend`):
  - `npm run export:web` -> exportação estática concluída (`22` rotas estáticas, confirmados `dist/convite.html`, `dist/instalar-iphone.html` e `dist/termos.html`).
  - `npx tsc --noEmit` -> saída `0` (após remover `.expo/types/router.d.ts` desatualizado).
  - `npx eslint --rule 'prettier/prettier: off' src/` -> `0 errors, 7 warnings` (avisos pré-existentes em `src/components/grafico-desempenho.tsx` e `src/utils/grafico-desempenho.ts`). Nos arquivos novos e modificados, `npx eslint --rule 'prettier/prettier: ["error", { "endOfLine": "auto" }]'` passou sem erros.
  - `npm test` -> `234 passed, 0 failed` (`node --experimental-test-module-mocks --test scripts/*.test.mjs`).

## Limitações, riscos e pendências

- **Banco de dados oficial**: `docs/migrations/42.sql` acompanha o PR e ainda precisa ser aplicada no Supabase (sem `supabase` CLI, `psql`, `DATABASE_URL` ou plugin Supabase configurado neste ambiente) antes do deploy do backend que usa `convite_casa` e `pertencer.em_ferias`.
- **Builds nativos (APK/IPA)**: como foram adicionados fontes `.ttf` em `assets/fonts/` e o módulo nativo `expo-image-manipulator`, será necessário gerar novos builds via EAS para APK/IPA quando desejar distribuir nos dispositivos.
- **Validações não executadas**: testes de integração com banco real (`*_integracao.py`), suíte E2E Playwright (`src/frontend/e2e/`) e execução manual em dispositivo iPhone/Android físico não foram rodados nesta etapa local; `npm run lint` padrão em Windows falha em arquivos não alterados devido a quebras de linha CRLF (`prettier/prettier` com `endOfLine` padrão).
