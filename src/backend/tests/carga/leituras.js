// Teste de carga (k6) em rotas de leitura: não cria casas nem tarefas.
// O login cria sessão; consultar tarefas pode atualizar estados vencidos e gerar notificações.
// Uso (da raiz do repositório):
//   $env:K6_EMAIL="..."; $env:K6_SENHA="..."; k6 run src/backend/tests/carga/leituras.js
// BASE_URL padrão: http://localhost:8000 (use um ambiente local ou de staging).
import http from 'k6/http';
import { check, sleep } from 'k6';

const BASE_URL = __ENV.BASE_URL || 'http://localhost:8000';

// Degraus de 1 min (20 s subindo + 40 s estável). O teste para sozinho ao estourar um limite:
// o número de VUs mostrado em "running (...), NN/100 VUs" é o limite aproximado.
const degraus = [5, 10, 20, 40, 60, 80, 100];

export const options = {
  stages: degraus.flatMap((alvo) => [
    { duration: '20s', target: alvo },
    { duration: '40s', target: alvo },
  ]),
  thresholds: {
    http_req_failed: [{ threshold: 'rate<0.01', abortOnFail: true, delayAbortEval: '30s' }],
    // Aborta só quando já está inviável (p95 > 10 s); 3 s é a meta, só reportada no fim.
    http_req_duration: [{ threshold: 'p(95)<10000', abortOnFail: true, delayAbortEval: '30s' }, 'p(95)<3000'],
  },
};

// Pausa entre rodadas de requisições; 5 s deixa 1 VU parecido com 1 usuário real ativo.
const PAUSA = Number(__ENV.PAUSA || 5);
// TAREFAS=0 desliga o GET /tarefas/ (ligado por padrão).
const COM_TAREFAS = __ENV.TAREFAS !== '0';

// Login uma única vez: o limitador do backend aceita só 5 tentativas por e-mail a cada 15 min.
export function setup() {
  const r = http.post(
    `${BASE_URL}/sessoes/login`,
    JSON.stringify({ email: __ENV.K6_EMAIL, senha: __ENV.K6_SENHA }),
    { headers: { 'Content-Type': 'application/json' } },
  );
  if (r.status !== 200) {
    throw new Error(`Login falhou (${r.status}). Defina K6_EMAIL e K6_SENHA de um usuário de teste.`);
  }
  const headers = { Authorization: `Bearer ${r.json('token')}` };
  const casas = http.get(`${BASE_URL}/casas/`, { headers }).json();
  return { headers, idCasa: casas.length ? casas[0].id : null };
}

export default function ({ headers, idCasa }) {
  const rotas = [`/health`, `/usuarios/eu`, `/casas/`];
  if (COM_TAREFAS) rotas.push(`/tarefas/`);
  if (idCasa) {
    rotas.push(`/casas/${idCasa}/placar`, `/tarefas/casa/${idCasa}`);
  }
  for (const rota of rotas) {
    const r = http.get(`${BASE_URL}${rota}`, { headers, tags: { name: rota.replace(idCasa, ':id_casa') } });
    check(r, { [`${rota.replace(idCasa, ':id_casa')} 200`]: (x) => x.status === 200 });
  }
  sleep(PAUSA);
}
