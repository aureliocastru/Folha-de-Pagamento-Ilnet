import { RecusaDoBanco } from '../modobank/modobank.client';

/** Por quanto tempo a resposta de uma consulta vale antes de perguntar de novo. */
export const VALIDADE_DA_CONSULTA_MS = 5 * 60_000;

/** A pausa quando o banco bloqueia e não diz por quanto tempo. */
const PAUSA_SEM_PRAZO_MIN = 5;

/** O Pix por chave e o copia e cola são consultas diferentes no banco. */
export type TipoDeConsulta = 'chave' | 'qr';

interface Guardada {
  ate: number;
  resposta: Promise<unknown>;
}

/**
 * As consultas de Pix ao banco, sem repetir.
 *
 * O Pix limita quantas chaves se consulta sem pagar (a "ficha de consultas"), e
 * o banco bloqueia quem passa: "Padrão de consultas identificado como incomum"
 * (onz-0019, 30/11/2026). A consulta só volta para a ficha quando o pagamento
 * leva o número dela (`endToEndId`). A janela de pagar consultava ao abrir,
 * jogava esse número fora e consultava de novo ao pagar; abrir e cancelar
 * gastava outra.
 *
 * Guardada a resposta, reabrir a janela não pergunta de novo, e o pagamento
 * usa a mesma consulta que ela mostrou. Fica na memória: a API é uma só, e
 * reiniciar apenas faz perguntar de novo.
 */
export class ConsultasDoBanco {
  private readonly guardadas = new Map<string, Guardada>();
  /** O banco mandou parar: até quando não adianta (e atrapalha) perguntar. */
  private readonly pausas = new Map<TipoDeConsulta, number>();

  /** Para mostrar: a resposta guardada, ou a pergunta ao banco. */
  ver<T>(tipo: TipoDeConsulta, sobre: string, perguntar: () => Promise<T>): Promise<T> {
    const guardada = this.guardadas.get(`${tipo}:${sobre}`);
    if (guardada && guardada.ate > Date.now()) return guardada.resposta as Promise<T>;
    return this.perguntar(tipo, sobre, perguntar);
  }

  /**
   * Para pagar: a mesma resposta, que sai da guarda — o número da consulta
   * serve a um pagamento só. Tira antes de o banco responder, e dois
   * pagamentos ao mesmo tempo não levam o mesmo número.
   */
  usar<T>(tipo: TipoDeConsulta, sobre: string, perguntar: () => Promise<T>): Promise<T> {
    const resposta = this.ver(tipo, sobre, perguntar);
    this.guardadas.delete(`${tipo}:${sobre}`);
    return resposta;
  }

  private perguntar<T>(
    tipo: TipoDeConsulta,
    sobre: string,
    perguntar: () => Promise<T>,
  ): Promise<T> {
    const falta = (this.pausas.get(tipo) ?? 0) - Date.now();
    if (falta > 0) {
      const minutos = Math.ceil(falta / 60_000);
      return Promise.reject(
        new RecusaDoBanco(
          'ModoBank: o banco pausou as consultas de Pix porque foram muitas. ' +
            `Libera em cerca de ${minutos} minuto(s). (onz-0019)`,
          429,
        ),
      );
    }

    this.esquecerVencidas();
    const chave = `${tipo}:${sobre}`;
    const resposta = perguntar();
    const guardada = { ate: Date.now() + VALIDADE_DA_CONSULTA_MS, resposta };
    this.guardadas.set(chave, guardada);
    // Falha não se guarda: a próxima tentativa pergunta de novo.
    resposta.catch((err: unknown) => {
      if (this.guardadas.get(chave) === guardada) this.guardadas.delete(chave);
      const minutos = minutosDaPausa(err);
      if (minutos) this.pausas.set(tipo, Date.now() + minutos * 60_000);
    });
    return resposta;
  }

  private esquecerVencidas(): void {
    for (const [chave, g] of this.guardadas) {
      if (g.ate <= Date.now()) this.guardadas.delete(chave);
    }
  }
}

/** "Tente novamente em 29 minutos. (onz-0019)" → 29. Outro erro → null. */
function minutosDaPausa(err: unknown): number | null {
  if (!(err instanceof RecusaDoBanco) || !/onz-0019/i.test(err.message)) return null;
  const dito = Number(/em\s+(\d+)\s+minuto/i.exec(err.message)?.[1]);
  return dito > 0 ? Math.min(dito, 60) : PAUSA_SEM_PRAZO_MIN;
}
