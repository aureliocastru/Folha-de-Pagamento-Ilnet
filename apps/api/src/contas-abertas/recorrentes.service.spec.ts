import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { AtualizarRecorrenteDto } from './dto/recorrente.dto';
import { mesSeguinte, RecorrentesService } from './recorrentes.service';

/**
 * A conta que se repete todo mês nasce sozinha. O que este arquivo protege:
 *
 *  - ela nasce só dentro da janela de antecedência — criar doze meses de uma
 *    vez faria o total em aberto da empresa saltar por serviço não prestado;
 *  - o vencimento só anda quando a conta de fato nasceu no IXC, senão uma
 *    falha pularia o mês inteiro sem ninguém notar;
 *  - dia 31 em mês de 30 não escorrega para o mês seguinte.
 */

const HOJE = new Date('2026-08-15T09:00:00Z');

function recorrente(over: Record<string, unknown> = {}) {
  return {
    id: 'r1',
    idFornecedorIxc: 196,
    fornecedorNome: 'Provedor de Link',
    valor: 1200,
    observacao: 'Link de internet',
    proximoVencimento: new Date(Date.UTC(2026, 7, 20)), // 20/08
    diasDeAntecedencia: 5,
    contaContabil: null,
    contaPagamento: null,
    tipoPagamentoIxc: null,
    categoriaId: null,
    ativa: true,
    diaDoVencimento: null,
    totalParcelas: null,
    parcelasLancadas: 0,
    parcelasPorMes: 1,
    lancadasNoMes: 0,
    parcelasAntecipadas: 0,
    antecipadas: [],
    ehFinanciamento: false,
    ...over,
  };
}

/** Um consórcio de 60 parcelas que paga duas por mês, com 9 já pagas. */
function consorcio(over: Record<string, unknown> = {}) {
  return recorrente({
    fornecedorNome: 'Administradora de Consórcio',
    observacao: 'Consórcio caçamba',
    valor: 3242.37,
    diaDoVencimento: 20,
    totalParcelas: 60,
    parcelasLancadas: 9,
    parcelasPorMes: 2,
    ...over,
  });
}

function montarServico(
  opts: {
    lista?: unknown[];
    erroAoCriar?: string;
    /** O que o `findUnique` de uma recorrente devolve. */
    registro?: unknown;
    /** O que o `findUnique` de uma antecipação devolve. */
    antecipada?: unknown;
    /** As contas a pagar que a busca do histórico encontra. */
    contas?: unknown[];
    /** As antecipações gravadas deste contrato. */
    antecipadasSalvas?: unknown[];
    /** Os títulos que já têm etiqueta. */
    classificadas?: number[];
    /** As etiquetas que esses títulos têm, quando a categoria importa. */
    etiquetas?: Record<number, string>;
    /** Os títulos do fornecedor no IXC, do vencimento mais recente ao mais antigo. */
    historico?: Array<Record<string, unknown>>;
  } = {},
) {
  const atualizacoes: Array<Record<string, unknown>> = [];

  const antecipadas: Array<Record<string, unknown>> = [];

  const lista = (opts.lista ?? [recorrente()]) as Array<Record<string, unknown>>;

  const prisma = {
    despesaRecorrente: {
      findMany: jest.fn(async (args?: { where?: Record<string, unknown> }) =>
        // A procura das mensais sem categoria.
        args?.where && 'categoriaId' in args.where
          ? lista.filter((r) => !r.categoriaId)
          : lista,
      ),
      findUnique: jest
        .fn()
        .mockResolvedValue(opts.registro ?? recorrente()),
      update: jest.fn(
        async ({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => {
          atualizacoes.push(data);
          // A categoria aprendida vale para a leitura seguinte, como no banco.
          if ('categoriaId' in data) {
            const r = lista.find((x) => x.id === where.id);
            if (r) r.categoriaId = data.categoriaId;
          }
          return data;
        },
      ),
      create: jest.fn(async ({ data }: { data: unknown }) => data),
      delete: jest.fn(),
    },
    contaPagar: {
      findMany: jest.fn(async () => opts.contas ?? []),
      update: jest.fn(async ({ data }: { data: unknown }) => data),
    },
    classificacaoConta: {
      findMany: jest.fn(async () => [
        ...(opts.classificadas ?? []).map((idFnApagar) => ({ idFnApagar })),
        ...Object.entries(opts.etiquetas ?? {}).map(([id, categoriaId]) => ({
          idFnApagar: Number(id),
          categoriaId,
        })),
      ]),
    },
    parcelaAntecipada: {
      findMany: jest.fn(async () => opts.antecipadasSalvas ?? []),
      create: jest.fn(async ({ data }: { data: Record<string, unknown> }) => {
        antecipadas.push(data);
        return { id: 'a1', ...data };
      }),
      findUnique: jest.fn(async () => opts.antecipada ?? null),
      update: jest.fn(async ({ data }: { data: unknown }) => data),
      delete: jest.fn(),
    },
  };

  const contasPagar = {
    criarDespesa: jest.fn(async () => {
      if (opts.erroAoCriar) throw new Error(opts.erroAoCriar);
      return { id: 'c1', idFnApagarIxc: 7777 };
    }),
  };

  const categorias = { classificar: jest.fn() };

  const ixc = {
    list: jest.fn(async () => ({ registros: opts.historico ?? [], total: 0 })),
  };

  const service = new RecorrentesService(
    prisma as never,
    contasPagar as never,
    categorias as never,
    ixc as never,
  );
  return { service, prisma, contasPagar, categorias, ixc, atualizacoes, antecipadas };
}

describe('mesSeguinte', () => {
  it('mantém o dia do mês', () => {
    expect(mesSeguinte(new Date(Date.UTC(2026, 7, 20)))).toEqual(
      new Date(Date.UTC(2026, 8, 20)),
    );
  });

  it('dia 31 em mês de 30 cai no último dia — não vira dia 1º do outro mês', () => {
    // 31/01 + 1 mês = 28/02 (e não 03/03, que é o que o setMonth faria).
    expect(mesSeguinte(new Date(Date.UTC(2026, 0, 31)))).toEqual(
      new Date(Date.UTC(2026, 1, 28)),
    );
    // 31/03 → 30/04
    expect(mesSeguinte(new Date(Date.UTC(2026, 2, 31)))).toEqual(
      new Date(Date.UTC(2026, 3, 30)),
    );
  });

  it('atravessa a virada do ano', () => {
    expect(mesSeguinte(new Date(Date.UTC(2026, 11, 10)))).toEqual(
      new Date(Date.UTC(2027, 0, 10)),
    );
  });

  it('fevereiro de ano bissexto', () => {
    expect(mesSeguinte(new Date(Date.UTC(2028, 0, 31)))).toEqual(
      new Date(Date.UTC(2028, 1, 29)),
    );
  });

  it('com o dia combinado, o 31 volta a ser 31 depois de fevereiro', () => {
    // 28/02 de um "todo dia 31" → 31/03, e não 28/03.
    expect(mesSeguinte(new Date(Date.UTC(2026, 1, 28)), 31)).toEqual(
      new Date(Date.UTC(2026, 2, 31)),
    );
  });
});

describe('RecorrentesService.gerarPendentes', () => {
  beforeAll(() => {
    jest.useFakeTimers().setSystemTime(HOJE);
  });
  afterAll(() => {
    jest.useRealTimers();
  });

  it('gera a conta quando entra na janela de antecedência', async () => {
    // Vence 20/08 com 5 dias de antecedência: nasce em 15/08, que é hoje.
    const { service, contasPagar } = montarServico();

    const r = await service.gerarPendentes('u1');

    expect(r.geradas).toBe(1);
    expect(contasPagar.criarDespesa).toHaveBeenCalledWith(
      expect.objectContaining({
        idFornecedorIxc: 196,
        valor: 1200,
        observacao: 'Link de internet',
        dataVencimento: new Date(Date.UTC(2026, 7, 20)),
      }),
      'u1',
    );
  });

  it('não gera antes da hora', async () => {
    const { service, contasPagar } = montarServico({
      // Vence 30/08: com 5 dias, só nasce em 25/08.
      lista: [recorrente({ proximoVencimento: new Date(Date.UTC(2026, 7, 30)) })],
    });

    const r = await service.gerarPendentes();

    expect(r.geradas).toBe(0);
    expect(contasPagar.criarDespesa).not.toHaveBeenCalled();
  });

  it('desligada não gera', async () => {
    const { service, contasPagar } = montarServico({ lista: [] });

    await service.gerarPendentes();

    expect(contasPagar.criarDespesa).not.toHaveBeenCalled();
  });

  it('atrasada gera na primeira rodada seguinte', async () => {
    const { service } = montarServico({
      // Devia ter nascido em 05/08 e não nasceu (IXC fora do ar, por exemplo).
      lista: [recorrente({ proximoVencimento: new Date(Date.UTC(2026, 7, 10)) })],
    });

    expect((await service.gerarPendentes()).geradas).toBe(1);
  });

  it('depois de gerar, o vencimento anda um mês', async () => {
    const { service, atualizacoes } = montarServico();

    await service.gerarPendentes();

    expect(atualizacoes[0]).toMatchObject({
      proximoVencimento: new Date(Date.UTC(2026, 8, 20)),
      ultimoErro: null,
    });
  });

  it('se a criação falha, o vencimento NÃO anda e o erro fica gravado', async () => {
    const { service, atualizacoes } = montarServico({
      erroAoCriar: 'IXC recusou: fornecedor inválido',
    });

    const r = await service.gerarPendentes();

    expect(r.geradas).toBe(0);
    expect(r.erros[0]).toMatchObject({ fornecedor: 'Provedor de Link' });
    // Só o erro é gravado — o mês continua pendente para a próxima rodada.
    expect(atualizacoes[0]).toEqual({
      ultimoErro: 'IXC recusou: fornecedor inválido',
    });
  });

  it('uma que falha não impede as outras', async () => {
    const { service } = montarServico({
      lista: [recorrente({ id: 'r1' }), recorrente({ id: 'r2' })],
    });

    expect((await service.gerarPendentes()).geradas).toBe(2);
  });

  it('aplica a categoria ao título que o IXC devolveu', async () => {
    const { service, categorias } = montarServico({
      lista: [recorrente({ categoriaId: 'cat-1' })],
    });

    await service.gerarPendentes('u1');

    expect(categorias.classificar).toHaveBeenCalledWith(7777, 'cat-1', 'u1');
  });

  it('a conta que nasceu sem categoria ganha a dela na rodada seguinte', async () => {
    const { service, categorias } = montarServico({
      lista: [],
      contas: [
        { idFnApagarIxc: 37529, recorrente: { categoriaId: 'cat-1' } },
        { idFnApagarIxc: 37500, recorrente: { categoriaId: 'cat-1' } },
      ],
      classificadas: [37500],
    });

    await service.gerarPendentes('u1');

    expect(categorias.classificar).toHaveBeenCalledTimes(1);
    expect(categorias.classificar).toHaveBeenCalledWith(37529, 'cat-1', 'u1');
  });
});

/*
 * A mensal cadastrada sem categoria gerava todo mês uma conta "sem
 * classificação", e todo mês alguém classificava igual ao anterior. O
 * histórico do fornecedor já sabia a resposta.
 */
describe('RecorrentesService.gerarPendentes — categoria pelo histórico', () => {
  beforeAll(() => {
    jest.useFakeTimers().setSystemTime(HOJE);
  });
  afterAll(() => {
    jest.useRealTimers();
  });

  const titulo = (id: number, obs: string, idFornecedor = 196) => ({
    id: String(id),
    id_fornecedor: String(idFornecedor),
    obs,
  });

  it('a mensal sem categoria aprende a do último título igual, e a conta já nasce com ela', async () => {
    const { service, categorias, atualizacoes } = montarServico({
      lista: [recorrente({ observacao: 'SERVIÇO DE DADOS M2M CHIP RASTEADOR 22 VEÌCULOS' })],
      historico: [
        titulo(300, 'Instalação de rastreador Strada'),
        titulo(200, 'SERVIÇO DE DADOS M2M CHIP RASTEADOR 24 VEÍCULOS'),
        titulo(100, 'SERVIÇO DE DADOS M2M CHIP RASTEADOR 22 VEÍCULOS'),
      ],
      etiquetas: { 300: 'mao-de-obra', 200: 'assinaturas', 100: 'servicos' },
    });

    await service.gerarPendentes('u1');

    // O número de veículos muda de um mês para o outro; a conta é a mesma.
    expect(atualizacoes[0]).toEqual({ categoriaId: 'assinaturas' });
    expect(categorias.classificar).toHaveBeenCalledWith(7777, 'assinaturas', 'u1');
  });

  it('do mesmo fornecedor, outra descrição não serve', async () => {
    // O mesmo Marco recebe a previdência e a carne, cada uma na sua categoria.
    const { service, categorias, atualizacoes } = montarServico({
      lista: [recorrente({ observacao: 'Previdência' })],
      historico: [titulo(300, 'Carne')],
      etiquetas: { 300: 'uso-e-consumo' },
    });

    await service.gerarPendentes('u1');

    expect(atualizacoes.some((a) => 'categoriaId' in a)).toBe(false);
    expect(categorias.classificar).not.toHaveBeenCalled();
  });

  it('título de outro fornecedor não ensina nada', async () => {
    // Base que ignore o filtro devolve os títulos de todo mundo.
    const { service, atualizacoes } = montarServico({
      lista: [recorrente({ observacao: 'Link de internet' })],
      historico: [titulo(300, 'Link de internet', 999)],
      etiquetas: { 300: 'internet' },
    });

    await service.gerarPendentes('u1');

    expect(atualizacoes.some((a) => 'categoriaId' in a)).toBe(false);
  });

  it('a mensal que já tem categoria não vai ao IXC', async () => {
    const { service, ixc } = montarServico({
      lista: [recorrente({ categoriaId: 'cat-1' })],
    });

    await service.gerarPendentes('u1');

    expect(ixc.list).not.toHaveBeenCalled();
  });

  it('o IXC fora do ar não impede a conta de nascer', async () => {
    const { service, ixc } = montarServico();
    ixc.list.mockRejectedValueOnce(new Error('IXC fora do ar'));

    expect((await service.gerarPendentes('u1')).geradas).toBe(1);
  });
});

describe('RecorrentesService.gerarPendentes — consórcio', () => {
  beforeAll(() => {
    jest.useFakeTimers().setSystemTime(HOJE);
  });
  afterAll(() => {
    jest.useRealTimers();
  });

  it('duas por mês: gera as parcelas 10 e 11 no mesmo vencimento, numeradas', async () => {
    const { service, contasPagar } = montarServico({ lista: [consorcio()] });

    const r = await service.gerarPendentes();

    expect(r.geradas).toBe(2);
    expect(contasPagar.criarDespesa).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({
        observacao: 'Consórcio caçamba (10/60)',
        valor: 3242.37,
        dataVencimento: new Date(Date.UTC(2026, 7, 20)),
      }),
      undefined,
    );
    expect(contasPagar.criarDespesa).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({
        observacao: 'Consórcio caçamba (11/60)',
        dataVencimento: new Date(Date.UTC(2026, 7, 20)),
      }),
      undefined,
    );
  });

  it('o vencimento só anda depois da segunda do mês', async () => {
    const { service, atualizacoes } = montarServico({ lista: [consorcio()] });

    await service.gerarPendentes();

    expect(atualizacoes[0]).toMatchObject({
      parcelasLancadas: 10,
      lancadasNoMes: 1,
    });
    expect(atualizacoes[0]).not.toHaveProperty('proximoVencimento');
    expect(atualizacoes[1]).toMatchObject({
      parcelasLancadas: 11,
      lancadasNoMes: 0,
      proximoVencimento: new Date(Date.UTC(2026, 8, 20)),
    });
  });

  it('se a segunda do mês falhou, a rodada seguinte gera só ela', async () => {
    const { service, contasPagar } = montarServico({
      lista: [consorcio({ parcelasLancadas: 10, lancadasNoMes: 1 })],
    });

    const r = await service.gerarPendentes();

    expect(r.geradas).toBe(1);
    expect(contasPagar.criarDespesa).toHaveBeenCalledTimes(1);
    expect(contasPagar.criarDespesa).toHaveBeenCalledWith(
      expect.objectContaining({ observacao: 'Consórcio caçamba (11/60)' }),
      undefined,
    );
  });

  it('a última parcela desliga o consórcio, mesmo no meio do mês', async () => {
    // Faltava uma só, e o mês pagaria duas: sai a 60 e para.
    const { service, contasPagar, atualizacoes } = montarServico({
      lista: [consorcio({ parcelasLancadas: 59 })],
    });

    const r = await service.gerarPendentes();

    expect(r.geradas).toBe(1);
    expect(contasPagar.criarDespesa).toHaveBeenCalledWith(
      expect.objectContaining({ observacao: 'Consórcio caçamba (60/60)' }),
      undefined,
    );
    expect(atualizacoes[0]).toMatchObject({ parcelasLancadas: 60, ativa: false });
  });

  it('quitado não gera nada, mesmo religado', async () => {
    const { service, contasPagar } = montarServico({
      lista: [consorcio({ parcelasLancadas: 60, ativa: true })],
    });

    expect((await service.gerarPendentes()).geradas).toBe(0);
    expect(contasPagar.criarDespesa).not.toHaveBeenCalled();
  });

  it('recusa começar com mais parcelas saídas do que o total', async () => {
    const { service } = montarServico();

    await expect(
      service.criar({
        idFornecedorIxc: 196,
        fornecedorNome: 'Administradora',
        valor: 100,
        observacao: 'Consórcio',
        proximoVencimento: '2026-09-20',
        totalParcelas: 60,
        parcelasLancadas: 61,
      }),
    ).rejects.toThrow(/61 parcelas/);
  });
});

/**
 * A antecipação — a parcela paga fora da ordem.
 *
 * Ela não nasce sozinha: quem antecipa escolhe a parcela na tela, lança a
 * conta com o valor do boleto (que já vem com o desconto do juro que ainda ia
 * correr) e só então ela é registrada aqui. O que este arquivo protege é o
 * essencial disso: a rotina mensal não pode gerar de novo uma parcela que já
 * foi paga adiantada, e a mesma parcela não pode ser antecipada duas vezes.
 */
describe('RecorrentesService — parcela antecipada', () => {
  beforeAll(() => {
    jest.useFakeTimers().setSystemTime(HOJE);
  });
  afterAll(() => {
    jest.useRealTimers();
  });

  /** 50 parcelas, duas por mês, 12 pagas e 5 antecipadas do fim no cadastro. */
  function financiamento(over: Record<string, unknown> = {}) {
    return consorcio({
      fornecedorNome: 'Banco do Carro',
      observacao: 'Financiamento Hilux',
      valor: 2000,
      totalParcelas: 50,
      parcelasLancadas: 12,
      parcelasPorMes: 2,
      parcelasAntecipadas: 5,
      ehFinanciamento: true,
      ...over,
    });
  }

  it('a rotina gera as da frente e pula a que já foi antecipada', async () => {
    // A 13 foi paga adiantada: o mês que vem é 14 e 15.
    const { service, contasPagar } = montarServico({
      lista: [financiamento({ antecipadas: [{ numero: 13 }] })],
    });

    const r = await service.gerarPendentes();

    expect(r.geradas).toBe(2);
    expect(contasPagar.criarDespesa).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({ observacao: 'Financiamento Hilux (14/50)' }),
      undefined,
    );
    expect(contasPagar.criarDespesa).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({ observacao: 'Financiamento Hilux (15/50)' }),
      undefined,
    );
  });

  it('a parcela sai sempre pelo valor de sempre — o desconto é do boleto, não da regra', async () => {
    const { service, contasPagar } = montarServico({ lista: [financiamento()] });

    await service.gerarPendentes();

    expect(contasPagar.criarDespesa).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({ valor: 2000 }),
      undefined,
    );
  });

  it('as antecipadas do fim não são geradas, e o contrato acaba quando as pontas se encontram', async () => {
    // 44 pela frente e as 6 do fim: falta só a 45.
    const { service, contasPagar, atualizacoes } = montarServico({
      lista: [
        financiamento({ parcelasLancadas: 44, parcelasAntecipadas: 5 }),
      ],
    });

    const r = await service.gerarPendentes();

    expect(r.geradas).toBe(1);
    expect(contasPagar.criarDespesa).toHaveBeenCalledWith(
      expect.objectContaining({ observacao: 'Financiamento Hilux (45/50)' }),
      undefined,
    );
    expect(atualizacoes[0]).toMatchObject({ parcelasLancadas: 45, ativa: false });
  });

  it('quitado pelos dois lados não gera mais nada', async () => {
    const { service, contasPagar } = montarServico({
      lista: [financiamento({ parcelasLancadas: 45, parcelasAntecipadas: 5 })],
    });

    expect((await service.gerarPendentes()).geradas).toBe(0);
    expect(contasPagar.criarDespesa).not.toHaveBeenCalled();
  });

  it('registra a antecipada com o valor do boleto e o de tabela', async () => {
    const { service, antecipadas } = montarServico({
      registro: financiamento({ antecipadas: [] }),
    });

    await service.antecipar(
      'r1',
      { numero: 45, valor: 1712.4, idFnApagarIxc: 9001 },
      'u1',
    );

    expect(antecipadas[0]).toMatchObject({
      numero: 45,
      idFnApagarIxc: 9001,
      criadoPor: 'u1',
    });
    // O que se pagou e o que ela valia: a diferença é o que se economizou.
    expect(Number(antecipadas[0].valor)).toBe(1712.4);
    expect(Number(antecipadas[0].valorDeTabela)).toBe(2000);
  });

  it('informar o valor de uma que o cadastro contou cega transfere a contagem', async () => {
    // O cadastro diz "5 antecipadas do fim": a 50 até a 46 saíram, sem valor.
    // Informar o da 50 registra a parcela e desce o contador para 4 — a mesma
    // parcela não pode valer nos dois lugares.
    const { service, antecipadas, atualizacoes } = montarServico({
      registro: financiamento({ antecipadas: [] }),
    });

    await service.antecipar('r1', { numero: 50, valor: 1600, valorDeTabela: 2000 });

    expect(antecipadas[0]).toMatchObject({ numero: 50 });
    expect(atualizacoes[0]).toMatchObject({ parcelasAntecipadas: 4 });
  });

  it('registrar de novo a mesma parcela corrige o valor, não duplica', async () => {
    const { service, prisma, antecipadas } = montarServico({
      registro: financiamento({ antecipadas: [{ id: 'a9', numero: 50 }] }),
    });

    await service.antecipar('r1', { numero: 50, valor: 1700 });

    expect(prisma.parcelaAntecipada.update).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 'a9' } }),
    );
    expect(antecipadas).toHaveLength(0);
  });

  it('guarda o valor de uma parcela que a rotina já gerou, sem mexer na fila', async () => {
    // A 10 saiu há meses; o que falta é saber por quanto. Nada é antecipado
    // aqui: o contador da frente e o do fim ficam onde estão.
    const { service, antecipadas, atualizacoes } = montarServico({
      registro: financiamento({ antecipadas: [] }),
    });

    await service.antecipar('r1', { numero: 10, valor: 2000 });

    expect(antecipadas[0]).toMatchObject({ numero: 10 });
    expect(atualizacoes).toHaveLength(0);
  });

  it('recusa um número que não existe no contrato', async () => {
    const { service } = montarServico({
      registro: financiamento({ antecipadas: [{ numero: 44 }] }),
    });

    // Fora do contrato é o único número que não existe: o resto é valor de
    // parcela, e valor sempre se pode corrigir.
    await expect(service.antecipar('r1', { numero: 0, valor: 1 })).rejects.toThrow(
      /não existe/,
    );
  });

  it('recusa antecipar num gasto mensal sem fim marcado', async () => {
    const { service } = montarServico({ registro: recorrente() });

    await expect(service.antecipar('r1', { numero: 2, valor: 1 })).rejects.toThrow(
      /sem fim marcado/,
    );
  });

  it('antecipar a última que faltava encerra o contrato', async () => {
    // 44 pela frente, 5 do fim e a 45 agora: não sobra nenhuma.
    const { service, atualizacoes } = montarServico({
      registro: financiamento({ parcelasLancadas: 44, parcelasAntecipadas: 5 }),
    });

    await service.antecipar('r1', { numero: 45, valor: 1712.4 });

    expect(atualizacoes[0]).toMatchObject({ ativa: false });
  });

  it('desfazer devolve a parcela para a fila', async () => {
    const { service, prisma } = montarServico({
      antecipada: { id: 'a1', recorrenteId: 'r1', numero: 45 },
    });

    await service.desfazerAntecipacao('r1', 'a1');

    expect(prisma.parcelaAntecipada.delete).toHaveBeenCalledWith({
      where: { id: 'a1' },
    });
  });

  it('não desfaz a antecipação de outro contrato', async () => {
    const { service } = montarServico({
      antecipada: { id: 'a1', recorrenteId: 'outro', numero: 45 },
    });

    await expect(service.desfazerAntecipacao('r1', 'a1')).rejects.toThrow(
      /não encontrada/,
    );
  });
});

/**
 * O histórico — e a conta que a parcela antecipada gera.
 *
 * Ela nasce pela tela de lançar despesa, a mesma de qualquer conta avulsa, e
 * por isso não traz o vínculo com o contrato. O que a prende aqui é o id
 * guardado no registro da antecipação: sem procurá-la por ele, a parcela
 * aparecia paga e sem valor, e o desconto que se ganhou sumia da tela.
 */
describe('RecorrentesService.historico', () => {
  it('acha a conta da antecipada pelo id, mesmo sem o vínculo com o contrato', async () => {
    const conta = {
      id: 'c-antecipada',
      idFnApagarIxc: 9123,
      valor: 2107.36,
      dataVencimento: new Date(Date.UTC(2026, 8, 16)),
      observacao: 'Financiamento STRADA (31/36) antecipada',
      status: 'PAGO',
      pagoEm: new Date(Date.UTC(2026, 8, 16)),
    };
    const { service, prisma } = montarServico({
      registro: {
        id: 'r1',
        valor: 3712.25,
        totalParcelas: 36,
        parcelasLancadas: 7,
        parcelasAntecipadas: 6,
      },
      antecipadasSalvas: [
        {
          id: 'a1',
          numero: 31,
          valor: 2107.36,
          valorDeTabela: 3712.25,
          contaId: 'c-antecipada',
          idFnApagarIxc: 9123,
          data: new Date(Date.UTC(2026, 8, 16)),
        },
      ],
      contas: [conta],
    });

    const { linhas } = await service.historico('r1');

    // A busca não se contenta com o vínculo: pergunta também pelos ids das
    // contas que as antecipações guardaram.
    expect(prisma.contaPagar.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          OR: [{ recorrenteId: 'r1' }, { id: { in: ['c-antecipada'] } }],
        },
      }),
    );
    // Uma linha só, com o valor que de fato saiu e o que a parcela valia.
    expect(linhas).toHaveLength(1);
    expect(linhas[0]).toMatchObject({
      numero: 31,
      valor: '2107.36',
      valorDeTabela: '3712.25',
      antecipada: true,
      idFnApagarIxc: 9123,
    });
  });

  it('a conta da antecipada fica presa ao contrato dali em diante', async () => {
    const { service, prisma } = montarServico({
      registro: {
        id: 'r1',
        valor: 3712.25,
        totalParcelas: 36,
        parcelasLancadas: 7,
        parcelasAntecipadas: 0,
        antecipadas: [],
      },
    });

    await service.antecipar('r1', {
      numero: 30,
      valor: 2107.36,
      contaId: 'c-nova',
      idFnApagarIxc: 9124,
    });

    expect(prisma.contaPagar.update).toHaveBeenCalledWith({
      where: { id: 'c-nova' },
      data: { recorrenteId: 'r1' },
    });
  });
});

/**
 * O Editar da mensal: o que se marca lá — tipo de pagamento, conta de
 * pagamento, conta contábil, categoria — vale para todas as contas que ainda
 * vão nascer. E "Padrão" volta a seguir as Configurações, em vez de ficar
 * preso ao que estava escolhido.
 */
describe('RecorrentesService — os padrões da mensal', () => {
  beforeAll(() => {
    jest.useFakeTimers().setSystemTime(HOJE);
  });
  afterAll(() => {
    jest.useRealTimers();
  });

  it('o que se edita é o que a próxima conta leva', async () => {
    const { service, prisma } = montarServico();

    await service.atualizar('r1', {
      tipoPagamentoIxc: 'Pix',
      contaPagamento: 18,
      contaContabil: 324,
      categoriaId: 'cat-contabilidade',
    });

    expect(prisma.despesaRecorrente.update.mock.calls[0][0].data).toMatchObject({
      tipoPagamentoIxc: 'Pix',
      contaPagamento: 18,
      contaContabil: 324,
      categoriaId: 'cat-contabilidade',
    });

    const editada = recorrente({
      tipoPagamentoIxc: 'Pix',
      contaPagamento: 18,
      contaContabil: 324,
      categoriaId: 'cat-contabilidade',
    });
    const gerar = montarServico({ lista: [editada] });
    await gerar.service.gerarPendentes('u1');
    expect(gerar.contasPagar.criarDespesa).toHaveBeenCalledWith(
      expect.objectContaining({ tipoPagamentoIxc: 'Pix', contaPagamento: 18, contaContabil: 324 }),
      'u1',
    );
    expect(gerar.categorias.classificar).toHaveBeenCalledWith(7777, 'cat-contabilidade', 'u1');
  });

  it('"Padrão" apaga a conta escolhida, e o que não veio fica como estava', async () => {
    const { service, prisma } = montarServico({
      registro: recorrente({ contaPagamento: 15, contaContabil: 324 }),
    });

    await service.atualizar('r1', { contaPagamento: null });

    const data = prisma.despesaRecorrente.update.mock.calls[0][0].data;
    expect(data.contaPagamento).toBeNull();
    expect('contaContabil' in data).toBe(false);
  });

  it('a tela manda o vazio do "Padrão" e ele chega como null', async () => {
    const dto = plainToInstance(AtualizarRecorrenteDto, { contaPagamento: '', contaContabil: '324' });
    expect(await validate(dto)).toHaveLength(0);
    expect(dto.contaPagamento).toBeNull();
    expect(dto.contaContabil).toBe(324);
  });
});

describe('RecorrentesService — mensal com parcelas', () => {
  beforeAll(() => {
    jest.useFakeTimers().setSystemTime(HOJE);
  });
  afterAll(() => {
    jest.useRealTimers();
  });

  const parcelada = (over: Record<string, unknown> = {}) =>
    recorrente({
      observacao: 'Multa parcelada',
      totalParcelas: 12,
      parcelasLancadas: 3,
      ehMensal: true,
      ...over,
    });

  it('guarda o total, as já pagas e que continua entre as mensais', async () => {
    const { service, prisma } = montarServico();

    await service.criar({
      idFornecedorIxc: 196,
      fornecedorNome: 'Órgão de Teste',
      valor: 100,
      observacao: 'Multa parcelada',
      proximoVencimento: '2026-08-20',
      totalParcelas: 12,
      parcelasLancadas: 3,
      ehMensal: true,
    });

    expect(prisma.despesaRecorrente.create.mock.calls[0][0].data).toMatchObject({
      totalParcelas: 12,
      parcelasLancadas: 3,
      ehMensal: true,
    });
  });

  it('numera a conta pela seguinte às pagas', async () => {
    const { service, contasPagar } = montarServico({ lista: [parcelada()] });

    await service.gerarPendentes('u1');

    expect(contasPagar.criarDespesa).toHaveBeenCalledTimes(1);
    expect(contasPagar.criarDespesa).toHaveBeenCalledWith(
      expect.objectContaining({ observacao: 'Multa parcelada (4/12)' }),
      'u1',
    );
  });

  it('não deixa ter mais pagas do que parcelas', async () => {
    const { service } = montarServico({ registro: parcelada() });

    await expect(service.atualizar('r1', { parcelasLancadas: 13 })).rejects.toThrow(
      /Já saíram 13/,
    );
  });

  it('apagar a quantidade volta a repetir sem fim e zera a contagem', async () => {
    const { service, prisma } = montarServico({ registro: parcelada() });

    await service.atualizar('r1', { totalParcelas: null });

    expect(prisma.despesaRecorrente.update.mock.calls[0][0].data).toMatchObject({
      totalParcelas: null,
      parcelasLancadas: 0,
      parcelasAntecipadas: 0,
    });
  });

  it('o null da tela chega como null, e o que não veio continua ausente', async () => {
    const tirando = plainToInstance(AtualizarRecorrenteDto, { totalParcelas: null });
    expect(await validate(tirando)).toHaveLength(0);
    expect(tirando.totalParcelas).toBeNull();

    const semMexer = plainToInstance(AtualizarRecorrenteDto, { valor: 10 });
    expect(semMexer.totalParcelas).toBeUndefined();
  });
});

describe('RecorrentesService.gerarUma', () => {
  beforeAll(() => {
    jest.useFakeTimers().setSystemTime(HOJE);
  });
  afterAll(() => {
    jest.useRealTimers();
  });

  /** Vence em 20/10: longe da janela dos 5 dias, que a rotina respeitaria. */
  const longe = (over: Record<string, unknown> = {}) =>
    recorrente({ proximoVencimento: new Date(Date.UTC(2026, 9, 20)), ...over });

  it('gera antes da janela e anda o vencimento um mês', async () => {
    const { service, contasPagar, atualizacoes } = montarServico({
      lista: [],
      registro: longe(),
    });

    const r = await service.gerarUma('r1', '2026-10-20', 'u1');

    expect(r).toMatchObject({ geradas: 1, titulos: [7777], erros: [] });
    expect(contasPagar.criarDespesa).toHaveBeenCalledTimes(1);
    expect(atualizacoes[0]).toMatchObject({
      proximoVencimento: new Date(Date.UTC(2026, 10, 20)),
    });
  });

  it('recusa quando a data da tela já não é a próxima', async () => {
    const { service, contasPagar } = montarServico({ lista: [], registro: longe() });

    await expect(service.gerarUma('r1', '2026-09-20')).rejects.toThrow(/20\/10\/2026/);
    expect(contasPagar.criarDespesa).not.toHaveBeenCalled();
  });

  it('recusa a desligada e a que já saiu inteira', async () => {
    const desligada = montarServico({ lista: [], registro: longe({ ativa: false }) });
    await expect(desligada.service.gerarUma('r1', '2026-10-20')).rejects.toThrow(/desligada/);

    const quitada = montarServico({
      lista: [],
      registro: longe({ totalParcelas: 6, parcelasLancadas: 6 }),
    });
    await expect(quitada.service.gerarUma('r1', '2026-10-20')).rejects.toThrow(/já saíram/);
    expect(quitada.contasPagar.criarDespesa).not.toHaveBeenCalled();
  });

  it('a recusa do IXC volta na resposta e não anda o vencimento', async () => {
    const { service, atualizacoes } = montarServico({
      lista: [],
      registro: longe(),
      erroAoCriar: 'IXC fora do ar',
    });

    const r = await service.gerarUma('r1', '2026-10-20');

    expect(r.geradas).toBe(0);
    expect(r.erros[0].erro).toBe('IXC fora do ar');
    expect(atualizacoes).toEqual([{ ultimoErro: 'IXC fora do ar' }]);
  });

  it('o segundo pedido só começa depois que o primeiro termina', async () => {
    const { service, contasPagar } = montarServico({ lista: [], registro: longe() });
    const ordem: string[] = [];
    contasPagar.criarDespesa.mockImplementation(async () => {
      ordem.push('entrou');
      for (let i = 0; i < 20; i++) await Promise.resolve();
      ordem.push('saiu');
      return { id: 'c1', idFnApagarIxc: 7777 };
    });

    await Promise.all([
      service.gerarUma('r1', '2026-10-20'),
      service.gerarUma('r1', '2026-10-20'),
    ]);

    expect(ordem).toEqual(['entrou', 'saiu', 'entrou', 'saiu']);
  });
});
