# CD do app Android (EAS Update e build por fingerprint)

## Objetivo

A cada merge na `main` com mudança no frontend, publicar um EAS Update e gerar um APK novo só quando algo nativo mudar.

## Arquivos

- `.github/workflows/mobile-update.yml`: testes e `continuous-deploy-fingerprint` (perfil e branch `release`, ambiente `preview`, só Android).
- `src/frontend/app.json`: `runtimeVersion` passou de `appVersion` para `fingerprint`.
- `src/frontend/eas.json`: perfil `release` usa o ambiente `preview`.
- `src/frontend/app.config.js` e `package.json` (`eas-build-pre-install`): o `google-services.json` tem o mesmo caminho no CI e no EAS.

## Decisões

- A ação foi fixada por commit: não existe na tag `v8` e recebe o `EXPO_TOKEN`.
- iOS fora do fluxo: a build no EAS exige conta paga de desenvolvedor Apple.

## Validações

`npm test`: 239 aprovados. YAML do workflow interpretado sem erro. O workflow não foi executado.

## Pendências

- No EAS, ambiente `preview`: `EXPO_PUBLIC_API_URL` e `GOOGLE_SERVICES_JSON` (mesmo conteúdo do secret do GitHub).
- Instalar uma build feita após a mudança da `runtimeVersion`; as anteriores não recebem updates.
- Conferir no primeiro update se a URL da API chegou ao app.
