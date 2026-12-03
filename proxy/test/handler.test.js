// Testa o fluxo do proxy sem rede: Firebase e Groq são simulados.
import { test, mock } from 'node:test';
import assert from 'node:assert/strict';

const usos = new Map();
mock.module('firebase-admin/app', { namedExports: { initializeApp() {}, cert() {}, getApps: () => [1] } });
mock.module('firebase-admin/auth', { namedExports: { getAuth: () => ({
  verifyIdToken: async (t) => { if (t !== 'token-ok') throw new Error('inválido'); return { uid: 'amanda' }; },
}) } });
mock.module('firebase-admin/firestore', { namedExports: { getFirestore: () => ({
  collection: () => ({ doc: (id) => ({ id }) }),
  runTransaction: async (fn) => fn({
    get: async (ref) => ({ get: () => usos.get(ref.id) }),
    set: (ref, dados) => usos.set(ref.id, dados.usados),
  }),
}) } });

const { default: handler } = await import('../api/organizar.js');
const { hojeSaoPaulo } = await import('../lib/regras.js');

function chamar(body, token = 'token-ok') {
  return new Promise((resolve) => {
    const res = { code: 200, status(c) { this.code = c; return this; }, json(b) { resolve({ code: this.code, body: b }); } };
    handler({ method: 'POST', headers: { authorization: token && `Bearer ${token}` }, body }, res);
  });
}
const hoje = hojeSaoPaulo();

test('sem login válido: 401', async () => {
  assert.equal((await chamar({ texto: 'oi', hoje }, 'falso')).code, 401);
  assert.equal((await chamar({ texto: 'oi', hoje }, '')).code, 401);
});

test('usa o Qwen e devolve o content', async () => {
  const pedidos = [];
  globalThis.fetch = async (url, op) => { pedidos.push(JSON.parse(op.body)); return { ok: true, json: async () => ({ choices: [{ message: { content: '[{"acao":"TASK"}]' } }] }) }; };
  const r = await chamar({ texto: 'reunião segunda às 10h, cpf 123.456.789-09', hoje });
  assert.equal(r.code, 200);
  assert.equal(r.body.modelo, 'qwen/qwen3.8-27b');
  assert.equal(pedidos[0].temperature, 0);
  assert.ok(pedidos[0].messages[1].content.includes('[CPF removido]'));
});

test('429 no Qwen: tenta o modelo reserva', async () => {
  globalThis.fetch = async (url, op) => JSON.parse(op.body).model.startsWith('qwen')
    ? { ok: false, status: 429 }
    : { ok: true, json: async () => ({ choices: [{ message: { content: '[]' } }] }) };
  const r = await chamar({ texto: 'gastei 50', hoje });
  assert.equal(r.code, 200);
  assert.equal(r.body.modelo, 'openai/gpt-oss-20b');
});

test('os dois modelos fora: 503', async () => {
  globalThis.fetch = async () => ({ ok: false, status: 503 });
  assert.equal((await chamar({ texto: 'gastei 50', hoje })).code, 503);
});

test('entrada inválida: 400', async () => {
  assert.equal((await chamar({ texto: '', hoje })).code, 400);
  assert.equal((await chamar({ texto: 'oi', hoje: '2020-01-01' })).code, 400);
  assert.equal((await chamar({ texto: 'oi', hoje, area: 'admin' })).code, 400);
});

test('limite diário por pessoa: 429', async () => {
  usos.set(`amanda_${hoje}`, 50);
  assert.equal((await chamar({ texto: 'gastei 50', hoje })).code, 429);
  usos.clear();
});
