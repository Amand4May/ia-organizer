// Chamada ao Groq (API compatível com OpenAI). A chave só existe aqui, no servidor.
const URL_GROQ = 'https://api.groq.com/openai/v1/chat/completions';

export async function chamarGroq(modelo, system, frase, { timeoutMs = 15000, fetchFn = fetch } = {}) {
  const controle = new AbortController();
  const timer = setTimeout(() => controle.abort(), timeoutMs);
  try {
    const resposta = await fetchFn(URL_GROQ, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${process.env.GROQ_API_KEY}` },
      body: JSON.stringify({
        model: modelo,
        temperature: 0,
        messages: [{ role: 'system', content: system }, { role: 'user', content: frase }],
      }),
      signal: controle.signal,
    });
    if (!resposta.ok) return { ok: false, status: resposta.status };
    const json = await resposta.json();
    const content = json?.choices?.[0]?.message?.content;
    return typeof content === 'string' ? { ok: true, content } : { ok: false, status: 502 };
  } catch {
    return { ok: false, status: 504 }; // sem resposta ou demorou demais
  } finally {
    clearTimeout(timer);
  }
}
