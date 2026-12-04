import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { Prisma, type FinalizacaoDeOs, type RegistroDeOs, type SituacaoItemDeOs } from '@prisma/client';
import { numeroDoIxc } from '../almoxarifado/estoque.mapper';
import { conferirArquivo, emMegabytes, extensaoDoTipo, lerDataUrl } from '../arquivos/data-url';
import { IxcClient } from '../ixc/ixc.client';
import { PrismaService } from '../prisma/prisma.service';
import { osPedeApr, travaDaApr } from './apr-da-os';
import { OsDoIxcService } from './os-do-ixc.service';
import {
  APPS_DA_FINALIZACAO,
  appDaFoto,
  appPedeFoto,
  CAMPO_DO_ARQUIVO_DA_OS,
  CLASSIFICACAO_DO_ARQUIVO,
  DESCRICAO_DA_ASSINATURA,
  descricaoDaFotoDoApp,
  ehAprDaOs,
  ehAssinatura,
  ehCodigoDeApp,
  lerAppsDaFinalizacao,
  mensagemDoFechamento,
  montarArquivoNaOs,
  montarFechamento,
  STATUS_DA_OS,
  type AppNaFinalizacao,
  type ArquivoDaOs,
  type AssuntoDoIxc,
  type CodigoDoApp,
  type OsDoIxc,
} from './os-ixc';
import {
  motivoDoAssunto,
  motivoDosItensTravados,
  motivoParaNaoFinalizar,
} from './os.regras';
import {
  finalizacaoNaTela,
  nomeDoTecnico,
  OsService,
  type FinalizacaoNaTela,
  type Login,
  type ResultadoDaGravacao,
} from './os.service';

/** O que o passo a passo de finalizar precisa para abrir. */
export interface ParaFinalizar {
  /** O que o assunto da OS pede, do cadastro do IXC. */
  assunto: {
    nome: string;
    aparelhosExigidos: number;
    produtosExigidos: number;
    /** Zero = não exige; o técnico anexa quantas quiser. */
    fotosExigidas: number;
    /** Sem ela a OS não fecha; no assunto que não a exige, o técnico diz por que não houve. */
    assinaturaObrigatoria: boolean;
  };
  /** Os apps do passo "Apps", na ordem dos botões. */
  apps: Array<{
    codigo: CodigoDoApp;
    nome: string;
    motivos: string[];
    obrigatorio: string | null;
    /** Os motivos de não instalar que também pedem a foto (o "já tinha"). */
    motivosComFoto: string[];
  }>;
  /** Por que esta OS não se finaliza pelo celular — mostrado antes de preencher. */
  recusa: string | null;
  /** A finalização já começada (pendente ou recusada), para preencher de novo. */
  finalizacao: FinalizacaoNaTela | null;
}

/** O que o técnico mandou. */
export interface PedidoDeFinalizacao {
  relato: string;
  /** ISO. Sem ele, vale a hora da primeira anotação na OS — ou a do fechamento. */
  inicio?: string;
  gps?: { latitude: number; longitude: number; precisao?: number; em: string };
  /** Quem assinou — a assinatura já está nos arquivos da OS. */
  assinadaPor?: string;
  /** Por que o cliente não assinou. */
  semAssinatura?: string;
  /** O passo "Apps": cada app, instalado ou com o motivo de não. */
  apps?: Array<{ app: string; instalado: boolean; motivo?: string }>;
}

/** A assinatura do cliente, para a aba "Arquivos" da OS no IXC. */
export interface PedidoDeAssinatura {
  /** Data URL em PNG, com o nome e a hora carimbados no celular. */
  assinatura: string;
  nome: string;
}

/** Uma foto do técnico, para a aba "Arquivos" da OS no IXC. */
export interface PedidoDeFoto {
  /** Data URL, já reduzida no celular. */
  foto: string;
  /** O que a foto mostra — é o que a aba lista no IXC. */
  descricao?: string;
}

/** O que a finalização fez: o envio dos itens que faltavam, e ela. */
export interface ResultadoDaFinalizacao {
  finalizacao: FinalizacaoNaTela;
  itens: ResultadoDaGravacao;
}

/** Igual aos itens: presa em GRAVANDO há mais que isto, alguém confere. */
const GRAVANDO_ESQUECIDO_MS = 10 * 60_000;

/** O que ainda pode ir ao IXC. */
const PODE_IR: SituacaoItemDeOs[] = ['PENDENTE', 'FALHOU'];

const COM_TECNICO = { tecnico: { select: { nome: true, apelido: true } } } as const;

/** A foto sai do celular com menos de 1 MB; o teto daqui é a folga. */
const TIPOS_DE_FOTO = new Set(['image/jpeg', 'image/png', 'image/webp']);
const LIMITE_DA_FOTO = 3 * 1024 * 1024;

/**
 * Finalizar a OS pelo celular: o passo a passo do técnico, e a fila de levar
 * isso ao IXC.
 *
 * **O que cada OS pede vem do assunto no IXC** (resposta padrão, diagnóstico
 * obrigatório, aparelho ou produto exigido, quantas fotos): quem configura o
 * assunto lá configura a finalização daqui. O que o celular ainda não faz — a
 * equipe — se finaliza pelo IXC, e a tela diz isso antes de o técnico
 * preencher.
 *
 * **As fotos e a assinatura não passam por aqui.** Cada uma vai direto à aba
 * "Arquivos" da OS no IXC, no toque de anexar — e o que o assunto exige delas
 * (quantas fotos, a assinatura) conta o que está lá.
 *
 * **Finalizar é a última escrita da OS.** Primeiro vai o que ficou anotado
 * (`OsService.executar`); se algum item não for, a finalização espera, com o
 * motivo, e a base resolve. Só com tudo no IXC vai o `su_oss_chamado_fechar`:
 * depois de finalizada, o IXC pode recusar o que faltava, e a troca ficaria
 * pela metade.
 *
 * **À prova de repetição, como os itens.** PENDENTE/FALHOU → GRAVANDO por
 * troca condicional; o IXC que responde erro é relido antes de virar
 * "recusado" (a OS fechou mesmo assim?), e o que não dá para saber vai para a
 * base conferir.
 */
@Injectable()
export class FinalizacaoService {
  private readonly logger = new Logger(FinalizacaoService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly ixc: IxcClient,
    private readonly doIxc: OsDoIxcService,
    private readonly os: OsService,
  ) {}

  // -------------------------------------------------------------------------
  // O técnico
  // -------------------------------------------------------------------------

  /** O que o assunto pede — o que o passo a passo mostra. */
  async paraFinalizar(login: Login, osId: number): Promise<ParaFinalizar> {
    const { os } = await this.os.contexto(login, osId);
    const [assunto, registro, aprs] = await Promise.all([
      this.doIxc.assunto(os.assuntoId),
      this.prisma.registroDeOs.findUnique({
        where: { osIxcId: os.id },
        include: { finalizacao: { include: COM_TECNICO } },
      }),
      this.os.aprsDasOs([os.id]),
    ]);
    const finalizacao = registro?.finalizacao ?? null;
    const travaDaAnalise = osPedeApr(assunto.nome) ? travaDaApr(aprs.get(os.id) ?? null) : null;
    return {
      assunto: {
        nome: assunto.nome,
        aparelhosExigidos: assunto.aparelhosExigidos,
        produtosExigidos: assunto.produtosExigidos,
        fotosExigidas: assunto.fotosExigidas,
        assinaturaObrigatoria: assunto.assinaturaObrigatoria,
      },
      apps: APPS_DA_FINALIZACAO.map((a) => ({
        codigo: a.codigo,
        nome: a.nome,
        motivos: [...a.motivos],
        obrigatorio: a.obrigatorio,
        motivosComFoto: [...a.motivosComFoto],
      })),
      recusa:
        os.status === 'F'
          ? 'A OS já está finalizada no IXC.'
          : (motivoDaSituacao(finalizacao) ?? motivoDoAssunto(assunto) ?? travaDaAnalise),
      finalizacao: finalizacao ? finalizacaoNaTela(finalizacao) : null,
    };
  }

  /** O que está na aba "Arquivos" da OS, no IXC. */
  async arquivos(login: Login, osId: number): Promise<ArquivoDaOs[]> {
    const { os } = await this.os.contexto(login, osId);
    return this.doIxc.arquivosDaOs(os.id);
  }

  /**
   * Anexa uma foto direto na aba "Arquivos" da OS no IXC, com a descrição que
   * o técnico escreveu. Nada fica guardado aqui: a foto só passa por esta API
   * porque o token do IXC não sai do servidor. Uma por pedido — dez de uma vez
   * pelo sinal da casa do cliente era um envio grande que caía inteiro.
   */
  async anexarFoto(login: Login, osId: number, pedido: PedidoDeFoto): Promise<ArquivoDaOs> {
    const descricao = (pedido.descricao?.trim() || 'Foto do serviço').slice(0, 100);
    return this.anexar(login, osId, pedido.foto, descricao, CLASSIFICACAO_DO_ARQUIVO.FOTO);
  }

  /**
   * Anexa a foto de um app (o CAS TV instalado no celular do cliente, por
   * exemplo) na aba "Arquivos" da OS, com a descrição posta aqui — "App CAS
   * TV" —, que é como a finalização a reconhece (`appDaFoto`). Não conta como
   * foto do serviço.
   */
  async anexarFotoDoApp(login: Login, osId: number, app: string, foto: string): Promise<ArquivoDaOs> {
    if (!ehCodigoDeApp(app)) throw new BadRequestException('App desconhecido.');
    return this.anexar(login, osId, foto, descricaoDaFotoDoApp(app), CLASSIFICACAO_DO_ARQUIVO.FOTO);
  }

  /**
   * Anexa a assinatura do cliente na aba "Arquivos" da OS, como o app do IXC
   * faz: um PNG, classificação "A", descrição "Assinatura do Cliente" — aqui
   * com o nome de quem assinou, que nem sempre é o titular. Nada fica guardado
   * aqui; o nome volta na finalização e entra na mensagem do fechamento.
   */
  async anexarAssinatura(login: Login, osId: number, pedido: PedidoDeAssinatura): Promise<ArquivoDaOs> {
    const nome = pedido.nome.trim();
    if (nome.length < 3) throw new BadRequestException('Escreva o nome de quem assinou.');
    return this.anexar(
      login,
      osId,
      pedido.assinatura,
      `${DESCRICAO_DA_ASSINATURA} — ${nome}`,
      CLASSIFICACAO_DO_ARQUIVO.ASSINATURA,
    );
  }

  /** Confere o arquivo e o manda à aba "Arquivos" da OS do técnico. */
  private async anexar(
    login: Login,
    osId: number,
    dataUrl: string,
    descricao: string,
    classificacao: (typeof CLASSIFICACAO_DO_ARQUIVO)[keyof typeof CLASSIFICACAO_DO_ARQUIVO],
  ): Promise<ArquivoDaOs> {
    const { os } = await this.os.contexto(login, osId);
    if (os.status === 'F') throw new BadRequestException('A OS já está finalizada no IXC.');
    const arquivo = lerDataUrl(dataUrl);
    conferirArquivo(arquivo, TIPOS_DE_FOTO, LIMITE_DA_FOTO, 'A imagem entra como JPEG, PNG ou WebP.');
    const campos = montarArquivoNaOs(os.id, descricao, classificacao);
    const assinatura = classificacao === CLASSIFICACAO_DO_ARQUIVO.ASSINATURA;

    const resposta = await this.ixc.upload(
      'su_oss_chamado_arquivos',
      CAMPO_DO_ARQUIVO_DA_OS,
      {
        nome: `os-${os.id}-${assinatura ? 'assinatura-' : ''}${Date.now()}.${extensaoDoTipo(arquivo.tipo)}`,
        tipo: arquivo.tipo,
        conteudo: arquivo.conteudo,
      },
      campos,
    );
    this.logger.log(
      `${login.nome} anexou ${assinatura ? 'a assinatura' : 'uma foto'} na OS ${os.id} no IXC: ` +
        `"${campos.descricao}" (${emMegabytes(arquivo.conteudo.length)}).`,
    );
    return { id: numeroDoIxc(resposta.id), osId: os.id, descricao: campos.descricao, classificacao };
  }

  /**
   * Finaliza a OS: confere o pedido contra o assunto no IXC, guarda, e leva ao
   * IXC. A finalização recusada antes (ou que esperava um item) é refeita com o
   * que veio agora.
   *
   * O celular não manda resposta padrão nem diagnóstico: o fechamento vai sem
   * eles (nenhum assunto ativo tinha resposta padrão de finalização em
   * 26/10/2026), e o assunto que exige diagnóstico se finaliza pelo IXC.
   */
  async finalizar(
    login: Login,
    osId: number,
    pedido: PedidoDeFinalizacao,
  ): Promise<ResultadoDaFinalizacao> {
    const { tecnico, os } = await this.os.contexto(login, osId);
    if (os.status === 'F') throw new BadRequestException('A OS já está finalizada no IXC.');

    const [assunto, existente] = await Promise.all([
      this.doIxc.assunto(os.assuntoId),
      this.prisma.registroDeOs.findUnique({
        where: { osIxcId: os.id },
        include: {
          itens: { select: { tipo: true, situacao: true, createdAt: true }, orderBy: { createdAt: 'asc' } },
          finalizacao: true,
        },
      }),
    ]);
    const jaComecada = existente?.finalizacao ?? null;
    const naSituacao = motivoDaSituacao(jaComecada);
    if (naSituacao) throw new BadRequestException(naSituacao);

    // A análise de risco vem com a OS, e a OS só fecha com ela liberada e nos
    // arquivos do IXC (pedido de 24/11/2026).
    if (osPedeApr(assunto.nome)) {
      const trava = travaDaApr((await this.os.aprsDasOs([os.id])).get(os.id) ?? null);
      if (trava) throw new BadRequestException(trava);
    }

    const agora = new Date();
    const inicioDito = pedido.inicio ? new Date(pedido.inicio) : null;
    const assinadaPor = pedido.assinadaPor?.trim().slice(0, 100) || null;
    const semAssinatura = pedido.semAssinatura?.trim().slice(0, 300) || null;
    const apps = appsDoPedido(pedido.apps);
    const contagem = await this.contarExigidos(os, assunto, existente?.itens ?? [], {
      disseQueAssinou: !!assinadaPor,
      fotoDeApp: apps.some(appPedeFoto),
    });
    const motivo = motivoParaNaoFinalizar({
      status: os.status,
      assunto,
      pedido: { relato: pedido.relato, inicio: inicioDito, assinadaPor, semAssinatura, apps },
      ...contagem,
      abertura: os.abertura,
      agora,
    });
    if (motivo) throw new BadRequestException(motivo);

    // Sem a hora dita, vale a da primeira anotação na OS — o técnico estava lá
    // — e, sem anotação, a do fechamento. O IXC pede um início.
    const primeiraAnotacao = existente?.itens[0]?.createdAt ?? null;
    const inicio = inicioDito ?? (primeiraAnotacao && primeiraAnotacao < agora ? primeiraAnotacao : agora);

    const gps = pedido.gps;
    const dados = {
      situacao: 'PENDENTE' as const,
      tecnicoId: tecnico.funcionarioId,
      tecnicoIxcId: tecnico.ixcId,
      respostaId: null,
      resposta: null,
      diagnosticoId: null,
      diagnostico: null,
      relato: pedido.relato.trim().slice(0, 2000),
      // Com a assinatura nos arquivos da OS, o motivo de não ter havido não vale.
      assinadaPor,
      semAssinatura: assinadaPor ? null : semAssinatura,
      apps: apps as unknown as Prisma.InputJsonValue,
      inicio,
      fim: agora,
      geraComissao: assunto.geraComissao,
      latitude: gps ? new Prisma.Decimal(gps.latitude.toFixed(7)) : null,
      longitude: gps ? new Prisma.Decimal(gps.longitude.toFixed(7)) : null,
      precisao: gps?.precisao !== undefined ? Math.round(gps.precisao) : null,
      gpsEm: gps ? new Date(gps.em) : null,
      erro: null,
      aviso: null,
      registradoPor: login.nome,
    };

    const registro = await this.os.registroDaOs(os);
    if (jaComecada) {
      // Só se refaz a que ainda não foi: a troca condicional é a trava contra
      // o segundo toque, que chegaria com a primeira já em GRAVANDO.
      const { count } = await this.prisma.finalizacaoDeOs.updateMany({
        where: { id: jaComecada.id, situacao: { in: PODE_IR } },
        data: dados,
      });
      if (count === 0) throw new BadRequestException('A finalização desta OS já está indo ao IXC.');
    } else {
      try {
        await this.prisma.finalizacaoDeOs.create({ data: { registroId: registro.id, ...dados } });
      } catch (err) {
        if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
          throw new BadRequestException('A finalização desta OS já está indo ao IXC.');
        }
        throw err;
      }
    }
    this.logger.log(`${login.nome} finalizou a OS ${os.id} pelo celular.`);

    const finalizacao = await this.prisma.finalizacaoDeOs.findUniqueOrThrow({
      where: { registroId: registro.id },
    });
    return this.levar(finalizacao, registro, os, { tecnicoId: tecnico.funcionarioId }, login.nome);
  }

  // -------------------------------------------------------------------------
  // A base
  // -------------------------------------------------------------------------

  /**
   * A base leva ao IXC a finalização que ficou para trás — o item recusado
   * que ela acertou, o sinal que caiu. Vão também os itens pendentes de
   * qualquer técnico, como no "Enviar ao IXC" da base.
   */
  async levarPelaBase(finalizacaoId: string, quem: { nome: string }): Promise<ResultadoDaFinalizacao> {
    const finalizacao = await this.prisma.finalizacaoDeOs.findUnique({
      where: { id: finalizacaoId },
      include: { registro: true },
    });
    if (!finalizacao) throw new NotFoundException('Finalização não encontrada.');
    if (!PODE_IR.includes(finalizacao.situacao)) {
      throw new BadRequestException('Essa finalização não está esperando envio.');
    }
    const os = await this.doIxc.os(finalizacao.registro.osIxcId);
    if (!os) {
      throw new BadRequestException(`A OS ${finalizacao.registro.osIxcId} não foi achada no IXC.`);
    }
    return this.levar(finalizacao, finalizacao.registro, os, {}, quem.nome);
  }

  /**
   * A finalização em "conferir": alguém olhou a OS no IXC e diz se ela fechou.
   * Fechou: vira gravada. Não fechou: volta a poder ir.
   */
  async resolverConferencia(
    finalizacaoId: string,
    fechou: boolean,
    quem: { nome: string },
  ): Promise<FinalizacaoNaTela> {
    const finalizacao = await this.prisma.finalizacaoDeOs.findUnique({ where: { id: finalizacaoId } });
    if (!finalizacao) throw new NotFoundException('Finalização não encontrada.');
    if (finalizacao.situacao !== 'CONFERIR') {
      throw new BadRequestException('Essa finalização não está esperando conferência.');
    }
    const atualizada = await this.prisma.finalizacaoDeOs.update({
      where: { id: finalizacaoId },
      data: fechou
        ? {
            situacao: 'GRAVADO',
            gravadoEm: finalizacao.gravadoEm ?? new Date(),
            aviso: juntar(finalizacao.aviso, `Conferido no IXC por ${quem.nome}: a OS fechou.`),
          }
        : {
            situacao: 'FALHOU',
            aviso: juntar(finalizacao.aviso, `Conferido no IXC por ${quem.nome}: a OS não fechou.`),
          },
      include: COM_TECNICO,
    });
    this.logger.log(
      `${quem.nome} conferiu no IXC a finalização ${finalizacaoId}: ${fechou ? 'fechou' : 'não fechou'}.`,
    );
    return finalizacaoNaTela(atualizada);
  }

  /** A base apaga a finalização que não foi — a OS que se fechou pelo IXC, por exemplo. */
  async descartar(finalizacaoId: string, quem: { nome: string }): Promise<void> {
    const { count } = await this.prisma.finalizacaoDeOs.deleteMany({
      where: { id: finalizacaoId, situacao: { in: PODE_IR } },
    });
    if (count === 0) {
      throw new BadRequestException(
        'Só sai daqui a finalização que não foi ao IXC. A que fechou a OS se desfaz no IXC (reabrindo a OS).',
      );
    }
    this.logger.log(`${quem.nome} descartou a finalização ${finalizacaoId}.`);
  }

  // -------------------------------------------------------------------------
  // Levar ao IXC
  // -------------------------------------------------------------------------

  /**
   * 1. **Os itens primeiro** — o que ficou anotado vai pelo caminho de sempre.
   *    Se algum não estiver no IXC depois disso, a finalização espera (PENDENTE,
   *    com o motivo) e nada se fecha.
   * 2. **Pega a finalização** — PENDENTE/FALHOU → GRAVANDO, por troca
   *    condicional. Quem não pegou devolve o que está lá.
   * 3. **Relê a OS** — já finalizada (pelo atendimento, ou por uma tentativa
   *    que respondeu erro e fechou) não se fecha de novo.
   * 4. **Fecha**, e relê: a OS tem de estar finalizada.
   */
  private async levar(
    finalizacao: FinalizacaoDeOs,
    registro: RegistroDeOs,
    os: OsDoIxc,
    filtro: { tecnicoId?: string },
    quem: string,
  ): Promise<ResultadoDaFinalizacao> {
    await this.esquecerInterrompidas();
    const itens = await this.os.executar(registro, os, filtro, quem);

    const fora = await this.prisma.itemDeOs.findMany({
      where: { registroId: registro.id, situacao: { not: 'GRAVADO' } },
      select: { situacao: true },
    });
    const travada = motivoDosItensTravados(fora);
    if (travada) {
      await this.prisma.finalizacaoDeOs.updateMany({
        where: { id: finalizacao.id, situacao: { in: PODE_IR } },
        data: { situacao: 'PENDENTE', erro: travada },
      });
      return { finalizacao: await this.naTela(finalizacao.id), itens };
    }

    const { count } = await this.prisma.finalizacaoDeOs.updateMany({
      where: { id: finalizacao.id, situacao: { in: PODE_IR } },
      data: { situacao: 'GRAVANDO', tentativas: { increment: 1 }, erro: null },
    });
    if (count === 0) return { finalizacao: await this.naTela(finalizacao.id), itens };

    let enviado = false;
    try {
      const atual = await this.doIxc.os(os.id);
      if (!atual) {
        await this.marcar(finalizacao.id, { situacao: 'FALHOU', erro: `A OS ${os.id} não foi achada no IXC.` });
        return { finalizacao: await this.naTela(finalizacao.id), itens };
      }
      if (atual.status === 'F') {
        await this.marcar(finalizacao.id, {
          situacao: 'GRAVADO',
          gravadoEm: new Date(),
          aviso:
            'A OS já estava finalizada no IXC quando a finalização daqui foi enviada — o relato ' +
            'daqui não entrou nela.',
        });
        return { finalizacao: await this.naTela(finalizacao.id), itens };
      }

      const tecnico = await this.prisma.funcionario.findUnique({
        where: { id: finalizacao.tecnicoId },
        select: { nome: true, apelido: true },
      });
      const corpo = montarFechamento({
        osId: os.id,
        tecnicoIxcId: finalizacao.tecnicoIxcId,
        inicio: finalizacao.inicio,
        fim: finalizacao.fim,
        respostaId: finalizacao.respostaId,
        diagnosticoId: finalizacao.diagnosticoId,
        mensagem: mensagemDoFechamento(
          finalizacao.relato,
          tecnico ? nomeDoTecnico({ tecnico }) : finalizacao.registradoPor,
          { assinadaPor: finalizacao.assinadaPor, semAssinatura: finalizacao.semAssinatura },
          lerAppsDaFinalizacao(finalizacao.apps),
        ),
        geraComissao: finalizacao.geraComissao,
        gps:
          finalizacao.latitude !== null && finalizacao.longitude !== null
            ? {
                latitude: Number(finalizacao.latitude),
                longitude: Number(finalizacao.longitude),
                em: finalizacao.gpsEm ?? finalizacao.fim,
              }
            : null,
      });

      enviado = true;
      try {
        await this.ixc.action('su_oss_chamado_fechar', corpo);
      } catch (err) {
        const motivo = err instanceof Error ? err.message : String(err);
        const relida = await this.doIxc.os(os.id).catch(() => undefined);
        if (relida?.status === 'F') {
          this.logger.warn(`OS ${os.id}: o IXC respondeu erro ao fechar (${motivo}), mas a OS fechou.`);
          await this.marcar(finalizacao.id, {
            situacao: 'GRAVADO',
            gravadoEm: new Date(),
            aviso: `O IXC respondeu erro (${motivo}), mas relida a OS está finalizada.`,
          });
        } else if (relida) {
          await this.marcar(finalizacao.id, { situacao: 'FALHOU', erro: motivo });
        } else {
          await this.marcar(finalizacao.id, {
            situacao: 'CONFERIR',
            erro:
              `${motivo} — e relendo o IXC não deu para saber se a OS fechou. ` +
              'Confira lá antes de repetir.',
          });
        }
        return { finalizacao: await this.naTela(finalizacao.id), itens };
      }

      const relida = await this.doIxc.os(os.id).catch(() => null);
      const aviso = !relida
        ? 'O IXC aceitou o fechamento, mas a releitura da OS falhou. Confira no IXC se ela fechou.'
        : relida.status !== 'F'
          ? `O IXC aceitou o fechamento, mas relida a OS está "${STATUS_DA_OS[relida.status] ?? relida.status}". ` +
            'Confira no IXC.'
          : null;
      if (aviso) this.logger.warn(`OS ${os.id}: ${aviso}`);
      await this.marcar(finalizacao.id, { situacao: 'GRAVADO', gravadoEm: new Date(), aviso });
      this.logger.log(`${quem} fechou a OS ${os.id} no IXC.`);
    } catch (err) {
      const motivo = err instanceof Error ? err.message : String(err);
      this.logger.error(`OS ${os.id}: a finalização parou no meio (${motivo}).`);
      // Não chegou ao IXC: pode ir de novo. Chegou: alguém confere.
      await this.prisma.finalizacaoDeOs.updateMany({
        where: { id: finalizacao.id, situacao: 'GRAVANDO' },
        data: enviado
          ? { situacao: 'CONFERIR', erro: `A finalização parou no meio (${motivo}). Confira no IXC.` }
          : { situacao: 'FALHOU', erro: `Não foi ao IXC: ${motivo}` },
      });
      throw err;
    }
    return { finalizacao: await this.naTela(finalizacao.id), itens };
  }

  /**
   * O que a OS tem do que o assunto exige: no IXC, e anotado para ir antes do
   * fechamento. As fotos, a assinatura e as fotos dos apps, só no IXC — elas
   * vão para lá no toque de anexar. Só lê o IXC quando o assunto exige alguma
   * coisa (ou quando o técnico diz que o cliente assinou, ou dá uma resposta de
   * app que pede foto, para conferir).
   */
  private async contarExigidos(
    os: OsDoIxc,
    assunto: AssuntoDoIxc,
    itens: Array<{ tipo: string; situacao: SituacaoItemDeOs }>,
    disse: { disseQueAssinou: boolean; fotoDeApp: boolean },
  ): Promise<{
    aparelhos: number;
    produtos: number;
    fotos: number;
    fotosDosApps: Set<CodigoDoApp>;
    assinaturaNaOs: boolean;
  }> {
    const aindaVao = (tipo: string) =>
      itens.filter((i) => i.tipo === tipo && PODE_IR.includes(i.situacao)).length;
    const lerArquivos =
      assunto.fotosExigidas > 0 || assunto.assinaturaObrigatoria || disse.disseQueAssinou || disse.fotoDeApp;
    const [aparelhos, produtos, arquivos] = await Promise.all([
      assunto.aparelhosExigidos > 0 ? this.doIxc.comodatosDaOs(os.id).then((l) => l.length) : 0,
      assunto.produtosExigidos > 0 ? this.doIxc.materiaisDaOs(os.id).then((l) => l.length) : 0,
      lerArquivos ? this.doIxc.arquivosDaOs(os.id) : [],
    ]);
    return {
      aparelhos: aparelhos + aindaVao('INSTALADO'),
      produtos: produtos + aindaVao('MATERIAL'),
      // O PDF da APR e as fotos dos apps também estão nos arquivos, e não são foto do serviço.
      fotos: arquivos.filter((a) => !ehAssinatura(a) && !ehAprDaOs(a) && !appDaFoto(a)).length,
      fotosDosApps: new Set(arquivos.map(appDaFoto).filter((a): a is CodigoDoApp => a !== null)),
      assinaturaNaOs: arquivos.some(ehAssinatura),
    };
  }

  /** Finalização esquecida em GRAVANDO (a API caiu no meio) vai para conferência. */
  private async esquecerInterrompidas(): Promise<void> {
    const { count } = await this.prisma.finalizacaoDeOs.updateMany({
      where: { situacao: 'GRAVANDO', updatedAt: { lt: new Date(Date.now() - GRAVANDO_ESQUECIDO_MS) } },
      data: {
        situacao: 'CONFERIR',
        erro: 'A finalização foi interrompida no meio. Confira no IXC se a OS fechou.',
      },
    });
    if (count > 0) this.logger.warn(`${count} finalização(ões) de OS presas em "gravando" foram para conferência.`);
  }

  private async marcar(id: string, data: Prisma.FinalizacaoDeOsUpdateInput): Promise<void> {
    await this.prisma.finalizacaoDeOs.update({ where: { id }, data });
  }

  private async naTela(id: string): Promise<FinalizacaoNaTela> {
    return finalizacaoNaTela(
      await this.prisma.finalizacaoDeOs.findUniqueOrThrow({ where: { id }, include: COM_TECNICO }),
    );
  }
}

/**
 * Os apps como o celular mandou, limpos: só os conhecidos, um de cada, e o
 * motivo só no que não foi instalado. O que falta, a regra (`motivoDosApps`)
 * cobra com o nome do app.
 */
function appsDoPedido(pedido: PedidoDeFinalizacao['apps']): AppNaFinalizacao[] {
  const apps: AppNaFinalizacao[] = [];
  for (const a of pedido ?? []) {
    if (!ehCodigoDeApp(a.app) || apps.some((x) => x.app === a.app)) continue;
    apps.push({
      app: a.app,
      instalado: a.instalado === true,
      motivo: a.instalado === true ? null : a.motivo?.trim().slice(0, 300) || null,
    });
  }
  return apps;
}

/** A finalização que já foi (ou está indo) não se refaz pelo celular. */
function motivoDaSituacao(f: { situacao: SituacaoItemDeOs } | null): string | null {
  if (!f) return null;
  if (f.situacao === 'GRAVADO') return 'Esta OS já foi finalizada por aqui.';
  if (f.situacao === 'GRAVANDO') return 'A finalização desta OS está indo ao IXC agora.';
  if (f.situacao === 'CONFERIR') {
    return 'A finalização desta OS está esperando a base conferir no IXC se ela fechou.';
  }
  return null;
}

/** Junta avisos sem repetir e sem "null" no meio. */
function juntar(...partes: Array<string | null | undefined>): string | null {
  const vistas = [...new Set(partes.map((p) => (p ?? '').trim()).filter(Boolean))];
  return vistas.length ? vistas.join(' · ').slice(0, 1000) : null;
}
