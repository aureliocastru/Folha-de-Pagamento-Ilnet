import { Injectable, Logger } from '@nestjs/common';
import type { TipoChavePix } from './ixc.financeiro';
import { IxcClient } from './ixc.client';
import {
  aprenderPreferenciaPix,
  BANCO_QUANDO_SO_HA_PIX,
  campoDoBanco,
  consolidarDadosBancarios,
  destinoDaChavePix,
  detectarCampoFornecedor,
  escolherPix,
  ordenarContasDoPix,
  TABELAS_DADOS_BANCARIOS,
  type DadosBancariosFornecedor,
  type PreferenciaPix,
} from './ixc.fornecedor';

/**
 * Lê a aba "Dados bancários" do fornecedor no IXC — banco, agência, conta e a
 * chave PIX (que o IXC guarda em colunas separadas: PIX CPF/CNPJ, celular e
 * e-mail). É uma tabela à parte, ligada ao fornecedor por `id_fornecedor`.
 *
 * O nome dessa tabela varia entre versões do IXC e não está na documentação
 * pública, então é descoberto na primeira consulta testando os candidatos —
 * e pode ser fixado na configuração financeira se nenhum servir.
 */
@Injectable()
export class DadosBancariosService {
  private readonly logger = new Logger(DadosBancariosService.name);

  /** undefined = ainda não procurou; null = procurou e não achou. */
  private tabela: string | null | undefined;
  private campoFornecedor: string | null | undefined;
  /** Como esta base marca "preferencial" e "por Pix". Aprendido uma vez. */
  private preferencia: PreferenciaPix | undefined;

  constructor(private readonly ixc: IxcClient) {}

  /** Esquece a tabela descoberta (usado quando a configuração muda). */
  reset(): void {
    this.tabela = undefined;
    this.campoFornecedor = undefined;
    this.preferencia = undefined;
  }

  /** Nome da tabela em uso, se já descoberta. */
  get tabelaEmUso(): string | null | undefined {
    return this.tabela;
  }

  /**
   * Dados bancários de um fornecedor. Retorna tudo null quando a tabela não
   * existe ou o fornecedor não tem linha cadastrada — nunca lança, para não
   * derrubar a sincronização inteira por causa de um registro.
   */
  async doFornecedor(
    idFornecedor: number,
    tabelaConfigurada?: string | null,
  ): Promise<DadosBancariosFornecedor> {
    const vazio: DadosBancariosFornecedor = {
      banco: null,
      agencia: null,
      conta: null,
      chavePix: null,
      tipoChavePix: null,
    };

    const tabela = await this.resolverTabela(tabelaConfigurada);
    if (!tabela) return vazio;

    const campo = this.campoFornecedor ?? 'id_fornecedor';
    try {
      const res = await this.ixc.list<Record<string, unknown>>(tabela, {
        qtype: `${tabela}.${campo}`,
        query: String(idFornecedor),
        oper: '=',
        rp: 50,
        sortname: `${tabela}.id`,
        sortorder: 'asc',
      });
      if (res.registros.length === 0) return vazio;
      return consolidarDadosBancarios(res.registros);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      this.logger.warn(
        `Falha ao ler dados bancários do fornecedor #${idFornecedor}: ${message}`,
      );
      return vazio;
    }
  }

  /**
   * Grava a chave PIX na aba "Dados bancários" do fornecedor, para o próximo
   * pagamento já sair sem ninguém digitar de novo — e para a tela de contas a
   * pagar do IXC preencher sozinha quando alguém lançar por lá.
   *
   * Escrever em tabela descoberta por tentativa pede cuidado, então isto só
   * grava com um registro existente na mão para copiar os nomes das colunas, e
   * só quando existe a coluna do tipo daquela chave. Sem isso, desiste e diz
   * por quê: a chave continua valendo aqui, que é de onde a conta a pagar a
   * tira — não gravar lá atrasa uma digitação; gravar errado cria uma chave
   * falsa no cadastro, e o erro só apareceria com o pagamento recusado.
   */
  async gravarPix(
    idFornecedor: number,
    chave: string,
    tipo: TipoChavePix | null,
    tabelaConfigurada?: string | null,
  ): Promise<{ gravado: boolean; motivo?: string }> {
    const tabela = await this.resolverTabela(tabelaConfigurada);
    if (!tabela) {
      return {
        gravado: false,
        motivo:
          'não achei a tabela de dados bancários do fornecedor no seu IXC (informe o nome em Configurações)',
      };
    }
    const campo = this.campoFornecedor ?? 'id_fornecedor';
    // Declarado fora do try porque a recusa precisa dele: é o corpo mandado
    // que explica por que o IXC passou a exigir um campo que ele não exige
    // nas linhas que já existem.
    let corpo: Record<string, unknown> = {};

    try {
      const doFornecedor = await this.ixc.list<Record<string, unknown>>(tabela, {
        qtype: `${tabela}.${campo}`,
        query: String(idFornecedor),
        oper: '=',
        rp: 50,
        sortname: `${tabela}.id`,
        sortorder: 'asc',
      });

      // A linha desta pessoa que hoje dá a chave — a mesma que a leitura usa.
      const existente = ordenarContasDoPix(doFornecedor.registros)[0];

      // Sem linha desta pessoa, qualquer outra serve de molde: o que se copia
      // dela são os nomes das colunas, nunca os valores.
      const modelo = existente ?? (await this.umaLinha(tabela));
      if (!modelo) {
        return {
          gravado: false,
          motivo:
            `a tabela "${tabela}" está vazia, então não tenho de onde copiar o ` +
            'formato. Cadastre a chave à mão numa pessoa no IXC e a partir daí eu consigo',
        };
      }

      const destino = destinoDaChavePix(modelo, tipo);
      if (!destino) {
        return {
          gravado: false,
          motivo: `a tabela "${tabela}" não tem coluna para chave do tipo ${tipo ?? 'informado'}`,
        };
      }

      /*
       * A conta não nasce só com a chave: ela nasce marcada.
       *
       * Na aba "Dados bancários" do IXC são três coisas, e as três decidem se o
       * dinheiro sai — "Pagar preferencialmente nesta conta", "Pagar
       * preferencialmente por: Pix" (obrigatório lá) e o "Tipo de Pix
       * preferencial". Gravar só a chave deixava as outras duas em branco, e
       * uma conta bancária que não é a preferencial é uma chave que o
       * pagamento não usa.
       *
       * Os códigos são aprendidos das linhas que já estão assim nesta base —
       * ver `aprenderPreferenciaPix`.
       */
      const preferencia = await this.resolverPreferencia(tabela);
      const codigoDoTipo = tipo
        ? (preferencia.codigosTipo[tipo] ?? tipo)
        : null;

      /*
       * A linha vai inteira, e não só os campos que mudam.
       *
       * O IXC recusava com "Preencha banco!" — e existe nesta base linha válida
       * com banco vazio. O que ele quer é a **coluna presente**, ainda que em
       * branco: é o mesmo formato do exemplo de `fornecedor` no manual, que
       * manda todas as colunas e deixa quase todas com "".
       *
       * De onde vêm os brancos importa. Editando, a base é a própria linha de
       * quem se está gravando: mandar só a chave num PUT apagaria o banco, a
       * agência e a conta de quem já os tinha — o IXC substitui o registro
       * inteiro. Criando, a base é o molde, e dele só se aproveitam os códigos
       * de uma ou duas letras ("C" de conta corrente, "0" de sem vendedor):
       * são padrões do formulário, não dado de ninguém. Nome de titular,
       * documento e chave são maiores que isso e nunca atravessam.
       */
      corpo = {
        ...esqueleto(existente ?? modelo, !existente),
        [campo]: String(idFornecedor),
        [destino.campoChave]: chave,
        ...preferencia.campos,
        ...(destino.campoTipo && codigoDoTipo
          ? { [destino.campoTipo]: codigoDoTipo }
          : {}),
      };

      /*
       * O campo "Banco", que o webservice exige e a tela não.
       *
       * Mandá-lo presente e vazio não bastou: o IXC recusa com "Preencha
       * banco!" mesmo existindo, nesta base, linha válida com ele em branco.
       * Como não há banco informado numa conta que só tem chave PIX, vai "PIX"
       * — dito por quem usa, e não inventado aqui: nomear um banco que ninguém
       * informou seria pior que nomear o que a linha de fato é.
       *
       * Só quando está vazio. Banco digitado por alguém não se sobrescreve.
       */
      const campoBanco = campoDoBanco(corpo);
      if (campoBanco && !String(corpo[campoBanco] ?? '').trim()) {
        corpo[campoBanco] = BANCO_QUANDO_SO_HA_PIX;
      }
      if (existente?.id) {
        await this.ixc.update(tabela, String(existente.id), corpo);
        this.logger.log(
          `Chave PIX gravada no fornecedor #${idFornecedor} (${tabela} #${String(existente.id)}, coluna ${destino.campoChave})`,
        );
      } else {
        const { id } = await this.ixc.create(tabela, corpo);
        this.logger.log(
          `Dados bancários criados para o fornecedor #${idFornecedor} (${tabela} #${id}, coluna ${destino.campoChave})`,
        );
      }
      return { gravado: true };
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      /*
       * O que foi mandado, junto do motivo da recusa.
       *
       * A recusa do IXC nomeia um campo ("Preencha banco!") sem dizer por que
       * ele passou a ser exigido — e existem nessa base linhas válidas com
       * banco vazio, então não é a coluna em si: é alguma coisa no que se
       * mandou que a torna obrigatória. Sem ver o corpo lado a lado com o
       * molde de uma linha boa, o conserto vira tentativa e erro a cada
       * implantação.
       */
      this.logger.warn(
        `Não gravei a chave PIX do fornecedor #${idFornecedor}: ${message}` +
          ` — mandei ${JSON.stringify(semSegredo(corpo))}`,
      );
      return {
        gravado: false,
        motivo: message + (await this.pistaDaRecusa(tabela)),
      };
    }
  }

  /**
   * O que o IXC não diz quando recusa.
   *
   * A recusa vem como "Preencha Pagar preferencialmente por" — o rótulo da
   * tela, sem o nome da coluna nem o código que ela espera. Sem esta pista, a
   * única forma de descobrir qual daqueles códigos é o "Pix" seria abrir o
   * banco do cliente; com ela, a própria mensagem de erro traz o que se viu na
   * coluna, e um caso basta para acertar.
   */
  private async pistaDaRecusa(tabela: string): Promise<string> {
    const preferencia = this.preferencia;
    if (!preferencia) return '';

    const partes: string[] = [];

    const desconhecida = preferencia.formaDesconhecida;
    if (desconhecida) {
      const lista = desconhecida.valores.length
        ? desconhecida.valores.map((v) => `"${v}"`).join(', ')
        : 'nenhum valor preenchido';
      partes.push(
        `não achei nesta base nenhuma conta que já pague por PIX, então não ` +
          `sei que código a coluna "${desconhecida.campo}" usa para "Pix" ` +
          `(nela aparecem: ${lista})`,
      );
    } else if (Object.keys(preferencia.campos).length === 0) {
      // Nem a coluna foi encontrada: os nomes reais são o que falta para
      // acertar qual delas é o "Pagar preferencialmente por".
      partes.push(
        `não reconheci, em "${tabela}", a coluna do "Pagar preferencialmente ` +
          `por". As colunas de lá são: ${preferencia.colunas.join(', ')}`,
      );
    }

    if (partes.length === 0) return '';
    return (
      ` — ${partes.join('; ')}. Cadastre a chave à mão numa pessoa no IXC ` +
      `(marcando "Pagar preferencialmente por: Pix") e a partir daí eu copio.`
    );
  }

  /**
   * Como esta base marca a conta preferencial e a forma "Pix", aprendido uma
   * vez por processo de uma amostra do próprio grid.
   *
   * Não achando nada de onde aprender, devolve vazio: a chave é gravada do
   * mesmo jeito, e o que fica em branco é o que já ficava antes disto existir.
   */
  private async resolverPreferencia(tabela: string): Promise<PreferenciaPix> {
    if (this.preferencia !== undefined) return this.preferencia;

    try {
      const res = await this.ixc.list<Record<string, unknown>>(tabela, {
        qtype: `${tabela}.id`,
        query: '0',
        oper: '>',
        rp: 200,
        sortname: `${tabela}.id`,
        sortorder: 'desc',
      });
      this.preferencia = aprenderPreferenciaPix(res.registros);
      this.logger.log(
        `Preferência de pagamento em "${tabela}": ` +
          `${JSON.stringify(this.preferencia.campos)} — tipos ` +
          JSON.stringify(this.preferencia.codigosTipo),
      );

      /*
       * O molde: uma linha desta base que já paga por PIX, do jeito que ela é.
       *
       * É a resposta para "o que o IXC aceita aqui", que nenhuma documentação
       * dá — a coleção do webservice não tem sequer endpoint para esta tabela.
       * Com ela ao lado do corpo recusado dá para ver o que sobra ou falta no
       * que o app manda, sem descobrir um campo obrigatório por implantação.
       */
      const molde = res.registros.find((r) => escolherPix(r).chavePix);
      if (molde) {
        this.logger.log(
          `Molde de linha com PIX em "${tabela}": ` +
            JSON.stringify(semSegredo(molde)),
        );
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      this.logger.warn(
        `Não deu para aprender a preferência de pagamento em "${tabela}": ${message}`,
      );
      this.preferencia = {
        campos: {},
        codigosTipo: {},
        formaDesconhecida: null,
        colunas: [],
      };
    }
    return this.preferencia;
  }

  /** Uma linha qualquer da tabela, só para saber os nomes das colunas. */
  private async umaLinha(
    tabela: string,
  ): Promise<Record<string, unknown> | null> {
    const res = await this.ixc.list<Record<string, unknown>>(tabela, {
      qtype: `${tabela}.id`,
      query: '0',
      oper: '>',
      rp: 1,
      sortname: `${tabela}.id`,
      sortorder: 'desc',
    });
    return res.registros[0] ?? null;
  }

  /**
   * Descobre (uma vez por processo) a tabela do grid e o campo que aponta para
   * o fornecedor. Usa a tabela configurada quando informada.
   */
  private async resolverTabela(
    tabelaConfigurada?: string | null,
  ): Promise<string | null> {
    const configurada = (tabelaConfigurada ?? '').trim();
    if (configurada && configurada !== this.tabela) {
      this.tabela = undefined; // configuração mudou: procura de novo
    }
    if (this.tabela !== undefined) return this.tabela;

    const candidatos = configurada
      ? [configurada]
      : [...TABELAS_DADOS_BANCARIOS];

    for (const tabela of candidatos) {
      try {
        const res = await this.ixc.list<Record<string, unknown>>(tabela, {
          qtype: `${tabela}.id`,
          query: '0',
          oper: '>',
          rp: 1,
        });
        this.tabela = tabela;
        this.campoFornecedor = res.registros[0]
          ? detectarCampoFornecedor(res.registros[0])
          : 'id_fornecedor';
        this.logger.log(
          `Dados bancários do fornecedor na tabela "${tabela}" ` +
            `(vínculo: ${this.campoFornecedor ?? 'id_fornecedor'})`,
        );
        return this.tabela;
      } catch {
        // Tabela inexistente nesta base: tenta a próxima.
      }
    }

    this.tabela = null;
    this.logger.warn(
      'Tabela de dados bancários do fornecedor não encontrada. Tentados: ' +
        `${candidatos.join(', ')}. Informe o nome em Configurações se souber.`,
    );
    return null;
  }
}

/**
 * A linha pronta para o log: os códigos de controle inteiros, o resto abreviado.
 *
 * O que interessa num molde é a forma — que colunas existem, quais estão
 * preenchidas e com que código —, não o dado de ninguém. Chave PIX, conta e
 * documento viram "«preenchido»": eles ocupariam o log com o dinheiro alheio
 * sem responder nada que o tamanho já não responda.
 */
function semSegredo(linha: Record<string, unknown>): Record<string, string> {
  const fora: Record<string, string> = {};
  for (const [chave, valor] of Object.entries(linha)) {
    const s = String(valor ?? '').trim();
    if (!s) {
      fora[chave] = '';
      continue;
    }
    // Código de controle é curto e não é dado de ninguém ("S", "Pix",
    // "CPF_CNPJ", "359"). O que passa disso é conteúdo.
    fora[chave] = s.length <= 12 && !/^\d{6,}$/.test(s) ? s : '«preenchido»';
  }
  return fora;
}

/**
 * As colunas que a linha precisa carregar, com os valores que ela deve levar.
 *
 * O IXC quer o registro inteiro: coluna ausente é coluna "não preenchida", e
 * ele recusa a gravação pedindo justamente a que faltou. Este é o esqueleto
 * disso — todas as colunas da linha de referência, menos o `id`, que é dela e
 * não do que se vai gravar.
 *
 * @param soOsCodigos true quando a referência é a linha **de outra pessoa**
 * (o molde usado ao criar). Aí só atravessam valores de uma ou duas letras —
 * "C" de conta corrente, "S", "0" —, que são padrões do formulário. Nome de
 * titular, documento e chave são maiores que isso e viram branco.
 * Editando é false: os valores são de quem se está gravando, e apagá-los seria
 * perder o banco e a conta de alguém para escrever uma chave PIX.
 */
function esqueleto(
  referencia: Record<string, unknown>,
  soOsCodigos: boolean,
): Record<string, unknown> {
  const fora: Record<string, unknown> = {};
  for (const [chave, valor] of Object.entries(referencia)) {
    if (chave.toLowerCase() === 'id') continue;
    const s = String(valor ?? '').trim();
    fora[chave] = !soOsCodigos || s.length <= 2 ? s : '';
  }
  return fora;
}
