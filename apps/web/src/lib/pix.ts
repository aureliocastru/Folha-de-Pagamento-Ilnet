/**
 * O tipo que o formato da chave indica — a mesma leitura da API
 * (`inferirTipoChavePix`), para a tela mostrar o tipo antes de gravar.
 * Vazio = não dá para saber, e quem digita escolhe.
 */
export function tipoPelaChave(chave: string): string {
  const s = chave.trim();
  if (s.includes('@')) return 'E-mail';
  if (/^[0-9a-f]{32}$/i.test(s.replace(/-/g, ''))) return 'Aleatória';
  // Com a máscara de CPF é CPF, mesmo começando como DDD + 9.
  if (/^\d{3}\.\d{3}\.\d{3}-\d{2}$/.test(s)) return 'CPF/CNPJ';

  const digitos = s.replace(/\D/g, '');
  if (digitos.length === 13 && digitos.startsWith('55')) return 'Celular';
  if (digitos.length === 11 && /^[1-9]{2}9/.test(digitos)) return 'Celular';
  if (digitos.length === 11 || digitos.length === 14) return 'CPF/CNPJ';
  return '';
}
