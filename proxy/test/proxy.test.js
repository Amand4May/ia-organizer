import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { montarPrompt } from '../lib/prompt.js';
import { mascarar } from '../lib/mascara.js';
import { chamarGroq } from '../lib/groq.js';
import { dataValida, hojeSaoPaulo, valeTentarOutroModelo } from '../lib/regras.js';

// Os arquivos de referência foram gerados pelo mesmo código do cogni-eval:
// garantem que o servidor manda exatamente o prompt que foi avaliado.
for (const dia of ['2026-11-20', '2026-11-23', '2026-12-31']) {
  test(`prompt idêntico ao avaliado (${dia})`, () => {
    const esperado = readFileSync(new URL(`./prompt_${dia}.txt`, import.meta.url), 'utf-8');
    assert.equal(montarPrompt(dia), esperado);
  });
}

test('financeiro recebe o aviso de área', () => {
  assert.ok(montarPrompt('2026-11-20', 'financeiro').endsWith('Se não for financeiro, retorne [].'));
});

test('máscara remove CPF e cartão, mas não valores', () => {
  assert.equal(mascarar('meu cpf é 123.456.789-09'), 'meu cpf é [CPF removido]');
  assert.equal(mascarar('cpf 12345678909'), 'cpf [CPF removido]');
  assert.equal(mascarar('paguei com 4111 1111 1111 1111'), 'paguei com [cartão removido]');
  assert.equal(mascarar('gastei 1500 no mercado dia 20'), 'gastei 1500 no mercado dia 20');
});

test('data do aparelho: formato real e no máximo 1 dia de diferença', () => {
  assert.ok(dataValida('2026-11-23', '2026-11-23'));
  assert.ok(dataValida('2026-11-24', '2026-11-23'));
  assert.ok(!dataValida('2026-11-26', '2026-11-23'));
  assert.ok(!dataValida('2026-02-30', '2026-02-28'));
  assert.ok(!dataValida('amanhã', '2026-11-23'));
});

test('data de São Paulo', () => {
  assert.equal(hojeSaoPaulo(new Date('2026-11-24T02:00:00Z')), '2026-11-23');
});

test('modelo reserva só em limite, erro do servidor ou tempo esgotado', () => {
  assert.ok(valeTentarOutroModelo(429));
  assert.ok(valeTentarOutroModelo(503));
  assert.ok(valeTentarOutroModelo(504));
  assert.ok(!valeTentarOutroModelo(400));
  assert.ok(!valeTentarOutroModelo(401));
});

test('chamarGroq devolve o content e trata falhas', async () => {
  const ok = async () => ({ ok: true, json: async () => ({ choices: [{ message: { content: '[]' } }] }) });
  assert.deepEqual(await chamarGroq('m', 's', 'f', { fetchFn: ok }), { ok: true, content: '[]' });
  const limite = async () => ({ ok: false, status: 429 });
  assert.deepEqual(await chamarGroq('m', 's', 'f', { fetchFn: limite }), { ok: false, status: 429 });
  const caiu = async () => { throw new Error('rede'); };
  assert.deepEqual(await chamarGroq('m', 's', 'f', { fetchFn: caiu }), { ok: false, status: 504 });
});
