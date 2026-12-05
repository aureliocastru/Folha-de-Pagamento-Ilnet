import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { numeroDoIxc } from '../almoxarifado/estoque.mapper';
import { CAMPOS_DO_CODIGO, identidadeDaPeca, normalizarCodigo } from '../almoxarifado/mover-tudo';
import { ProdutosService } from '../almoxarifado/produtos.service';
import { IxcClient } from '../ixc/ixc.client';
import {
  lerAparelhoDaOs,
  lerMaterialDaOs,
  lerOsFechada,
  somarDias,
  type AparelhoDaOs,
  type MaterialDaOs,
  type OsFechada,
} from './conferencia';
import {
  finalizadaHoje,
  hojeNaData,
  lerArquivoDaOs,
  lerAssunto,
  lerComodato,
  lerOs,
  produtoParaOs,
  type ArquivoDaOs,
  type AssuntoDoIxc,
  type ComodatoDoContrato,
  type OsDoIxc,
  type ProdutoParaOs,
} from './os-ixc';

/** Quanto valem os cadastros que quase não mudam (assuntos, filiais). */
const CADASTRO_VALE_MS = 30 * 60_000;

/** Uma peça de patrimônio na prateleira de um almoxarifado. */
export interface AparelhoNoAlmox {
  patrimonioId: number;
  produtoId: number;
  descricao: string;
  numeroPatrimonial: string | null;
  mac: string | null;
  numeroSerie: string | null;
  /** "1" Disponível ou "7" Disponível Técnico — vai no comodato como a situação de antes. */
  situacao: string;
}

/** Uma peça de patrimônio achada pelo código, em qualquer almoxarifado e situação. */
export interface PecaPeloCodigo {
  patrimonioId: number;
  produtoId: number;
  descricao: string;
  numeroPatrimonial: string | null;
  mac: string | null;
  numeroSerie: string | null;
  /** O almoxarifado em que a peça está no IXC (0 se em nenhum). */
  almoxId: number;
  /** A situação crua do IXC: "1" Disponível, "4" Comodato... */
  situacao: string;
  /** O código procurado é o MAC, o número ou a série inteiros — e não um pedaço. */
  exata: boolean;
}

/** Quantas peças cada campo devolve na busca pelo código. */
const PECAS_POR_CAMPO = 30;

/**
 * As leituras do IXC que as ordens de serviço fazem. Só leitura: o que se
 * escreve está em `OsService`, e o corpo de cada escrita em `os-ixc.ts`.
 *
 * Nada aqui guarda o que muda durante o dia (a OS, o saldo da van, o
 * comodato): a tela do técnico é a hora de conferir, e conferir com o que o
 * IXC tinha há dez minutos é não conferir. Só os cadastros que quase não mudam
 * — o nome dos assuntos e das filiais — ficam guardados.
 */
@Injectable()
export class OsDoIxcService {
  private readonly logger = new Logger(OsDoIxcService.name);
  private assuntos: { em: number; porId: Map<number, AssuntoDoIxc> } | null = null;
  private filiais: { em: number; nomes: Map<number, string> } | null = null;
  private ufs: { em: number; siglas: Map<number, string> } | null = null;
  private readonly cidades = new Map<
    number,
    { em: number; cidade: { nome: string; uf: string | null } }
  >();
  private readonly caixas = new Map<number, { em: number; nome: string }>();

  constructor(
    private readonly ixc: IxcClient,
    private readonly produtos: ProdutosService,
  ) {}

  /**
   * As OS do técnico: as que não estão finalizadas, e as finalizadas hoje — o
   * técnico que lança o material depois de o atendimento finalizar a OS ainda
   * tem onde lançar. A de ontem já saiu do dia dele, e da lista.
   */
  async doTecnico(tecnicoIxcId: number, agora = new Date()): Promise<OsDoIxc[]> {
    const doTecnico = {
      qtype: 'su_oss_chamado.id_tecnico',
      query: String(tecnicoIxcId),
      oper: '=' as const,
      sortname: 'su_oss_chamado.id',
      sortorder: 'desc' as const,
    };
    /*
     * A data vai "AAAA-MM-DD", e não "DD/MM/AAAA" como nos exemplos da
     * documentação: com o formato de lá o IXC não reclama, mas também não
     * filtra — devolveu 7.392 OS finalizadas de um técnico em vez das 17 dos
     * últimos dias (visto na base em 24/09/2026). Vai "depois do último
     * segundo de ontem", com o `>` que já se viu funcionar.
     */
    const ontem = hojeNaData(new Date(agora.getTime() - 86_400_000));
    const [abertas, finalizadas] = await Promise.all([
      this.ixc.listAll<Record<string, unknown>>(
        'su_oss_chamado',
        { ...doTecnico, gridParam: [{ TB: 'su_oss_chamado.status', OP: '!=', P: 'F' }] },
        { pageSize: 200, maxPages: 3 },
      ),
      this.ixc
        .list<Record<string, unknown>>('su_oss_chamado', {
          ...doTecnico,
          rp: 50,
          gridParam: [
            { TB: 'su_oss_chamado.status', OP: '=', P: 'F' },
            { TB: 'su_oss_chamado.data_fechamento', OP: '>', P: `${ontem} 23:59:59` },
          ],
        })
        .then((r) => r.registros)
        // As recém-finalizadas são um favor; sem elas a lista das abertas vale.
        .catch((e: unknown) => {
          this.logger.warn(`Sem as OS recém-finalizadas do técnico ${tecnicoIxcId} (${motivo(e)}).`);
          return [] as Array<Record<string, unknown>>;
        }),
    ]);

    const porId = new Map<number, OsDoIxc>();
    for (const linha of [...abertas, ...finalizadas]) {
      const os = lerOs(linha);
      // O filtro vai ao IXC, e a conferência fica aqui também: OS de outro
      // técnico na lista deste é o engano que não pode acontecer — e a
      // finalizada de outro dia não tem o que fazer aqui.
      if (os && os.tecnicoId === tecnicoIxcId && (os.status !== 'F' || finalizadaHoje(os, agora))) {
        porId.set(os.id, os);
      }
    }
    return [...porId.values()];
  }

  /** Uma OS pelo número. Null quando não existe (ou o sistema não a enxerga). */
  async os(osId: number): Promise<OsDoIxc | null> {
    const linha = await this.ixc.getById<Record<string, unknown>>(
      'su_oss_chamado',
      'su_oss_chamado.id',
      osId,
    );
    return linha ? lerOs(linha) : null;
  }

  /** id → nome do assunto ("Instalação", "Troca de equipamento"). */
  async nomesDosAssuntos(): Promise<Map<number, string>> {
    try {
      const assuntos = await this.assuntosDoIxc();
      return new Map([...assuntos].map(([id, a]) => [id, a.nome]));
    } catch (e) {
      // Sem o nome, a OS aparece com o número do assunto — continua usável.
      this.logger.warn(`Sem os assuntos de OS do IXC (${motivo(e)}).`);
      return new Map(
        [...(this.assuntos?.porId ?? new Map<number, AssuntoDoIxc>())].map(([id, a]) => [id, a.nome]),
      );
    }
  }

  /**
   * O assunto da OS, com o que a finalização pede. Diferente dos nomes, aqui
   * a falha do IXC sobe: finalizar sem saber se o assunto exige foto ou
   * diagnóstico seria adivinhar.
   */
  async assunto(assuntoId: number): Promise<AssuntoDoIxc> {
    const achado = (await this.assuntosDoIxc()).get(assuntoId);
    if (!achado) {
      throw new BadRequestException(`O assunto ${assuntoId} da OS não foi achado no IXC.`);
    }
    return achado;
  }

  private async assuntosDoIxc(): Promise<Map<number, AssuntoDoIxc>> {
    if (this.assuntos && Date.now() - this.assuntos.em < CADASTRO_VALE_MS) {
      return this.assuntos.porId;
    }
    const linhas = await this.ixc.listAll<Record<string, unknown>>(
      'su_oss_assunto',
      {
        qtype: 'su_oss_assunto.id',
        query: '0',
        oper: '>',
        sortname: 'su_oss_assunto.id',
        sortorder: 'asc',
      },
      { pageSize: 500, maxPages: 4 },
    );
    const porId = new Map<number, AssuntoDoIxc>();
    for (const l of linhas) {
      const assunto = lerAssunto(l);
      if (assunto) porId.set(assunto.id, assunto);
    }
    this.assuntos = { em: Date.now(), porId };
    return porId;
  }

  /** id → nome da filial. É o rótulo que a baixa de comodato leva junto. */
  async nomeDaFilial(filialId: number): Promise<string> {
    if (!this.filiais || Date.now() - this.filiais.em >= CADASTRO_VALE_MS) {
      try {
        const linhas = await this.ixc.listAll<Record<string, unknown>>(
          'filial',
          { qtype: 'filial.id', query: '0', oper: '>', sortname: 'filial.id', sortorder: 'asc' },
          { pageSize: 200, maxPages: 2 },
        );
        const nomes = new Map<number, string>();
        for (const f of linhas) {
          const id = numeroDoIxc(f.id);
          const nome = String(f.filial ?? f.razao_social ?? f.fantasia ?? '').trim();
          if (id > 0 && nome) nomes.set(id, nome);
        }
        this.filiais = { em: Date.now(), nomes };
      } catch (e) {
        this.logger.warn(`Sem as filiais do IXC (${motivo(e)}).`);
      }
    }
    return this.filiais?.nomes.get(filialId) ?? `Filial ${filialId}`;
  }

  /** id → nome, dos clientes pedidos. Um a um: são as poucas OS de um técnico. */
  async nomesDosClientes(ids: number[]): Promise<Map<number, string>> {
    const unicos = [...new Set(ids)].filter((id) => id > 0);
    const achados = await Promise.all(
      unicos.map((id) =>
        this.ixc.getById<Record<string, unknown>>('cliente', 'cliente.id', id).catch(() => null),
      ),
    );
    const nomes = new Map<number, string>();
    achados.forEach((c, i) => {
      const nome = String(c?.razao ?? c?.fantasia ?? '').trim();
      if (nome) nomes.set(unicos[i], nome);
    });
    return nomes;
  }

  /**
   * O cadastro cru de um cliente, de um contrato ou de um login — o que a
   * ficha da OS lê para o técnico. Cru porque quem escolhe campo a campo é
   * `ficha.ts`, e cada um destes cadastros tem mais de cem colunas.
   *
   * A falha não sobe: a ficha vale sem o contrato ou sem o login, e o técnico
   * no portão do cliente precisa do que der para ler. Null é "não achei".
   */
  async cadastroDaFicha(
    resource: 'cliente' | 'cliente_contrato' | 'radusuarios',
    id: number,
  ): Promise<Record<string, unknown> | null> {
    if (!(id > 0)) return null;
    try {
      return await this.ixc.getById<Record<string, unknown>>(resource, `${resource}.id`, id);
    } catch (e) {
      this.logger.warn(`Sem o ${resource} ${id} do IXC para a ficha da OS (${motivo(e)}).`);
      return null;
    }
  }

  /**
   * A cidade de um endereço: o nome e a sigla da UF. São duas tabelas de
   * cadastro do IXC (`cidade.uf` é o id de `uf`), e as duas quase não mudam —
   * ficam guardadas como os assuntos e as filiais.
   */
  async cidade(cidadeId: number): Promise<{ nome: string; uf: string | null } | null> {
    if (!(cidadeId > 0)) return null;
    const guardada = this.cidades.get(cidadeId);
    if (guardada && Date.now() - guardada.em < CADASTRO_VALE_MS) return guardada.cidade;
    try {
      const linha = await this.ixc.getById<Record<string, unknown>>('cidade', 'cidade.id', cidadeId);
      const nome = String(linha?.nome ?? '').trim();
      if (!nome) return null;
      const cidade = { nome, uf: await this.siglaDaUf(numeroDoIxc(linha?.uf)) };
      this.cidades.set(cidadeId, { em: Date.now(), cidade });
      return cidade;
    } catch (e) {
      this.logger.warn(`Sem a cidade ${cidadeId} do IXC (${motivo(e)}).`);
      return null;
    }
  }

  /**
   * O nome de uma caixa de atendimento da fibra (`rad_caixa_ftth.descricao`,
   * "R17A_CTO07") — é o que está escrito na caixa no poste, e o número do IXC
   * não diz nada a quem está procurando por ela. Fica guardado como a cidade.
   *
   * A falha não sobe: sem o nome, a ficha mostra o número da caixa.
   */
  async nomeDaCaixa(caixaId: number): Promise<string | null> {
    if (!(caixaId > 0)) return null;
    const guardada = this.caixas.get(caixaId);
    if (guardada && Date.now() - guardada.em < CADASTRO_VALE_MS) return guardada.nome;
    try {
      const linha = await this.ixc.getById<Record<string, unknown>>(
        'rad_caixa_ftth',
        'rad_caixa_ftth.id',
        caixaId,
      );
      const nome = String(linha?.descricao ?? '').trim();
      if (!nome) return null;
      this.caixas.set(caixaId, { em: Date.now(), nome });
      return nome;
    } catch (e) {
      this.logger.warn(`Sem a caixa ${caixaId} do IXC (${motivo(e)}).`);
      return null;
    }
  }

  /** id → sigla da UF ("MA"). O cadastro inteiro cabe em uma leitura. */
  private async siglaDaUf(ufId: number): Promise<string | null> {
    if (ufId <= 0) return null;
    if (!this.ufs || Date.now() - this.ufs.em >= CADASTRO_VALE_MS) {
      const linhas = await this.ixc.listAll<Record<string, unknown>>(
        'uf',
        { qtype: 'uf.id', query: '0', oper: '>', sortname: 'uf.id', sortorder: 'asc' },
        { pageSize: 100, maxPages: 2 },
      );
      const siglas = new Map<number, string>();
      for (const u of linhas) {
        const id = numeroDoIxc(u.id);
        const sigla = String(u.sigla ?? '').trim().toUpperCase();
        if (id > 0 && sigla) siglas.set(id, sigla);
      }
      this.ufs = { em: Date.now(), siglas };
    }
    return this.ufs.siglas.get(ufId) ?? null;
  }

  /**
   * O que está em comodato no contrato ("Comodato - Produto (listar)", só as
   * linhas emprestadas). É daqui que o técnico escolhe o aparelho que retirou.
   */
  async comodatosDoContrato(contratoId: number): Promise<ComodatoDoContrato[]> {
    if (contratoId <= 0) return [];
    const linhas = await this.ixc.listAll<Record<string, unknown>>(
      'cliente_contrato_comodato',
      {
        qtype: 'movimento_produtos.id_contrato',
        query: String(contratoId),
        oper: '=',
        sortname: 'movimento_produtos.id',
        sortorder: 'asc',
        gridParam: [{ TB: 'movimento_produtos.status_comodato', OP: '=', P: 'E' }],
      },
      { pageSize: 200, maxPages: 3 },
    );
    return linhas
      .map(lerComodato)
      .filter((c): c is ComodatoDoContrato => c !== null && c.status === 'E');
  }

  /** Uma linha de comodato pelo id, em qualquer situação — a releitura depois da baixa. */
  async comodato(comodatoId: number): Promise<ComodatoDoContrato | null> {
    const linha = await this.ixc.getById<Record<string, unknown>>(
      'cliente_contrato_comodato',
      'movimento_produtos.id',
      comodatoId,
    );
    return linha ? lerComodato(linha) : null;
  }

  /** As linhas de comodato presas a uma OS — para achar a que nasceu de uma instalação. */
  async comodatosDaOs(osId: number): Promise<Array<{ id: number; patrimonioId: number }>> {
    const linhas = await this.ixc.listAll<Record<string, unknown>>(
      'su_oss_mov_comodato_wiz',
      {
        qtype: 'movimento_produtos.id_oss_chamado',
        query: String(osId),
        oper: '=',
        sortname: 'movimento_produtos.id',
        sortorder: 'asc',
      },
      { pageSize: 200, maxPages: 2 },
    );
    return linhas
      .map((l) => ({ id: numeroDoIxc(l.id), patrimonioId: numeroDoIxc(l.id_patrimonio) }))
      .filter((l) => l.id > 0);
  }

  /**
   * Os produtos gastos numa OS — para saber se um lançamento que deu erro
   * entrou.
   *
   * Lidos de `movimento_produtos`, e não da listagem de `su_oss_mov_produto`:
   * nesta base ela **ignora o filtro por OS** e devolve zero até para OS que
   * têm linha (visto em 24/09/2026, OS 92279). Confiar nela diria "não gravou"
   * de um material que gravou, e a próxima tentativa o tiraria duas vezes da
   * van. `movimento_produtos` filtra pela OS certo, mas não devolve o
   * `status_comodato`: o comodato da mesma OS sai pelo tipo do produto (P).
   */
  async materiaisDaOs(
    osId: number,
  ): Promise<Array<{ id: number; produtoId: number; quantidade: number }>> {
    const linhas = await this.ixc.listAll<Record<string, unknown>>(
      'movimento_produtos',
      {
        qtype: 'movimento_produtos.id_oss_chamado',
        query: String(osId),
        oper: '=',
        sortname: 'movimento_produtos.id',
        sortorder: 'asc',
      },
      { pageSize: 200, maxPages: 2 },
    );
    return linhas
      .filter((l) => String(l.tipo_produto ?? '').trim().toUpperCase() !== 'P')
      .map((l) => ({
        id: numeroDoIxc(l.id),
        produtoId: numeroDoIxc(l.id_produto),
        quantidade: numeroDoIxc(l.qtde_saida),
      }))
      .filter((l) => l.id > 0 && l.produtoId > 0);
  }

  /**
   * Os arquivos anexados a uma OS — a aba "Arquivos" dela no IXC.
   *
   * Só ficam as linhas que dizem ser desta OS: a listagem de outro recurso da
   * OS já ignorou o filtro (ver `materiaisDaOs`), e uma lista de arquivos de
   * outras OS faria o assunto que exige foto passar sem foto nenhuma.
   * **Ainda não lida na base real.**
   */
  async arquivosDaOs(osId: number): Promise<ArquivoDaOs[]> {
    const linhas = await this.ixc.listAll<Record<string, unknown>>(
      'su_oss_chamado_arquivos',
      {
        qtype: 'su_oss_chamado_arquivos.id_oss_chamado',
        query: String(osId),
        oper: '=',
        sortname: 'su_oss_chamado_arquivos.id',
        sortorder: 'asc',
      },
      { pageSize: 200, maxPages: 2 },
    );
    return linhas
      .map(lerArquivoDaOs)
      .filter((a): a is ArquivoDaOs => a !== null && a.osId === osId);
  }

  // -------------------------------------------------------------------------
  // A conferência das OS fechadas
  // -------------------------------------------------------------------------

  /**
   * As OS fechadas entre dois dias ("AAAA-MM-DD", os dois inclusive), de todos
   * os técnicos. A data vai no formato que filtra ("AAAA-MM-DD HH:MM:SS", ver
   * `doTecnico`), e o intervalo é conferido aqui também: se o IXC ignorar o
   * segundo limite, vêm dias a mais, nunca de menos.
   */
  async fechadasEntre(inicio: string, fim: string): Promise<OsFechada[]> {
    const linhas = await this.ixc.listAll<Record<string, unknown>>(
      'su_oss_chamado',
      {
        qtype: 'su_oss_chamado.data_fechamento',
        query: `${somarDias(inicio, -1)} 23:59:59`,
        oper: '>',
        sortname: 'su_oss_chamado.data_fechamento',
        sortorder: 'asc',
        gridParam: [
          { TB: 'su_oss_chamado.status', OP: '=', P: 'F' },
          { TB: 'su_oss_chamado.data_fechamento', OP: '<', P: `${somarDias(fim, 1)} 00:00:00` },
        ],
      },
      { pageSize: 500, maxPages: 6 },
    );
    return linhas
      .map(lerOsFechada)
      .filter((os): os is OsFechada => {
        const dia = os?.fechamento?.slice(0, 10);
        return !!os && os.status === 'F' && !!dia && dia >= inicio && dia <= fim;
      });
  }

  /** Uma OS fechada pelo número, com o relatório e o local do cliente. */
  async osFechada(osId: number): Promise<OsFechada | null> {
    const linha = await this.ixc.getById<Record<string, unknown>>('su_oss_chamado', 'su_oss_chamado.id', osId);
    return linha ? lerOsFechada(linha) : null;
  }

  /** Os aparelhos que a OS pôs em comodato, com a peça e o contrato de cada um. */
  async aparelhosDaOs(osId: number): Promise<AparelhoDaOs[]> {
    const linhas = await this.ixc.listAll<Record<string, unknown>>(
      'su_oss_mov_comodato_wiz',
      {
        qtype: 'movimento_produtos.id_oss_chamado',
        query: String(osId),
        oper: '=',
        sortname: 'movimento_produtos.id',
        sortorder: 'asc',
      },
      { pageSize: 200, maxPages: 2 },
    );
    return linhas
      .filter((l) => numeroDoIxc(l.id_oss_chamado) === osId)
      .map(lerAparelhoDaOs)
      .filter((a): a is AparelhoDaOs => a !== null);
  }

  /** O material gasto na OS, com o nome do produto (ver `materiaisDaOs` sobre o recurso). */
  async materiaisDetalhadosDaOs(osId: number): Promise<MaterialDaOs[]> {
    const linhas = await this.ixc.listAll<Record<string, unknown>>(
      'movimento_produtos',
      {
        qtype: 'movimento_produtos.id_oss_chamado',
        query: String(osId),
        oper: '=',
        sortname: 'movimento_produtos.id',
        sortorder: 'asc',
      },
      { pageSize: 200, maxPages: 2 },
    );
    return linhas.map(lerMaterialDaOs).filter((m): m is MaterialDaOs => m !== null);
  }

  /** As mensagens da OS (`su_oss_chamado_mensagem`) — a de status F traz o GPS do fechamento. */
  async mensagensDaOs(osId: number): Promise<Array<Record<string, unknown>>> {
    const linhas = await this.ixc.listAll<Record<string, unknown>>(
      'su_oss_chamado_mensagem',
      {
        qtype: 'su_oss_chamado_mensagem.id_chamado',
        query: String(osId),
        oper: '=',
        sortname: 'su_oss_chamado_mensagem.id',
        sortorder: 'asc',
      },
      { pageSize: 200, maxPages: 2 },
    );
    return linhas.filter((l) => numeroDoIxc(l.id_chamado) === osId);
  }

  /**
   * O conteúdo de um arquivo da OS (`visualizar_arquivo_os`, GET com o id) —
   * devolve a própria imagem (visto em 26/10/2026: um JPEG de 1,1 MB).
   */
  async conteudoDoArquivo(arquivoId: number): Promise<{ tipo: string; conteudo: Buffer }> {
    return this.ixc.baixar('visualizar_arquivo_os', { id: String(arquivoId) }, 'get');
  }

  /**
   * Os aparelhos na prateleira do almoxarifado: 1 Disponível e 7 Disponível
   * Técnico. Uma consulta por situação, como a Transferência faz — pedir todas
   * as peças do almoxarifado traria o histórico inteiro de comodato junto.
   */
  async aparelhosNoAlmox(almoxId: number): Promise<AparelhoNoAlmox[]> {
    const porSituacao = await Promise.all(
      ['1', '7'].map((situacao) =>
        this.ixc.listAll<Record<string, unknown>>(
          'patrimonio',
          {
            qtype: 'patrimonio.id_almoxarifado',
            query: String(almoxId),
            oper: '=',
            sortname: 'patrimonio.id',
            sortorder: 'asc',
            gridParam: [{ TB: 'patrimonio.situacao', OP: '=', P: situacao }],
          },
          { pageSize: 500, maxPages: 4 },
        ),
      ),
    );
    const linhas = porSituacao.flat();
    const cadastros = await this.produtos.cadastrosPorId(
      linhas.map((l) => numeroDoIxc(l.id_produto)),
    );
    const porId = new Map<number, AparelhoNoAlmox>();
    for (const l of linhas) {
      const peca = identidadeDaPeca(l);
      const produtoId = numeroDoIxc(l.id_produto);
      if (peca.patrimonioId <= 0 || produtoId <= 0) continue;
      const cadastro = cadastros.get(produtoId);
      if (String(cadastro?.ativo ?? 'S').trim().toUpperCase() === 'N') continue;
      porId.set(peca.patrimonioId, {
        ...peca,
        situacao: String(l.situacao ?? '').trim(),
        produtoId,
        descricao:
          String(cadastro?.descricao ?? l.descricao ?? '').trim() || `Produto ${produtoId}`,
      });
    }
    return [...porId.values()].sort(
      (a, b) =>
        a.descricao.localeCompare(b.descricao, 'pt-BR') ||
        (a.mac ?? '').localeCompare(b.mac ?? '', 'pt-BR'),
    );
  }

  /**
   * As peças cujo MAC, número patrimonial ou série tem o código — em qualquer
   * almoxarifado e em qualquer situação; quem chama separa o que pode sair.
   *
   * O IXC não tem uma busca por "código da peça": cada um mora num campo
   * (ver `CAMPOS_DO_CODIGO`), e a procura é em todos ao mesmo tempo, com o
   * LIKE do webservice — quem digita o fim do MAC acha a peça. O MAC digitado
   * com ":" e o gravado sem (ou o contrário) também se acham: procura-se o
   * código como veio e, se for diferente, só com letras e números.
   */
  async pecasPeloCodigo(codigo: string): Promise<PecaPeloCodigo[]> {
    const procurado = codigo.trim();
    const alvo = normalizarCodigo(procurado);
    const termos = [...new Set([procurado, alvo])].filter((t) => t.length > 0);
    const porCampo = await Promise.all(
      termos.flatMap((termo) =>
        CAMPOS_DO_CODIGO.map((campo) =>
          this.ixc
            .list<Record<string, unknown>>('patrimonio', {
              qtype: `patrimonio.${campo}`,
              query: termo,
              oper: 'L',
              sortname: 'patrimonio.id',
              sortorder: 'desc',
              rp: PECAS_POR_CAMPO,
            })
            .then((r) => r.registros ?? [])
            // Campo que este IXC não tem responde erro; os outros seguem.
            .catch(() => [] as Array<Record<string, unknown>>),
        ),
      ),
    );
    const linhas = new Map<number, Record<string, unknown>>();
    for (const l of porCampo.flat()) {
      const id = numeroDoIxc(l.id);
      if (id > 0) linhas.set(id, l);
    }
    const cadastros = await this.produtos.cadastrosPorId(
      [...linhas.values()].map((l) => numeroDoIxc(l.id_produto)),
    );
    const pecas: PecaPeloCodigo[] = [];
    for (const l of linhas.values()) {
      const peca = identidadeDaPeca(l);
      const produtoId = numeroDoIxc(l.id_produto);
      if (produtoId <= 0) continue;
      pecas.push({
        ...peca,
        produtoId,
        descricao:
          String(cadastros.get(produtoId)?.descricao ?? l.descricao ?? '').trim() || `Produto ${produtoId}`,
        almoxId: numeroDoIxc(l.id_almoxarifado),
        situacao: String(l.situacao ?? '').trim(),
        exata: [peca.mac, peca.numeroPatrimonial, peca.numeroSerie].some((x) => normalizarCodigo(x) === alvo),
      });
    }
    return pecas.sort(
      (a, b) =>
        Number(b.exata) - Number(a.exata) ||
        a.descricao.localeCompare(b.descricao, 'pt-BR') ||
        (a.mac ?? '').localeCompare(b.mac ?? '', 'pt-BR'),
    );
  }

  /** Uma peça pelo id, crua — a releitura depois de instalar. */
  patrimonio(patrimonioId: number): Promise<Record<string, unknown> | null> {
    return this.ixc.getById<Record<string, unknown>>('patrimonio', 'patrimonio.id', patrimonioId);
  }

  /**
   * O saldo de cada produto no almoxarifado — o passo 3 do fluxo "Produtos do
   * técnico": uma consulta só, filtrada pelo almoxarifado, e não o estoque da
   * casa inteira.
   */
  async saldosNoAlmox(almoxId: number): Promise<Map<number, number>> {
    const linhas = await this.ixc.listAll<Record<string, unknown>>(
      'estoque_produtos_almox_filial',
      {
        qtype: 'estoque_produtos_almox_filial.id_almox',
        query: String(almoxId),
        oper: '=',
        sortname: 'estoque_produtos_almox_filial.id',
        sortorder: 'asc',
      },
      { pageSize: 500, maxPages: 6 },
    );
    const saldos = new Map<number, number>();
    for (const l of linhas) {
      if (numeroDoIxc(l.id_almox) !== almoxId) continue;
      const produtoId = numeroDoIxc(l.id_produto);
      if (produtoId <= 0) continue;
      saldos.set(produtoId, (saldos.get(produtoId) ?? 0) + numeroDoIxc(l.saldo));
    }
    return saldos;
  }

  /** O cadastro de um produto, pronto para entrar numa escrita da OS. */
  async produtoParaOs(produtoId: number): Promise<ProdutoParaOs> {
    const [[unidades], cadastros] = await Promise.all([
      this.produtos.paraMovimentar(),
      this.produtos.cadastrosPorId([produtoId]),
    ]);
    return produtoParaOs(cadastros.get(produtoId), unidades);
  }
}

function motivo(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}
