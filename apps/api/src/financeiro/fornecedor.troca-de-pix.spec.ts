import { DadosBancariosService } from '../ixc/dados-bancarios.service';
import { consolidarDadosBancarios } from '../ixc/ixc.fornecedor';
import { AvulsosService } from './avulsos.service';
import { FornecedorService } from './fornecedor.service';

/**
 * A troca da chave PIX pela janela de Editar o fornecedor. Os dados daqui são
 * inventados; os nomes de coluna são os da aba "Dados bancários" do IXC.
 */
const linha = (over: Record<string, unknown> = {}) => ({
  id: '10',
  id_fornecedor: '50',
  meio_pagamento_preferencial: 'PIX',
  tipo_pix_preferencial: 'CPF_CNPJ',
  conta_principal: 'S',
  banco: 'PIX',
  pix_cpf_cnpj: '111.222.333-44',
  pix_celular: '',
  pix_email: '',
  pix_aleatorio: '',
  ...over,
});

/**
 * Um IXC de memória: o que se grava é o que se relê depois. Com `ignora`, ele
 * responde ok e não guarda aquelas colunas.
 */
function montar(
  linhas: Array<Record<string, unknown>>,
  ignora: string[] = [],
) {
  const grid: Array<Record<string, unknown>> = linhas.map((l) => ({ ...l }));
  const ixc = {
    list: jest.fn(async (_t: string, p: Record<string, unknown>) => {
      const porFornecedor = String(p.qtype ?? '').includes('fornecedor');
      return {
        registros: porFornecedor ? grid.map((l) => ({ ...l })) : [linha()],
        total: grid.length,
      };
    }),
    update: jest.fn(
      async (_t: string, id: string, corpo: Record<string, unknown>) => {
        const alvo = grid.find((l) => String(l.id) === id)!;
        for (const [coluna, valor] of Object.entries(corpo)) {
          if (!ignora.includes(coluna)) alvo[coluna] = valor;
        }
        return { id: Number(id) };
      },
    ),
    create: jest.fn(),
  };
  const config = {
    obter: jest.fn().mockResolvedValue({ fornecedorTabelaBanco: '' }),
  };
  const dados = new DadosBancariosService(ixc as never);
  const service = new FornecedorService(
    {} as never,
    ixc as never,
    config as never,
    dados,
  );
  return { service, ixc, grid, dados };
}

describe('trocar a chave PIX do fornecedor', () => {
  it('grava na linha dele e confirma pela releitura', async () => {
    const { service, grid, dados } = montar([linha()]);

    await expect(
      service.trocarPixNoIxc(50, ' novo@exemplo.com ', 'E-mail'),
    ).resolves.toEqual({
      chavePix: 'novo@exemplo.com',
      tipoChavePix: 'E-mail',
    });

    expect(grid[0].pix_email).toBe('novo@exemplo.com');
    // A chave antiga continua na coluna dela, mas quem paga é a nova.
    await expect(dados.doFornecedor(50)).resolves.toMatchObject({
      chavePix: 'novo@exemplo.com',
    });
  });

  /**
   * O "ok" do IXC com a preferência antiga mantida: a chave que paga continua a
   * velha, e a tela não pode dizer que trocou.
   */
  it('não confirma quando a chave antiga continua valendo', async () => {
    const { service } = montar([linha()], ['tipo_pix_preferencial']);

    await expect(
      service.trocarPixNoIxc(50, 'novo@exemplo.com', 'E-mail'),
    ).rejects.toThrow('não ficou valendo');
  });

  it('sem tipo pedido, deduz do formato da chave', async () => {
    const { service } = montar([linha()]);

    await expect(
      service.trocarPixNoIxc(50, 'outro@exemplo.com'),
    ).resolves.toMatchObject({ tipoChavePix: 'E-mail' });
  });

  it.each([
    ['', 'use o IXC'],
    ['00020126580014br.gov.bcb.pix', 'copia e cola'],
    ['abc', 'Escolha o tipo'],
  ])('recusa "%s" sem escrever nada no IXC', async (chave, motivo) => {
    const { service, ixc } = montar([linha()]);

    await expect(service.trocarPixNoIxc(50, chave)).rejects.toThrow(motivo);
    expect(ixc.update).not.toHaveBeenCalled();
    expect(ixc.create).not.toHaveBeenCalled();
  });

  /**
   * Duas contas com chave: vale a marcada como preferencial, que é a que o IXC
   * paga — e é nela que a troca se grava.
   */
  it('com duas contas, lê e grava a preferencial', async () => {
    const velha = linha({ id: '10', conta_principal: 'N' });
    const principal = linha({ id: '11', pix_cpf_cnpj: '555.666.777-88' });
    expect(consolidarDadosBancarios([velha, principal]).chavePix).toBe(
      '555.666.777-88',
    );

    const { service, ixc } = montar([velha, principal]);
    await service.trocarPixNoIxc(50, '999.888.777-66', 'CPF/CNPJ');

    expect(ixc.update.mock.calls[0][1]).toBe('11');
  });
});

describe('editar o fornecedor pela lista', () => {
  const NOVA = { chavePix: 'novo@exemplo.com', tipoChavePix: 'E-mail' };

  function montarAvulsos(erroNoPix?: string) {
    const tabela = () => ({
      updateMany: jest.fn().mockResolvedValue({ count: 1 }),
    });
    const prisma = {
      beneficiarioAvulso: tabela(),
      funcionario: tabela(),
      diarista: tabela(),
    };
    const fornecedores = {
      trocarPixNoIxc: jest.fn(async () => {
        if (erroNoPix) throw new Error(erroNoPix);
        return NOVA;
      }),
      atualizarNoIxc: jest.fn().mockResolvedValue({ idFornecedor: 50 }),
      buscarNoIxcPorId: jest.fn().mockResolvedValue({ idFornecedor: 50 }),
    };
    const service = new AvulsosService(
      prisma as never,
      {} as never,
      {} as never,
      fornecedores as never,
      {} as never,
    );
    return { service, prisma, fornecedores };
  }

  /** É da cópia daqui que o pagamento sai: nenhuma pode ficar com a velha. */
  it('leva a chave nova a todos os cadastros daqui', async () => {
    const { service, prisma, fornecedores } = montarAvulsos();

    await service.editarFornecedorDoIxc(50, NOVA);

    for (const t of Object.values(prisma)) {
      expect(t.updateMany).toHaveBeenCalledWith({
        where: { idFornecedorIxc: 50 },
        data: NOVA,
      });
    }
    // Só a chave mudou: o registro do fornecedor não é reescrito à toa.
    expect(fornecedores.atualizarNoIxc).not.toHaveBeenCalled();
  });

  it('o IXC não gravou: nada muda aqui', async () => {
    const { service, prisma } = montarAvulsos('recusou');

    await expect(service.editarFornecedorDoIxc(50, NOVA)).rejects.toThrow(
      'recusou',
    );
    for (const t of Object.values(prisma)) {
      expect(t.updateMany).not.toHaveBeenCalled();
    }
  });

  it('só o apelido: não toca em chave nenhuma', async () => {
    const { service, prisma, fornecedores } = montarAvulsos();

    await service.editarFornecedorDoIxc(50, { nomeFantasia: 'Apelido' });

    expect(fornecedores.trocarPixNoIxc).not.toHaveBeenCalled();
    expect(prisma.funcionario.updateMany).not.toHaveBeenCalled();
    expect(fornecedores.atualizarNoIxc).toHaveBeenCalledWith(50, {
      nomeFantasia: 'Apelido',
    });
  });
});
