import { useRef, useState } from 'react';
import { lerCodigoDePagamento, pareceCodigoDePagamento } from './codigo-lido';

/** O que a leitura pôs nos campos. Ausente = naquele ela não mexeu. */
export interface Preenchido {
  /** "129.96", como o `CampoDinheiro` guarda. */
  valor?: string;
  /** "AAAA-MM-DD". */
  vencimento?: string;
}

const LENDO = 'Lendo o código…';

/**
 * O código chegou inteiro? O Pix copia e cola termina sempre no campo de
 * conferência ("6304" e quatro caracteres): sem ele, é um pedaço — e cada
 * pedaço seria uma pergunta ao banco.
 */
export function codigoInteiro(texto: string): boolean {
  const t = texto.trim();
  if (!pareceCodigoDePagamento(t)) return false;
  return !t.startsWith('0002') || /6304[0-9a-f]{4}$/i.test(t);
}

/**
 * Colou o boleto ou o Pix no campo, o valor e o vencimento se preenchem.
 *
 * Vale para um campo ou para uma lista deles, cada um com a sua chave. Trocar
 * ou apagar o código desfaz o que o anterior pôs (e ninguém mexeu depois): o
 * dia de uma fatura não pode sobrar na outra.
 */
export function usePreencherPeloCodigo({
  preencher,
  desfazer,
}: {
  preencher: (chave: string, novo: Preenchido) => void;
  /** Só volta o campo que continua com o que a leitura pôs. */
  desfazer: (chave: string, anterior: Preenchido) => void;
}) {
  const [recados, setRecados] = useState<Record<string, string>>({});
  const feitos = useRef<Record<string, { codigo: string; pos: Preenchido }>>({});

  function dizer(chave: string, recado: string | null) {
    setRecados((atual) => {
      const proximo = { ...atual };
      if (recado) proximo[chave] = recado;
      else delete proximo[chave];
      return proximo;
    });
  }

  async function ler(chave: string, bruto: string) {
    const codigo = bruto.trim();
    const antes = feitos.current[chave];
    if (antes?.codigo === codigo) return;
    if (antes) {
      delete feitos.current[chave];
      desfazer(chave, antes.pos);
      dizer(chave, null);
    }
    if (!codigoInteiro(codigo)) return;

    const vez = { codigo, pos: {} as Preenchido };
    feitos.current[chave] = vez;
    dizer(chave, LENDO);
    const lido = await lerCodigoDePagamento(codigo);
    // Trocaram o código enquanto o banco respondia: esta resposta não vale mais.
    if (feitos.current[chave] !== vez) return;
    if ('erro' in lido) {
      dizer(chave, lido.erro);
      return;
    }
    if (lido.valor) vez.pos.valor = lido.valor.toFixed(2);
    if (lido.vencimento) vez.pos.vencimento = lido.vencimento;
    preencher(chave, vez.pos);
    dizer(
      chave,
      lido.vencimento ? lido.recado : `${lido.recado} · o código não traz o vencimento`,
    );
  }

  /** O lançamento saiu ou o mês mudou: não há mais o que desfazer. */
  function esquecer(chaves?: string[]) {
    for (const chave of chaves ?? Object.keys(feitos.current)) {
      delete feitos.current[chave];
      dizer(chave, null);
    }
  }

  return {
    recados,
    /** O banco ainda não respondeu: lançar agora levaria o campo sem preencher. */
    lendo: (chave: string) => recados[chave] === LENDO,
    ler,
    esquecer,
  };
}
