// Regras puras (sem Firebase), para poder testar sem rede.

/** Data de hoje em São Paulo, no formato AAAA-MM-DD. É a data que conta no limite diário. */
export function hojeSaoPaulo(agora = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(agora);
}

/** Aceita a data do aparelho só se for AAAA-MM-DD real e estiver a no máximo 1 dia da data do servidor. */
export function dataValida(hoje, referencia) {
  if (typeof hoje !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(hoje)) return false;
  const d = new Date(hoje + 'T00:00:00Z');
  if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== hoje) return false;
  const r = new Date(referencia + 'T00:00:00Z');
  return Math.abs(d - r) <= 24 * 60 * 60 * 1000;
}

/** Erros em que vale tentar o modelo reserva: limite (429), falha do servidor (5xx) ou tempo esgotado. */
export function valeTentarOutroModelo(status) {
  return status === 429 || status >= 500;
}
