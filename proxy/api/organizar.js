// Proxy do Cogni: o app manda a frase e o token de login; o servidor confere quem é,
// aplica o limite diário, monta o prompt e chama o Groq com a chave secreta.
import { initializeApp, cert, getApps } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';
import { montarPrompt } from '../lib/prompt.js';
import { mascarar } from '../lib/mascara.js';
import { chamarGroq } from '../lib/groq.js';
import { hojeSaoPaulo, dataValida, valeTentarOutroModelo } from '../lib/regras.js';

// O primeiro é o escolhido pela avaliação (51/52); o segundo é o reserva, também avaliado (47/52).
const MODELOS = ['qwen/qwen3.8-27b', 'openai/gpt-oss-20b'];
const LIMITE_DIARIO = Number(process.env.LIMITE_DIARIO || 50);

function iniciarFirebase() {
  if (!getApps().length) initializeApp({ credential: cert(JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT)) });
}

// Conta o uso do dia numa coleção que as regras do Firestore não liberam para o app:
// só o servidor (Admin SDK) lê e escreve, então ninguém zera o próprio contador.
async function consumirCota(uid, dia) {
  const ref = getFirestore().collection('proxy_uso').doc(`${uid}_${dia}`);
  return getFirestore().runTransaction(async (tx) => {
    const usados = (await tx.get(ref)).get('usados') || 0;
    if (usados >= LIMITE_DIARIO) return false;
    tx.set(ref, { uid, dia, usados: usados + 1 }, { merge: true });
    return true;
  });
}

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ erro: 'use_post' });
  iniciarFirebase();

  const token = (req.headers.authorization || '').match(/^Bearer (.+)$/)?.[1];
  if (!token) return res.status(401).json({ erro: 'sem_login' });
  let uid;
  try {
    uid = (await getAuth().verifyIdToken(token)).uid;
  } catch {
    return res.status(401).json({ erro: 'login_invalido' });
  }

  const { texto, hoje, area = 'inicio' } = req.body || {};
  const dia = hojeSaoPaulo();
  if (typeof texto !== 'string' || !texto.trim() || texto.length > 2500) return res.status(400).json({ erro: 'texto_invalido' });
  if (!dataValida(hoje, dia)) return res.status(400).json({ erro: 'data_invalida' });
  if (area !== 'inicio' && area !== 'financeiro') return res.status(400).json({ erro: 'area_invalida' });

  if (!(await consumirCota(uid, dia))) return res.status(429).json({ erro: 'limite_diario' });

  const system = montarPrompt(hoje, area);
  const frase = mascarar(texto.trim());
  for (const modelo of MODELOS) {
    const r = await chamarGroq(modelo, system, frase);
    if (r.ok) return res.status(200).json({ content: r.content, modelo });
    if (!valeTentarOutroModelo(r.status)) break;
  }
  return res.status(503).json({ erro: 'ia_indisponivel' });
}
