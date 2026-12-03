import { AlmoxarifadosService } from './almoxarifados.service';

/**
 * O cadastro de almoxarifados. No IXC cada usuário só enxerga os
 * almoxarifados ligados a ele (`almox_usuario`) — inclusive o usuário do
 * token da API. O que se protege aqui:
 *
 *  - listar junta o `almox` visível, o saldo e as ligações, e diz de quem é
 *    cada um;
 *  - criar liga o novo ao sistema, a quem vê o principal e ao técnico — sem
 *    ligação ele nasceria invisível para todo mundo;
 *  - editar o de um técnico liga o sistema a ele antes;
 *  - liberar só acrescenta a ligação do sistema, e não repete a que existe;
 *  - ligar, tirar e o padrão mexem na ligação (`almox_usuario`) — e o padrão,
 *    que no IXC é do usuário e um só por pessoa, sai dos outros ao entrar aqui.
 */

const SISTEMA = 7; // o token de teste é "7:hash"

// O que o usuário do sistema enxerga em `almox`.
const VISIVEIS = [
  { id: '1', descricao: 'Almoxarifado Principal', id_filial: '1', ativo: 'S' },
  { id: '2', descricao: 'Garagem', id_filial: '1', ativo: 'N' },
];

const FILIAIS = [{ id: '1', filial: 'Matriz' }];

const VINCULOS = [
  { id: '1', id_usuario: '7', id_almox: '1', padrao_usuario: 'N' }, // o sistema
  { id: '2', id_usuario: '3', id_almox: '1', padrao_usuario: 'S' }, // o gerente vê o principal
  { id: '3', id_usuario: '52', id_almox: '29', padrao_usuario: 'S' }, // a van do Cleyson
  { id: '4', id_usuario: '3', id_almox: '2', padrao_usuario: 'N' }, // o gerente vê a garagem
];

const USUARIOS: Record<string, Record<string, string>> = {
  '7': { id: '7', nome: 'ILNET FINANCE', status: 'A', funcionario: '0' }, // o sistema
  '3': { id: '3', nome: 'Marco Aurelio', status: 'A', funcionario: '0' },
  '52': { id: '52', nome: 'Cleyson Oliveira Pereira', status: 'A', funcionario: '46' },
  '60': { id: '60', nome: 'Lucas Novo', status: 'A', funcionario: '50' },
};

function montar(opts: { doSaldo?: Array<{ id: number; nome: string }> } = {}) {
  const almoxPorId = new Map<string, Record<string, string>>(VISIVEIS.map((a) => [a.id, a]));
  const vinculos = [...VINCULOS];
  const ixc = {
    listAll: jest.fn(async (tabela: string) => {
      if (tabela === 'almox') return [...almoxPorId.values()];
      if (tabela === 'filial') return FILIAIS;
      if (tabela === 'almox_usuario') return vinculos;
      if (tabela === 'usuarios') return Object.values(USUARIOS);
      return [];
    }),
    getById: jest.fn(async (tabela: string, _campo: string, id: number | string) => {
      if (tabela === 'almox') return almoxPorId.get(String(id)) ?? null;
      if (tabela === 'usuarios') return USUARIOS[String(id)] ?? null;
      if (tabela === 'almox_usuario') return vinculos.find((v) => v.id === String(id)) ?? null;
      return null;
    }),
    create: jest.fn(async (tabela: string, corpo: Record<string, string>) => {
      if (tabela === 'almox') {
        almoxPorId.set('44', { id: '44', ...corpo });
        return { id: 44, raw: {} };
      }
      vinculos.push({ id: String(vinculos.length + 1), ...corpo } as never);
      return { id: vinculos.length, raw: {} };
    }),
    update: jest.fn(async (tabela: string, id: number | string, corpo: Record<string, string>) => {
      if (tabela === 'almox_usuario') {
        const i = vinculos.findIndex((v) => v.id === String(id));
        if (i >= 0) vinculos[i] = { ...vinculos[i], ...corpo };
      }
      return { type: 'success' };
    }),
    remove: jest.fn(async (tabela: string, id: number | string) => {
      if (tabela === 'almox_usuario') {
        const i = vinculos.findIndex((v) => v.id === String(id));
        if (i >= 0) vinculos.splice(i, 1);
      }
      return { type: 'success' };
    }),
  };
  const estoque = {
    almoxarifadosConhecidos: jest.fn(async () => opts.doSaldo ?? []),
    esquecer: jest.fn(),
  };
  const config = { get: jest.fn(() => ({ token: `${SISTEMA}:hash` })) };
  const prisma = { itemDeOs: { findMany: jest.fn(async (): Promise<unknown[]> => []) } };
  const service = new AlmoxarifadosService(ixc as never, estoque as never, config as never, prisma as never);
  return { service, ixc, estoque, almoxPorId, vinculos, prisma };
}

const eu = { nome: 'Administrador' };

describe('AlmoxarifadosService.almoxDeSaidas', () => {
  it('cria "Saídas" na primeira saída, ligada ao sistema', async () => {
    const { service, ixc } = montar();

    const saidas = await service.almoxDeSaidas(1, eu);

    expect(saidas).toEqual({ id: 44, nome: 'Saídas' });
    expect(ixc.create).toHaveBeenCalledWith(
      'almox',
      expect.objectContaining({ descricao: 'Saídas', id_filial: '1' }),
    );
    expect(ixc.create).toHaveBeenCalledWith(
      'almox_usuario',
      expect.objectContaining({ id_usuario: String(SISTEMA), id_almox: '44' }),
    );
  });

  it('já existindo, usa a que está lá — sem criar outra', async () => {
    const { service, ixc, almoxPorId } = montar();
    almoxPorId.set('50', { id: '50', descricao: 'SAIDAS', id_filial: '1', ativo: 'S' });

    expect(await service.almoxDeSaidas(1, eu)).toEqual({ id: 50, nome: 'SAIDAS' });
    expect(ixc.create).not.toHaveBeenCalledWith('almox', expect.anything());
  });

  it('duas saídas ao mesmo tempo criam uma Saídas só', async () => {
    const { service, ixc } = montar();

    const [a, b] = await Promise.all([
      service.almoxDeSaidas(1, eu),
      service.almoxDeSaidas(1, eu),
    ]);

    expect(a.id).toBe(b.id);
    expect(ixc.create.mock.calls.filter(([tabela]) => tabela === 'almox')).toHaveLength(1);
  });
});

describe('AlmoxarifadosService.listar', () => {
  it('junta visíveis, saldo e ligações, e diz de quem é cada um', async () => {
    const { service } = montar({ doSaldo: [{ id: 29, nome: 'CLEYSON' }] });
    const lista = await service.listar();

    expect(lista.map((a) => a.id)).toEqual([1, 29, 2]); // por nome
    expect(lista.find((a) => a.id === 1)).toEqual({
      id: 1,
      descricao: 'Almoxarifado Principal',
      filialId: 1,
      filial: 'Matriz',
      ativo: true,
      liberado: true,
      // O usuário do sistema não aparece: ele é o próprio sistema.
      usuarios: [{ id: 3, nome: 'Marco Aurelio', padrao: true }],
    });
    expect(lista.find((a) => a.id === 29)).toMatchObject({
      descricao: 'CLEYSON',
      liberado: false,
      usuarios: [{ id: 52, nome: 'Cleyson Oliveira Pereira', padrao: true }],
    });
  });

  it('não quebra se o saldo falhar', async () => {
    const { service, estoque } = montar();
    estoque.almoxarifadosConhecidos.mockRejectedValue(new Error('IXC fora do ar'));
    const lista = await service.listar();
    // O 29 veio só pela ligação — sem o saldo, sem o nome dele também.
    expect(lista.find((a) => a.id === 29)).toMatchObject({
      descricao: 'Almoxarifado 29',
      liberado: false,
    });
    expect(lista).toHaveLength(3);
  });
});

describe('AlmoxarifadosService.criar', () => {
  it('liga o novo ao sistema e a quem enxerga o principal', async () => {
    const { service, ixc } = montar();
    const criado = await service.criar({ descricao: 'Depósito', filialId: 1 }, eu);

    expect(ixc.create).toHaveBeenCalledWith(
      'almox',
      expect.objectContaining({ descricao: 'Depósito', id_filial: '1', ativo: 'S' }),
    );
    expect(ixc.create).toHaveBeenCalledWith('almox_usuario', {
      id_usuario: '7',
      id_almox: '44',
      padrao_usuario: 'N',
    });
    expect(ixc.create).toHaveBeenCalledWith('almox_usuario', {
      id_usuario: '3',
      id_almox: '44',
      padrao_usuario: 'N',
    });
    expect(criado).toMatchObject({ id: 44, filial: 'Matriz', liberado: true });
  });

  it('a van de um técnico sem padrão vira o padrão dele', async () => {
    const { service, ixc } = montar();
    await service.criar({ descricao: 'LUCAS', filialId: 1, tecnicoUsuarioId: 60 }, eu);
    expect(ixc.create).toHaveBeenCalledWith('almox_usuario', {
      id_usuario: '60',
      id_almox: '44',
      padrao_usuario: 'S',
    });
  });

  it('técnico que já tem padrão não perde o dele', async () => {
    const { service, ixc } = montar();
    await service.criar({ descricao: 'CLEYSON 2', filialId: 1, tecnicoUsuarioId: 52 }, eu);
    expect(ixc.create).toHaveBeenCalledWith('almox_usuario', {
      id_usuario: '52',
      id_almox: '44',
      padrao_usuario: 'N',
    });
  });

  it('recusa quando o IXC não devolve o cadastro', async () => {
    const { service, ixc } = montar();
    ixc.create.mockImplementation(async (tabela: string) =>
      tabela === 'almox' ? { id: 999, raw: {} } : { id: 1, raw: {} },
    );
    await expect(service.criar({ descricao: 'Sumiu', filialId: 1 }, eu)).rejects.toThrow(
      /não apareceu no IXC/,
    );
  });
});

describe('AlmoxarifadosService.editar', () => {
  it('lê o registro e manda o cadastro inteiro de volta', async () => {
    const { service, ixc } = montar();
    await service.editar(2, { ativo: true }, eu);
    expect(ixc.update).toHaveBeenCalledWith(
      'almox',
      2,
      expect.objectContaining({ descricao: 'Garagem', ativo: 'S' }),
    );
  });

  it('o de um técnico: liga o sistema a ele antes de editar', async () => {
    const { service, ixc, almoxPorId } = montar();
    // Depois da ligação, o IXC passa a devolvê-lo ao sistema.
    ixc.create.mockImplementation(async (tabela: string) => {
      if (tabela === 'almox_usuario') {
        almoxPorId.set('29', { id: '29', descricao: 'CLEYSON', id_filial: '1', ativo: 'S' });
      }
      return { id: 1, raw: {} };
    });
    await service.editar(29, { descricao: 'CLEYSON VAN' }, eu);
    expect(ixc.create).toHaveBeenCalledWith('almox_usuario', {
      id_usuario: '7',
      id_almox: '29',
      padrao_usuario: 'N',
    });
    expect(ixc.update).toHaveBeenCalledWith(
      'almox',
      29,
      expect.objectContaining({ descricao: 'CLEYSON VAN' }),
    );
  });
});

describe('AlmoxarifadosService.liberar', () => {
  it('liga o sistema só aos que ele não enxerga', async () => {
    const { service, ixc } = montar({ doSaldo: [{ id: 29, nome: 'CLEYSON' }] });
    const r = await service.liberar(eu);
    expect(r).toEqual({ liberados: 1 });
    expect(ixc.create).toHaveBeenCalledTimes(1);
    expect(ixc.create).toHaveBeenCalledWith('almox_usuario', {
      id_usuario: '7',
      id_almox: '29',
      padrao_usuario: 'N',
    });
  });
});

describe('AlmoxarifadosService.apagar', () => {
  it('traduz a recusa do IXC em conselho de desativar', async () => {
    const { service, ixc } = montar();
    ixc.remove.mockRejectedValue(new Error('registro em uso'));
    await expect(service.apagar(2, eu)).rejects.toThrow(/desative-o/);
  });
});

describe('AlmoxarifadosService.ligarUsuario', () => {
  it('liga quem não estava, sem mexer no padrão de ninguém', async () => {
    const { service, ixc } = montar();
    await service.ligarUsuario(2, 60, false, eu);
    expect(ixc.create).toHaveBeenCalledWith('almox_usuario', {
      id_usuario: '60',
      id_almox: '2',
      padrao_usuario: 'N',
    });
    expect(ixc.update).not.toHaveBeenCalled();
  });

  it('ligando como padrão, o padrão sai dos outros almoxarifados da pessoa', async () => {
    const { service, ixc, vinculos } = montar();
    await service.ligarUsuario(29, 3, true, eu);

    expect(ixc.create).toHaveBeenCalledWith('almox_usuario', {
      id_usuario: '3',
      id_almox: '29',
      padrao_usuario: 'S',
    });
    // O principal era o padrão dele; deixou de ser.
    expect(ixc.update).toHaveBeenCalledWith(
      'almox_usuario',
      2,
      expect.objectContaining({ id_almox: '1', padrao_usuario: 'N' }),
    );
    expect(vinculos.find((v) => v.id === '2')?.padrao_usuario).toBe('N');
  });

  it('recusa quem já está ligado', async () => {
    const { service, ixc } = montar();
    await expect(service.ligarUsuario(1, 3, false, eu)).rejects.toThrow(/já está ligado/);
    expect(ixc.create).not.toHaveBeenCalled();
  });
});

describe('AlmoxarifadosService.desligarUsuario', () => {
  it('tira a ligação pelo id dela', async () => {
    const { service, ixc, vinculos } = montar();
    await service.desligarUsuario(1, 3, eu);
    expect(ixc.remove).toHaveBeenCalledWith('almox_usuario', 2);
    expect(vinculos.some((v) => v.id === '2')).toBe(false);
  });

  it('não tira o usuário do sistema — o almoxarifado sumiria da tela', async () => {
    const { service, ixc } = montar();
    await expect(service.desligarUsuario(1, SISTEMA, eu)).rejects.toThrow(/o sistema usa/);
    expect(ixc.remove).not.toHaveBeenCalled();
  });

  it('recusa quem já não está ligado', async () => {
    const { service } = montar();
    await expect(service.desligarUsuario(2, 52, eu)).rejects.toThrow(/já não está ligado/);
  });
});

describe('AlmoxarifadosService.definirPadrao', () => {
  it('marcar aqui tira a marca do outro almoxarifado da pessoa', async () => {
    const { service, vinculos } = montar();
    await service.definirPadrao(2, 3, true, eu);
    expect(vinculos.find((v) => v.id === '4')?.padrao_usuario).toBe('S'); // a garagem
    expect(vinculos.find((v) => v.id === '2')?.padrao_usuario).toBe('N'); // o principal
  });

  it('desmarcar deixa a pessoa sem padrão nenhum', async () => {
    const { service, vinculos } = montar();
    await service.definirPadrao(1, 3, false, eu);
    expect(vinculos.find((v) => v.id === '2')?.padrao_usuario).toBe('N');
    expect(vinculos.filter((v) => v.id_usuario === '3' && v.padrao_usuario === 'S')).toEqual([]);
  });

  it('quem não está ligado não pode ser padrão', async () => {
    const { service } = montar();
    await expect(service.definirPadrao(2, 52, true, eu)).rejects.toThrow(/antes de marcá-lo/);
  });
});

describe('opcoes', () => {
  it('técnico é o usuário ativo ligado a um colaborador — e só id e nome', async () => {
    const { service } = montar();
    const { tecnicos } = await service.opcoes();
    expect(tecnicos).toEqual([
      { id: 52, nome: 'Cleyson Oliveira Pereira' },
      { id: 60, nome: 'Lucas Novo' },
    ]);
  });

  it('os usuários para ligar são os ativos, menos o próprio sistema', async () => {
    const { service } = montar();
    const { usuarios } = await service.opcoes();
    expect(usuarios).toEqual([
      { id: 52, nome: 'Cleyson Oliveira Pereira' },
      { id: 60, nome: 'Lucas Novo' },
      { id: 3, nome: 'Marco Aurelio' },
    ]);
  });
});

describe('AlmoxarifadosService.pecasDoProduto', () => {
  const linha = (id: number, over: Record<string, string> = {}) => ({
    id: String(id),
    id_produto: '70',
    id_almoxarifado: '5',
    situacao: '1',
    serial: '',
    serial_fornecedor: '',
    id_mac: '',
    ...over,
  });

  it('dá o tombo, a série e o MAC de cada equipamento — os da prateleira e os presos', async () => {
    const { service, ixc } = montar();
    const linhas = [
      linha(1, { serial: 'T-100', serial_fornecedor: 'SN1', id_mac: 'AA:BB:CC:DD:EE:01' }),
      linha(2, { situacao: '8', serial_fornecedor: 'SN2' }),
      linha(3, { situacao: '4', serial: 'T-3' }), // em comodato: já saiu, o IXC nem é perguntado por ela
      linha(4, { id_produto: '71', serial: 'T-4' }), // de outro produto
      linha(5, { id_almoxarifado: '9', serial: 'T-5' }), // de outro almoxarifado
    ];
    ixc.listAll.mockImplementation((async (
      tabela: string,
      params?: { gridParam?: Array<{ TB: string; P: string }> },
    ) => {
      if (tabela !== 'patrimonio') return [];
      const situacao = params?.gridParam?.find((g) => g.TB === 'patrimonio.situacao')?.P;
      return linhas.filter((l) => l.situacao === situacao);
    }) as never);

    expect(await service.pecasDoProduto(5, 70)).toEqual([
      {
        patrimonioId: 1,
        numeroPatrimonial: 'T-100',
        numeroSerie: 'SN1',
        mac: 'AA:BB:CC:DD:EE:01',
        situacao: 'disponível',
        naPrateleira: true,
        veioDe: null,
      },
      {
        patrimonioId: 2,
        numeroPatrimonial: null,
        numeroSerie: 'SN2',
        mac: null,
        situacao: 'indisponível',
        naPrateleira: false,
        veioDe: null,
      },
    ]);
  });

  it('a peça retirada de cliente diz de quem veio — a não ser que tenha sido instalada depois', async () => {
    const { service, ixc, prisma } = montar();
    const linhas = [linha(1), linha(2), linha(3)];
    ixc.listAll.mockImplementation((async (
      tabela: string,
      params?: { gridParam?: Array<{ TB: string; P: string }> },
    ) => {
      if (tabela !== 'patrimonio') return [];
      const situacao = params?.gridParam?.find((g) => g.TB === 'patrimonio.situacao')?.P;
      return linhas.filter((l) => l.situacao === situacao);
    }) as never);
    const item = (patrimonioId: number, tipo: string, dia: string, osIxcId: number, cliente: string) => ({
      patrimonioId,
      tipo,
      gravadoEm: new Date(`${dia}T12:00:00Z`),
      createdAt: new Date(`${dia}T11:00:00Z`),
      registro: { osIxcId, cliente },
    });
    prisma.itemDeOs.findMany.mockResolvedValueOnce([
      item(1, 'INSTALADO', '2026-10-01', 90001, 'Maria da Silva'),
      item(1, 'RETIRADO', '2026-12-02', 90500, 'Maria da Silva'),
      // Retirada de um, instalada em outro depois: não veio de ninguém agora.
      item(2, 'RETIRADO', '2026-11-01', 90100, 'João Souza'),
      item(2, 'INSTALADO', '2026-11-20', 90300, 'Ana Lima'),
    ]);

    const pecas = await service.pecasDoProduto(5, 70);

    expect(prisma.itemDeOs.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ patrimonioId: { in: [1, 2, 3] }, situacao: 'GRAVADO' }),
      }),
    );
    expect(pecas.map((p) => [p.patrimonioId, p.veioDe])).toEqual([
      [1, { cliente: 'Maria da Silva', osIxcId: 90500, em: '2026-12-02T12:00:00.000Z' }],
      [2, null],
      [3, null],
    ]);
  });
});
