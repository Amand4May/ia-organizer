# Proxy do Cogni

Função serverless (Vercel) entre o app e o Groq. Ela existe para que **a chave da IA não fique dentro do APK**.

```
App (sem chave) → POST /api/organizar (token do Firebase) → proxy → Groq
```

O que o proxy faz em cada pedido:
1. **Confere o login**: valida o token do Firebase Auth (`verifyIdToken`). Sem login válido, responde 401.
2. **Valida a entrada**: texto de até 2.500 caracteres, data a no máximo 1 dia da data de São Paulo e área `inicio` ou `financeiro`.
3. **Limite diário por pessoa** (padrão: 50 comandos). O contador fica na coleção `proxy_uso`, que as regras do Firestore não liberam para o app; só o servidor mexe nela. Acima do limite, responde 429.
4. **Mascara dados sensíveis**: CPF e números de cartão viram `[CPF removido]` e `[cartão removido]` antes de sair para a IA.
5. **Monta o prompt v3** (`lib/prompt.js`), o mesmo texto avaliado no cogni-eval. Os testes comparam com os arquivos gerados pelo script de avaliação.
6. **Chama o Groq** com `qwen/qwen3.8-27b`. Se der limite (429), erro do servidor (5xx) ou demorar mais de 15 s, tenta o reserva `openai/gpt-oss-20b`. Se os dois falharem, responde 503.

## Deploy na Vercel

1. Na Vercel, **Add New → Project**, importe este repositório e em **Root Directory** escolha `proxy`.
2. Em **Settings → Environment Variables**, crie:
   - `GROQ_API_KEY`: a chave do Groq.
   - `FIREBASE_SERVICE_ACCOUNT`: o JSON inteiro da conta de serviço (Firebase → Configurações do projeto → Contas de serviço → Gerar nova chave privada), colado numa linha.
   - `LIMITE_DIARIO` (opcional): comandos por pessoa por dia. Padrão: 50.
3. Faça o deploy e copie o endereço (ex.: `https://cogni-proxy.vercel.app`) para o `PROXY_URL` do `local.properties` do app.

Nunca envie a chave do Groq nem o JSON da conta de serviço ao GitHub.

## Testes

```bash
npm install
npm test
```

Os testes rodam sem rede: o Firebase e o Groq são simulados.
