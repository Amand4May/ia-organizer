// Remove dados sensíveis da frase antes de ela sair para o provedor de IA.
// CPF (com ou sem pontuação) e números longos de cartão. Valores em reais
// ("gastei 1500") têm poucos dígitos e não são afetados.
const CPF = /\b\d{3}\.?\d{3}\.?\d{3}-?\d{2}\b/g;
const CARTAO = /\b(?:\d[ -]?){12,18}\d\b/g;

export function mascarar(texto) {
  return texto.replace(CPF, '[CPF removido]').replace(CARTAO, '[cartão removido]');
}
