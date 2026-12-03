export type PerfilUsuario = 'ADMIN' | 'RH' | 'VISUALIZADOR' | 'TECNICO';

export interface Usuario {
  id: string;
  nome: string;
  email: string;
  role: PerfilUsuario;
  /**
   * Os módulos que este login abre ("folha", "contas-pagar", "rh").
   * **Vazio = todos** — é lista de restrição, não de permissão.
   */
  modulos?: string[];
  /**
   * O que da Minha área este login abre: "pontuacao", "abastecimento",
   * "pontuar". Aqui vazio é nada — ao contrário de `modulos`.
   */
  minhaArea?: string[];
  /** O perfil criado pelo administrador, quando o login tem um. */
  perfil?: { id: string; nome: string } | null;
  /**
   * O que o perfil criado permite em cada módulo. Presente, é ele que manda —
   * a lista `modulos` deixa de valer. Null = perfil fixo de sempre.
   */
  permissoes?: Record<string, NivelDeAcesso> | null;
}

/** Num módulo, um perfil criado: não abre, só vê, ou mexe. */
export type NivelDeAcesso = 'nao' | 'ver' | 'mexer';

/** O colaborador (o cadastro de funcionário) que um login é. */
export interface ColaboradorDoLogin {
  id: string;
  /** Como a pessoa é chamada: o apelido, quando há. */
  nome: string;
  nomeCompleto: string;
  /** Achado pelo nome ou pelo e-mail; falso = ligado pelo administrador. */
  automatico: boolean;
}

/** Login como aparece na tela de gerenciamento (só para ADMIN). */
export interface UsuarioAdmin extends Usuario {
  ativo: boolean;
  /** A senha pode ser vista (foi gravada depois de o sistema passar a guardá-las). */
  senhaVisivel: boolean;
  /** Quem este login é no cadastro. Null = ninguém ligado nem achado. */
  colaborador: ColaboradorDoLogin | null;
  createdAt: string;
  updatedAt: string;
}

/** Um perfil de acesso montado pelo administrador. */
export interface PerfilDeAcesso {
  id: string;
  nome: string;
  descricao: string | null;
  permissoes: Record<string, NivelDeAcesso>;
  /** Quantos logins usam este perfil. */
  usuarios: number;
}

export interface Funcionario {
  id: string;
  ixcId: number | null;
  nome: string;
  /** Como a pessoa é chamada no dia a dia; é por ele que a busca acha. */
  apelido: string | null;
  cpfCnpj: string | null;
  email: string | null;
  telefone: string | null;
  salarioBase: string;
  funcao: string | null;
  departamento: string | null;
  dataAdmissao: string | null;
  dataDemissao: string | null;
  ativo: boolean;
  banco: string | null;
  agencia: string | null;
  conta: string | null;
  chavePix: string | null;
  /** Tipo de PIX preferencial do fornecedor, repetido na conta a pagar */
  tipoChavePix: string | null;
  observacoes: string | null;
  ultimoSyncAt: string | null;
}

/** Tipos de chave PIX, como aparecem na tela de contas a pagar do IXC. */
export const TIPOS_CHAVE_PIX = [
  'CPF/CNPJ',
  'Celular',
  'E-mail',
  'Aleatória',
  'Código copia e cola',
] as const;

export interface Adiantamento {
  id: string;
  descricao: string;
  data: string;
  valor: string;
  tipoPagamento: string;
}

export interface Funcionario {
  /** Contratado como CLT (informativo; a folha olha a carteira assinada) */
  clt?: boolean;
  carteiraAssinada?: boolean;
  /** Só para carteira assinada: o que a folha daqui paga (vira a base) */
  valorAReceberFolha?: string | null;
  recebeAdiantamento?: boolean;
  /** Valor que a pessoa recebe no dia 25 (null = percentual da configuração) */
  valorAdiantamento?: string | null;
  /** Quanto a pessoa ganha por venda — na prática R$ 5 ou R$ 50 */
  valorPorVenda?: string | null;
  idFornecedorIxc?: number | null;
}

/** Vendas e horas extras de um mês trabalhado. */
export interface VariavelMes {
  id: string;
  competencia: string;
  vendas: number;
  /** Valor por venda só daquele mês (null = o do cadastro) */
  valorPorVenda: string | null;
  horasExtras: string;
  observacao: string | null;
}

export type TipoLancamento =
  | 'SALARIO'
  /** Pagamento de quem entrou de férias — entra no lugar do salário do mês */
  | 'FERIAS'
  | 'ADIANTAMENTO'
  | 'BONUS'
  | 'DESCONTO'
  | 'AVULSO'
  | 'DIARIA'
  /** Conta a pagar lançada à mão (energia, aluguel): despesa, não pagamento a alguém */
  | 'DESPESA';

export interface Lancamento {
  id: string;
  tipo: TipoLancamento;
  descricao: string;
  valor: string;
  ativo: boolean;
  /** null = fixo (todo mês); "AAAA-MM" = avulso daquela competência */
  competencia: string | null;
}

export interface FuncionarioDetalhe extends Funcionario {
  adiantamentos: Adiantamento[];
  lancamentos: Lancamento[];
  variaveisMes: VariavelMes[];
}

// --- Vales e acertos entre a pessoa e a empresa (avulsos ou parcelados) ---
/** DESCONTO: o funcionário deve. CREDITO: a empresa deve. */
export type SentidoVale = 'DESCONTO' | 'CREDITO';

export interface ValeParcela {
  id: string;
  numero: number;
  competencia: string;
  valor: string;
  descontada: boolean;
  descontadaEm: string | null;
}

export interface Vale {
  id: string;
  funcionarioId: string;
  sentido: SentidoVale;
  descricao: string;
  data: string;
  valorTotal: string;
  quantidadeParcelas: number;
  valorParcela: string;
  descontarDaFolha: boolean;
  competenciaInicio: string;
  cancelado: boolean;
  observacao: string | null;
  parcelas: ValeParcela[];
}

export interface ValeComSaldo {
  vale: Vale;
  funcionarioNome: string;
  saldo: number;
  totalDescontado: number;
  parcelasDescontadas: number;
  quitado: boolean;
  proximaParcela: ValeParcela | null;
}

export type StatusContaPagar =
  | 'RASCUNHO'
  | 'AGUARDANDO_APROVACAO'
  | 'APROVADO'
  | 'REPROVADO'
  | 'AGUARDANDO_PAGAMENTO'
  | 'PAGO'
  | 'CANCELADO'
  | 'ERRO';

export interface ContaPagar {
  id: string;
  competencia: string | null;
  tipo: TipoLancamento;
  funcionarioId: string | null;
  beneficiarioNome: string;
  idFornecedorIxc: number | null;
  valor: string;
  contaContabil: number;
  contaPagamento: number;
  filialId: number;
  dataEmissao: string;
  dataVencimento: string;
  observacao: string;
  status: StatusContaPagar;
  erro: string | null;
  idFnApagarIxc: number | null;
  aprovadoEm: string | null;
  pagoEm: string | null;
  createdAt: string;
}

/** O que a conferência com o IXC descobriu sobre uma conta. */
export interface ResultadoSincronizacao {
  /** null = não existe mais no IXC e foi apagada daqui também. */
  conta: ContaPagar | null;
  removida: boolean;
  mudouStatus: boolean;
  statusAnterior: StatusContaPagar;
}

export interface ResumoSincronizacao {
  verificadas: number;
  pagas: number;
  removidas: number;
  atualizadas: number;
  erros: number;
}

/** Conta que ficou de fora de uma ação em massa, e por quê. */
export interface FalhaLote {
  id: string;
  beneficiario: string;
  erro: string;
}

/** O que aconteceu numa ação feita em várias contas de uma vez. */
export interface ResultadoLote {
  total: number;
  sucesso: number;
  falhas: FalhaLote[];
}

export interface LancamentoCalculado {
  tipo: TipoLancamento;
  valor: number;
  contaContabil: number;
  observacao: string;
}

/** Situação do adiantamento do dia 25 na competência da prévia. */
export interface SituacaoAdiantamento {
  valor: number;
  /** Foi abatido do saldo salarial desta prévia? */
  descontado: boolean;
  situacao: 'PAGO' | 'PENDENTE' | 'NAO_GERADO';
  status: StatusContaPagar | null;
  pagoEm: string | null;
}

/** Saldo salarial aberto: o que entrou e o que saiu. */
export interface ComposicaoSalario {
  /** Base usada: salário base ou "a receber na folha" (carteira assinada) */
  salarioBase: number;
  usouValorAReceber: boolean;
  vendas: number;
  valorPorVenda: number;
  comissao: number;
  horasExtras: number;
  descontos: number;
  /** vales descontados (o funcionário devia à empresa) */
  vales: number;
  /** acertos somados (a empresa devia ao funcionário) */
  valesCredito: number;
  /** faltas do mês, já com o descanso semanal perdido dentro */
  faltas: number;
  adiantamento: number;
  adiantamentoDescontado: number;
  saldo: number;
}

/** Um lançamento anotado que compõe um pagamento: um bônus, um desconto. */
export interface ItemDetalhado {
  /** O que foi escrito ao lançar ("bônus técnico"). */
  descricao: string;
  valor: number;
  /** true = entra todo mês; false = avulso, só neste mês trabalhado. */
  fixo: boolean;
}

/** As faltas do mês, com o que cada parte custa. */
export interface FaltasDoMes {
  dias: number;
  semanasComFalta: number;
  valorDoDia: number;
  valorDosDias: number;
  valorDoDsr: number;
  total: number;
  /** "AAAA-MM-DD", do primeiro ao último dia marcado */
  datas: string[];
}

/** O que está por trás dos totais da composição do salário. */
export interface DetalheDaFolha {
  bonus: ItemDetalhado[];
  descontos: ItemDetalhado[];
  adiantamentos: ItemDetalhado[];
  /** De onde saiu o valor do dia 25 (null = não recebe adiantamento) */
  origemAdiantamento: {
    de: 'CADASTRO' | 'LANCAMENTO' | 'PERCENTUAL';
    percentual: number | null;
    base: number | null;
  } | null;
  /** A observação deixada nas vendas e horas extras do mês */
  observacaoDoMes: string | null;
  /** null = sem falta no mês, ou carteira assinada */
  faltas: FaltasDoMes | null;
}

/** Parcela de vale/acerto que mexeu na folha da competência. */
export interface ParcelaValeFolha {
  valeId: string;
  sentido: SentidoVale;
  descricao: string;
  numero: number;
  de: number;
  valor: number;
  descontada: boolean;
}

/** Aviso de que aquele pagamento já existe na competência. */
export interface ContaJaGerada {
  situacao: 'PAGO' | 'PENDENTE';
  status: StatusContaPagar;
  pagoEm: string | null;
}

/**
 * Umas férias programadas que ainda não terminaram — a lista do "Férias" no
 * Gerar Folha —, com o pagamento delas quando já foi gerado.
 */
export interface FeriasAPagar {
  feriasId: string;
  nome: string;
  apelido: string | null;
  /** null = o nome do relatório não casou com cadastro; não dá para pagar daqui. */
  funcionarioId: string | null;
  inicio: string;
  fim: string;
  dias: number;
  emCurso: boolean;
  /** Dias até começar; 0 quando já começou. */
  diasParaComecar: number;
  /** "AAAA-MM" com que o pagamento entra. */
  competencia: string;
  /** Ponto de partida; o certo é o que a contabilidade apurou. */
  valorSugerido: number | null;
  contaContabil: number;
  observacao: string;
  pagamento: {
    contaId: string;
    situacao: 'PAGO' | 'PENDENTE';
    status: StatusContaPagar;
    valor: number;
    pagoEm: string | null;
    idFnApagarIxc: number | null;
    geradoEm: string;
  } | null;
}

export interface PreviewFuncionario {
  funcionarioId: string;
  nome: string;
  apelido: string | null;
  carteiraAssinada: boolean;
  recebeAdiantamento: boolean;
  /** null para quem não recebe adiantamento no dia 25 */
  adiantamento: SituacaoAdiantamento | null;
  composicao: ComposicaoSalario;
  /** Cada bônus, desconto e falta por trás dos totais da composição */
  detalhe: DetalheDaFolha;
  vales: ParcelaValeFolha[];
  /** Conta de salário que já existe nesta competência */
  salarioJaGerado: ContaJaGerada | null;
  /** Conta de bônus que já existe nesta competência */
  bonusJaGerado: ContaJaGerada | null;
  /** O que a folha sabe sobre as férias desta pessoa no mês trabalhado */
  ferias: FeriasNaFolha;
  lancamentos: LancamentoCalculado[];
}

/**
 * Férias da pessoa no mês trabalhado, e o que elas mudam na folha dela.
 *
 * Quem entra de férias não recebe salário naquele mês: recebe o valor que a
 * contabilidade apurou. E não recebe o adiantamento do dia 25 — adiantamento é
 * sobre o mês que se está trabalhando, e quem está de férias não está.
 */
export interface FeriasNaFolha {
  /** Férias registradas na tela de Férias que alcançam o mês trabalhado */
  periodo: { inicio: string; fim: string; dias: number } | null;
  /** As férias pegam o dia 25 — o dia em que o adiantamento é pago */
  noDia25: boolean;
  /** Pagamento de férias que já saiu por este mês trabalhado */
  jaGerado: ContaJaGerada | null;
  /** Pelo que a folha sabe, esta pessoa está de férias neste mês */
  deFerias: boolean;
  /** As férias acabaram neste mês, antes do dia 25 */
  voltouAntesDo25?: boolean;
  /** O dia 25 nasce desmarcado: de férias, ou de volta delas antes do dia 25 */
  semDia25?: boolean;
  /** Ponto de partida do valor; o certo vem da contabilidade */
  valorSugerido: number;
  /** Conta contábil e observação com que o lançamento de férias sai no IXC */
  contaContabil: number;
  observacao: string;
}

export interface ConfigFinanceira {
  contaPagamentoId: number;
  /** Conta de pagamento de quem recebe em mãos: o caixa, não o banco */
  contaPagamentoCaixaId: number;
  filialId: number;
  contaContabilSalario: number;
  contaContabilAdiantamento: number;
  contaContabilBonus: number;
  /** Férias. Nasce igual à de salário — confirme com a contabilidade */
  contaContabilFerias: number;
  contaContabilDiaria: number;
  /** Pagamentos avulsos (mão de obra, serviço pontual, patrocínio) */
  contaContabilAvulso: number;
  cidadePadraoId: number;
  /**
   * A etiqueta que todo pagamento da folha recebe sozinho. Null desliga a
   * automação: a folha volta a nascer sem categoria.
   */
  categoriaFolhaId: string | null;
  /** A etiqueta de cada tipo. Null = usa a de cima. */
  categoriaSalarioId: string | null;
  categoriaFeriasId: string | null;
  categoriaAdiantamentoId: string | null;
  categoriaBonusId: string | null;
  /** Quem paga, como sai impresso no recibo assinado da diária */
  empresaNome: string;
  empresaCnpj: string;
  /** % do salário base no adiantamento do dia 25 (padrão 40) */
  percentualAdiantamento: number;
  tipoPagamentoPadrao: string;
  /** Coluna do fn_apagar com o "Tipo da chave Pix" ("" = aprender do IXC) */
  pixCampoTipoChave: string;
  /** Códigos por tipo, ex.: "Celular=C,E-mail=E" ("" = usar o rótulo) */
  pixCodigosTipoChave: string;
  /** Coluna que o app aprendeu sozinho do IXC (só leitura) */
  pixCampoTipoChaveAprendido: string;
  /** Códigos que o app já decorou, um por tipo de chave (só leitura) */
  pixCodigosTipoChaveAprendidos: string;
  obsSalarioTemplate: string;
  obsAdiantamentoTemplate: string;
  obsBonusTemplate: string;
  obsFeriasTemplate: string;
  /** Campo do "Contribuinte ICMS" no fornecedor ("" = detectar automaticamente) */
  fornecedorCampoIcms: string;
  /** Valores desse campo que significam "Isento", separados por vírgula */
  fornecedorIcmsIsento: string;
  /** Tabela da aba "Dados bancários" do fornecedor ("" = descobrir sozinho) */
  fornecedorTabelaBanco: string;
  /** Campo do "Tipo de pessoa" no fornecedor ("" = detectar automaticamente) */
  fornecedorCampoTipoPessoa: string;
  /** Valores desse campo que significam "Estrangeiro", separados por vírgula */
  fornecedorTipoEstrangeiro: string;
  /** Caixa de onde sai o dinheiro pago em mãos (0 = procurar pelo nome) */
  caixaEmMaosId: number;
  caixaEmMaosNome: string;
  /** Tabelas do IXC ("" = descobrir sozinho) */
  caixaTabelaContas: string;
  caixaTabelaMovimento: string;
}

// --- Pagamentos avulsos: quem recebe fora da folha e fora da diária ---
export interface BeneficiarioAvulso {
  id: string;
  nome: string;
  cpfCnpj: string | null;
  /** F = física, J = jurídica */
  tipoPessoa: string;
  telefone: string | null;
  email: string | null;
  chavePix: string | null;
  tipoChavePix: string | null;
  /** Quanto ganha por venda — cliente da empresa também vende e comissiona */
  valorPorVenda: string | null;
  formaPagamento: FormaPagamento;
  /**
   * Em que categoria o que se paga a essa pessoa costuma entrar. É ela que já
   * vem escolhida no pagamento seguinte; null = a tela pergunta.
   */
  categoriaId: string | null;
  observacoes: string | null;
  ativo: boolean;
  idFornecedorIxc: number | null;
  /** Avisado de que o documento já existia no IXC, quis um fornecedor novo */
  fornecedorNovoNoIxc: boolean;
}

export interface BeneficiarioComResumo {
  beneficiario: BeneficiarioAvulso;
  quantidadePagamentos: number;
  /** Só o dinheiro que saiu: conta a pagar que o IXC deu por paga */
  totalPago: number;
  quantidadePagas: number;
  /** Lançado no IXC, esperando aprovação ou o pagamento */
  totalAguardando: number;
  quantidadeAguardando: number;
  quantidadeComErro: number;
  ultimoPagamento: string | null;
  /** Pagos em mãos antigos, que nunca viraram lançamento no caixa do IXC */
  pendentesNoCaixa: number;
}

/**
 * Um fornecedor do cadastro do IXC, como a tela de pagamentos avulsos do
 * módulo Contas a Pagar o mostra: o que existe lá, mais o que esta casa já
 * sabe sobre ele.
 */
export interface FornecedorParaPagar {
  idFornecedor: number;
  nome: string;
  nomeFantasia: string | null;
  cpfCnpj: string | null;
  tipoPessoa: string | null;
  email: string | null;
  telefone: string | null;
  cidadeIxc: number | null;
  ativo: boolean;
  /** Cadastro daqui, quando já existe. Null = nunca recebeu por este app. */
  beneficiarioId: string | null;
  quantidadePagamentos: number;
  ultimoPagamento: string | null;
  /** A categoria que o "Lançar conta" já abre marcada para ele. */
  categoriaId: string | null;
  categoriaNome: string | null;
}

export interface PaginaFornecedoresParaPagar {
  itens: FornecedorParaPagar[];
  /** Quantos há no filtro inteiro no IXC, não nesta página. */
  total: number;
  page: number;
  porPagina: number;
}

export interface PagamentoAvulso {
  id: string;
  beneficiarioId: string;
  data: string;
  /** Total: serviço + comissão de venda + extra */
  valor: string;
  descricao: string;
  contaContabil: number;
  vendas: number;
  valorPorVenda: string | null;
  comissaoVendas: string;
  valorExtra: string;
  descricaoExtra: string | null;
  forma: FormaPagamento;
  contaPagarId: string | null;
  caixaIxc: number | null;
  idLancamentoIxc: number | null;
  lancadoEm: string | null;
  lancadoManual: boolean;
  erroIxc: string | null;
  /**
   * Por que a categoria não ficou gravada no título (null = ficou). Vem só na
   * resposta de quem acabou de pagar — a etiqueta é presa ao número do IXC, e
   * esse passo pode falhar sozinho, com o dinheiro já a caminho.
   */
  avisoCategoria?: string | null;
  beneficiario?: { nome: string };
  contaPagar?: {
    id: string;
    status: StatusContaPagar;
    erro: string | null;
    idFnApagarIxc: number | null;
  } | null;
}

/** Cadastro salvo, mais o que não deu certo do lado do IXC (se algo). */
export interface BeneficiarioSalvo {
  beneficiario: BeneficiarioAvulso;
  /** null = correu tudo bem */
  avisoIxc: string | null;
}

/**
 * Um fornecedor que já existe no IXC com aquele CPF/CNPJ, com o que ele traz da
 * aba "Dados bancários" — é de lá que sai a chave que de fato paga.
 */
export interface FornecedorNoIxc {
  idFornecedor: number;
  nome: string;
  nomeFantasia: string | null;
  cpfCnpj: string | null;
  /** F | J | E, como o IXC guarda */
  tipoPessoa: string | null;
  email: string | null;
  telefone: string | null;
  cidadeIxc: number | null;
  ativo: boolean;
  banco: string | null;
  agencia: string | null;
  conta: string | null;
  chavePix: string | null;
  tipoChavePix: string | null;
}

/** O que já existe com aquele documento, aqui e no IXC. */
export interface ConsultaCpfCnpj {
  beneficiario: BeneficiarioAvulso | null;
  fornecedor: FornecedorNoIxc | null;
  /** Não deu para perguntar ao IXC agora — o cadastro não precisa parar */
  ixcIndisponivel: string | null;
}

// --- Diaristas: quem trabalha por dia e recebe por diária ---
/**
 * De onde o dinheiro sai. As duas viram conta a pagar no IXC: IXC paga pela
 * conta do banco, por PIX; EM_MAOS paga pela conta do caixa, em dinheiro.
 */
export type FormaPagamento = 'IXC' | 'EM_MAOS';

export interface Diarista {
  id: string;
  /** Razão social — é o nome que vai para a conta a pagar no IXC */
  nome: string;
  /** Como a pessoa é conhecida ("Deda pedreiro"); também é buscável */
  nomeFantasia: string | null;
  cpfCnpj: string | null;
  telefone: string | null;
  banco: string | null;
  agencia: string | null;
  conta: string | null;
  chavePix: string | null;
  tipoChavePix: string | null;
  valorDiaria: string | null;
  /** Quanto ganha por venda — diarista também é vendedor externo */
  valorPorVenda: string | null;
  formaPagamento: FormaPagamento;
  /**
   * Em que categoria os acertos dessa pessoa costumam entrar. Já vem marcada
   * na hora de pagar, e trocá-la lá regrava o padrão.
   */
  categoriaId: string | null;
  observacoes: string | null;
  ativo: boolean;
  idFornecedorIxc: number | null;
  /** Veio da importação de fornecedores "Estrangeiro", não do cadastro à mão */
  importadoDoIxc: boolean;
}

export interface DiaristaComResumo {
  diarista: Diarista;
  /** Diárias no histórico, pagas ou não */
  quantidadeDiarias: number;
  /** Só o dinheiro que saiu: conta a pagar que o IXC deu por paga */
  totalPago: number;
  quantidadePagas: number;
  /** Lançado no IXC, esperando aprovação ou o pagamento */
  totalAguardando: number;
  quantidadeAguardando: number;
  /** Contas a pagar recusadas pelo IXC */
  quantidadeComErro: number;
  ultimaDiaria: string | null;
  /** Diárias em mãos antigas, que nunca viraram lançamento no caixa do IXC */
  pendentesNoCaixa: number;
}

/** Como o cadastro novo se saiu do lado do IXC. */
export interface ResultadoNoIxc {
  /** null = não deu para criar; a pessoa está cadastrada só aqui por enquanto */
  idFornecedor: number | null;
  /** Ligado a um fornecedor que já existia lá, com o mesmo CPF/CNPJ */
  reaproveitado: boolean;
  /** Saiu com a marcação que faz o IXC reconhecê-lo como diarista */
  marcadoComoDiarista: boolean;
  /** Por que o fornecedor não foi criado (null = foi) */
  erro: string | null;
  /** Por que a chave PIX não foi para a aba "Dados bancários" (null = foi) */
  avisoPix: string | null;
}

/** O cadastro recém-criado e o que aconteceu com ele no IXC. */
export interface DiaristaCriado {
  diarista: Diarista;
  ixc: ResultadoNoIxc;
}

/** O que aconteceu ao apagar várias diárias de uma vez. */
export interface ResultadoLoteDiarias {
  total: number;
  sucesso: number;
  falhas: Array<{ id: string; erro: string }>;
}

export interface Diaria {
  id: string;
  diaristaId: string;
  data: string;
  quantidade: string;
  valorDiaria: string;
  /** Total: diárias + comissão de venda + extra */
  valor: string;
  descricao: string;
  vendas: number;
  valorPorVenda: string | null;
  comissaoVendas: string;
  valorExtra: string;
  descricaoExtra: string | null;
  forma: FormaPagamento;
  contaPagarId: string | null;
  /** Caixa do IXC de onde o dinheiro saiu (pagamento em mãos) */
  caixaIxc: number | null;
  /** Lançamento criado na movimentação financeira do IXC */
  idLancamentoIxc: number | null;
  lancadoEm: string | null;
  /** Alguém lançou no IXC à mão */
  lancadoManual: boolean;
  /** Por que a saída no caixa não saiu (null = sem pendência) */
  erroIxc: string | null;
  diarista?: { nome: string };
  contaPagar?: {
    id: string;
    status: StatusContaPagar;
    erro: string | null;
    idFnApagarIxc: number | null;
  } | null;
  /**
   * Recibo em mãos: null = ninguém coletou ainda; `assinadoEm` vazio = o link
   * existe e está esperando. `expiraEm` só vem na fila de assinaturas.
   */
  assinatura?: { assinadoEm: string | null; expiraEm?: string } | null;
}

/**
 * Como a assinatura foi feita. Desenhada com o dedo, ou escrita pelo sistema a
 * partir do nome, para quem não assina de próprio punho — o recibo diz qual
 * das duas, porque um papel que aparenta punho sem ser não prova nada.
 */
export type ModoAssinatura = 'DESENHADA' | 'DIGITADA';

/**
 * O recibo assinado de uma diária paga em mãos, como a tela de quem paga o vê.
 * `assinadoEm` vazio = o link está de pé, mas ninguém assinou ainda.
 */
export interface AssinaturaDiaria {
  token: string;
  expiraEm: string;
  assinadoEm: string | null;
  /**
   * Desde quando se espera outra assinatura, pedida lá de dentro.
   *
   * Com este e `assinadoEm` juntos, a assinatura que vale ainda é a antiga —
   * ela fica guardada até a nova chegar, porque o recibo dela pode já ser a
   * nota de um lançamento do caixa. Quem decide se a janela mostra o link ou o
   * comprovante é este campo, e não o outro.
   */
  recoletandoDesde: string | null;
  /** Quantas vezes a assinatura já foi refeita. */
  recoletas: number;
  nomeAssinante: string | null;
  assinaturaPng: string | null;
  modo: ModoAssinatura;
}

/**
 * O mesmo recibo do ponto de vista de quem recebeu — é o que a tela pública
 * mostra, e traz só o que sai impresso no papel.
 */
export interface ReciboPublico {
  quemPaga: { nome: string; cnpj: string | null };
  quemRecebe: { nome: string; cpfCnpj: string | null };
  valor: string;
  descricao: string;
  detalhamento: string | null;
  data: string;
  assinado: boolean;
  /**
   * Pediram outra assinatura lá de dentro.
   *
   * Durante a recoleta este e o `assinado` são verdade ao mesmo tempo — a
   * antiga fica guardada até a nova chegar —, e é este que decide se a tela
   * mostra a prancheta ou o comprovante.
   */
  recoletando: boolean;
  assinadoEm: string | null;
  assinaturaPng: string | null;
  modo: ModoAssinatura;
}

// ---------------------------------------------------------------------------
// Contas a pagar em aberto, lidas do IXC na hora (módulo Contas a Pagar)
// ---------------------------------------------------------------------------

/** Quando a conta nasceu na Folha: é a mesma dívida, não uma a mais. */
export interface OrigemNaFolha {
  tipo: TipoLancamento;
  contaId: string;
  beneficiario: string | null;
}

/**
 * A parcela escrita no próprio título — "29/36" no número da nota do IXC, ou
 * "(3/6)" na observação. Diferente de `ParcelaDoTitulo`, que é a contagem
 * deduzida por fornecedor e valor: esta não é palpite, está escrita lá.
 */
export interface MarcacaoDeParcela {
  posicao: number;
  total: number;
  fonte: 'nota' | 'observacao';
}

export interface ContaAberta {
  idFnApagar: number;
  documento: string | null;
  fornecedor: { id: number | null; nome: string };
  /** Valor do título */
  valor: number;
  /** O que falta pagar dele — pagamento parcial deixa os dois diferentes */
  valorAberto: number;
  emissao: string | null;
  vencimento: string | null;
  /** Negativo = venceu há tantos dias; null = sem vencimento no IXC */
  diasParaVencer: number | null;
  vencida: boolean;
  observacao: string | null;
  /** A parcela escrita no título, quando há uma. Null = não está escrita. */
  parcela: MarcacaoDeParcela | null;
  statusAuditoria: 'A' | 'R' | 'C' | null;
  /** De onde o título foi lançado para sair (`id_contas`). Null = não tem. */
  contaPagamento: number | null;
  /** A conta de despesa do IXC: terreno, veículo, equipamento, energia… */
  categoria: { id: number | null; nome: string | null };
  /**
   * A que se refere o débito, na classificação desta casa. É o eixo dos
   * relatórios. Null = ninguém classificou ainda.
   */
  classificacao: EtiquetaDaConta | null;
  /**
   * A fatura do cartão dividida pelas categorias das compras dentro dela.
   * Presente, é por ela que os relatórios somam, e não por `classificacao`.
   */
  rateio?: FatiaDoRateio[];
  origem: OrigemNaFolha | null;
  /** Tirada da lista por alguém. Continua devida e somada no resumo. */
  oculta?: boolean;
  /** O último pagamento mandado direto ao ModoBank por este título. */
  noBanco?: NoBancoDaConta;
}

/** Onde está o pagamento que este app mandou direto ao ModoBank. */
export interface NoBancoDaConta {
  situacao: 'ENVIANDO' | 'NO_BANCO' | 'AGUARDANDO_APROVACAO' | 'PAGO' | 'RECUSADO';
  forma: 'BOLETO' | 'PIX';
  valor: number;
  favorecido: string | null;
  erro: string | null;
  /** O banco pagou e a baixa no IXC ainda não saiu. */
  faltaBaixa: boolean;
  comComprovante: boolean;
  enviadoEm: string;
}

/** Um pedaço de título que se divide entre categorias (a fatura do cartão). */
export interface FatiaDoRateio {
  classificacao: EtiquetaDaConta | null;
  valor: number;
}

/** Por onde o dinheiro sai ao pagar um título do IXC. */
export type FormaDePagar = 'BANCO' | 'EM_MAOS';

/** O que aconteceu com o título no IXC depois de pagar. */
export interface ResultadoDoPagamento {
  idFnApagar: number;
  /** Passou pela auditoria agora, ou já estava aprovado antes. */
  aprovada: boolean;
  /** O IXC passou a considerar a conta quitada. */
  paga: boolean;
  /** O que o título devia. */
  valor: number;
  /** Quanto saiu do caixa: o valor menos o desconto. */
  valorPago: number;
  /** O desconto obtido por antecipar o pagamento. Zero no caso comum. */
  desconto: number;
  avisos: string[];
}

/** Quanto a empresa já pagou no mês, pelo contas a pagar do IXC. */
export interface PagamentosDoMes {
  /** "AAAA-MM" */
  mes: string;
  total: number;
  quantidade: number;
  /** Quanto se deixou de gastar no mês: a soma dos descontos obtidos */
  economia: number;
  lidoEm: string;
  /** false = a leitura bateu no teto e o total pode faltar coisa. */
  completo: boolean;
}

/** O pago de cada mês de um ano, de janeiro a dezembro. */
export interface PagamentosDoAno {
  ano: number;
  meses: Pick<PagamentosDoMes, 'mes' | 'total' | 'quantidade' | 'economia'>[];
  lidoEm: string;
  /** false = a leitura bateu no teto e janeiro pode faltar coisa. */
  completo: boolean;
}

/** Uma categoria de despesa do cadastro daqui. */
export interface CategoriaDespesa {
  id: string;
  nome: string;
  ativa: boolean;
  ordem: number;
  /** Quantas contas já foram etiquetadas com ela */
  emUso: number;
  /** A categoria de cima, quando esta é uma subcategoria */
  pai: { id: string; nome: string } | null;
  /** Tem subcategorias dentro dela — então ela é um grupo, e não uma folha */
  temFilhas: boolean;
}

/**
 * A etiqueta que um débito carrega, com o grupo em que ela mora.
 *
 * `grupo` é a categoria de cima ("Veículos") e `nome` é a subcategoria
 * ("Manutenção de veículos"): o dashboard soma pelo primeiro e destrincha pelo
 * segundo. Null quando a categoria não está dentro de nenhuma.
 */
export interface EtiquetaDaConta {
  id: string;
  nome: string;
  grupo: { id: string; nome: string } | null;
}

export interface FatiaDoResumo {
  quantidade: number;
  total: number;
}

export interface ResumoContasAbertas {
  quantidade: number;
  total: number;
  vencidas: FatiaDoResumo;
  venceEmSeteDias: FatiaDoResumo;
  demais: FatiaDoResumo;
  semVencimento: FatiaDoResumo;
}

/**
 * A leitura que o filtro daqui faz de um título: o que ele olhou, o que achou
 * em cada campo, e a conclusão. É o que deixa a tela responder "por que esta
 * conta aparece aqui?" sem depender de adivinhação.
 */
export interface AvaliacaoDoFiltro {
  aberta: boolean;
  motivo: { motivo: 'pago' | 'cancelado' | 'quitado'; campo: string } | null;
  olhou: Array<{ campo: string; valor: string; nota: string }>;
}

/** O título do IXC por inteiro, com a leitura do filtro. */
export interface DetalheDoTitulo {
  campos: Record<string, unknown>;
  filtro: AvaliacaoDoFiltro;
}

export interface ContasAbertas {
  contas: ContaAberta[];
  resumo: ResumoContasAbertas;
  /** Quando a lista foi lida do IXC — ela é de agora, não de um espelho */
  lidoEm: string;
  avisos: string[];
}

/**
 * Onde um título cai na sequência de parcelas de que ele faz parte.
 *
 * O IXC não guarda o vínculo entre as parcelas de uma compra — elas são
 * títulos soltos. Quando a numeração está escrita no título ("29/36" no número
 * da nota), é ela que vale; sem ela, a sequência é inferida de "mesmo
 * fornecedor, mesmo valor" — e aí a tela precisa dizer isso a quem lê. Ver
 * `fonte`.
 */
export interface ParcelaDoTitulo {
  /** 1 = a primeira da sequência */
  posicao: number;
  total: number;
  pagas: number;
  /** Quantas ainda não foram pagas — inclui esta, quando esta está aberta */
  faltam: number;
  valor: number;
  primeiroVencimento: string | null;
  ultimoVencimento: string | null;
  /**
   * De onde a contagem saiu: `nota` e `observacao` estão escritas no título —
   * são dado. `deducao` é palpite de mesmo fornecedor + mesmo valor.
   */
  fonte: 'nota' | 'observacao' | 'deducao';
}

export interface ParcelasEncontradas {
  /** `idFnApagar` → o lugar daquele título. Só os que estão em sequência. */
  titulos: Record<string, ParcelaDoTitulo>;
  avisos: string[];
}

/** Um caixa/conta do IXC, para configurar de onde sai o dinheiro em mãos. */
export interface CaixaIxc {
  id: number;
  nome: string;
  tipo: string | null;
}

export interface CaixasIxc {
  /** Tabela do IXC que respondeu (null = nenhuma encontrada) */
  tabela: string | null;
  caixas: CaixaIxc[];
  /** Código que está valendo hoje para o pagamento em mãos */
  emUso: number | null;
  nomeProcurado: string;
}

export interface Paginado<T> {
  itens: T[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface Resumo {
  total: number;
  ativos: number;
  inativos: number;
  salarioBaseMensal: string;
  /** Bônus fixos (todo mês) — já somados na folha base */
  bonusFixoMensal: string;
  folhaBaseMensal: string;
}

/**
 * Gasto mês a mês com quem não é da folha — diarista ou avulso. Os dois entram
 * pela data em que o dinheiro saiu, porque a conta a pagar deles nasce sem
 * competência.
 */
export interface SerieDeGasto {
  serie: {
    competencia: string;
    /** Gasto do mês: o que saiu mais o que ainda está a caminho */
    valor: number;
    /** Já saiu: conta a pagar que o IXC deu por paga */
    pago: number;
    /** Lançado no IXC, esperando aprovação ou o banco */
    aCaminho: number;
    /**
     * Não vai sair sozinho: conta reprovada, cancelada, recusada pelo IXC ou
     * apagada de lá. Fica fora do gasto, mas visível para alguém destravar.
     */
    travado: number;
    travadas: number;
    /** Pagamentos e pessoas por trás de `valor` (os travados não contam) */
    quantidade: number;
    pessoas: number;
  }[];
  total: number;
  totalPago: number;
  totalACaminho: number;
  totalTravado: number;
  quantidade: number;
}

/** Números da tela inicial. */
export interface Dashboard {
  competencia: string;
  funcionarios: {
    total: number;
    ativos: number;
    inativos: number;
    salarioBaseMensal: number;
    bonusFixoMensal: number;
    folhaBaseMensal: number;
    semPix: number;
  };
  folha: {
    total: number;
    pago: number;
    emAberto: number;
    comErro: number;
    quantidade: number;
    porStatus: { status: StatusContaPagar; quantidade: number; valor: number }[];
    porTipo: { tipo: TipoLancamento; quantidade: number; valor: number }[];
  };
  vales: {
    valesEmAberto: number;
    /** o que os funcionários ainda devem à empresa */
    saldoDevedor: number;
    /** o que a empresa ainda deve aos funcionários */
    saldoAPagar: number;
    descontoNaCompetencia: number;
    creditoNaCompetencia: number;
  };
  serie: { competencia: string; total: number; pago: number }[];
  /** Quantos meses as séries cobrem, contando a competência escolhida. */
  meses: number;
  /** O que foi gerado em cada mês, aberto por tipo de lançamento. */
  serieTipos: {
    competencia: string;
    salario: number;
    adiantamento: number;
    bonus: number;
    avulso: number;
    diaria: number;
    desconto: number;
  }[];
  diaristas: SerieDeGasto;
  /**
   * Pagamentos avulsos, contados pela data em que saíram: a conta a pagar deles
   * nasce sem competência, então agregar por competência perdia todos.
   */
  avulsos: SerieDeGasto;
  /** Comissão de venda paga no mês, some quem vende: fora da folha e dentro */
  vendas: {
    serie: {
      competencia: string;
      /** Comissão que saiu dentro do salário dos funcionários */
      funcionarios: number;
      /** Comissão paga a diaristas e beneficiários avulsos */
      foraDaFolha: number;
      total: number;
      /** Quantas vendas o total está resumindo */
      vendas: number;
    }[];
    total: number;
    vendas: number;
    /**
     * Venda lançada cujo pagamento ainda não saiu — fora da série.
     *
     * A comissão é o pagamento de uma venda: enquanto o dinheiro não saiu, o
     * que existe é intenção de pagar. Fica à parte para não sumir da tela:
     * venda que a empresa já deve não pode desaparecer.
     */
    aCaminho: { comissao: number; vendas: number };
  };
  impostos: ResumoImpostos;
  /**
   * O que a empresa gasta com gente. O INSS retido do trabalhador fica de
   * fora: é dinheiro dele passando pela conta da empresa.
   */
  custoPessoal: {
    competencia: string;
    folha: number;
    diaristas: number;
    encargos: number;
    total: number;
  }[];
  ultimasContas: ContaPagar[];
  ultimoSync: {
    recurso: string;
    status: 'EM_ANDAMENTO' | 'SUCESSO' | 'ERRO';
    totalLidos: number;
    iniciadoEm: string;
    concluidoEm: string | null;
  } | null;
}

export interface SyncResult {
  recurso: string;
  totalLidos: number;
  totalNovos: number;
  totalAtualizados: number;
}

/** Pessoa identificada no cadastro de fornecedor do IXC. */
export interface PessoaDoFornecedor {
  idFornecedor: number;
  nome: string;
  nomeFantasia: string | null;
  cpfCnpj: string | null;
  email: string | null;
  telefone: string | null;
  banco: string | null;
  agencia: string | null;
  conta: string | null;
  chavePix: string | null;
  tipoChavePix: string | null;
  /** Valor cru do campo que fez o registro entrar no filtro */
  valorFiltro: string;
  jaCadastrado: boolean;
}

export interface OcorrenciaCampo {
  valor: string;
  quantidade: number;
  exemplos: string[];
}

export interface PreviewFornecedores {
  campoIcms: string | null;
  valoresIsento: string[];
  tabelaBanco: string | null;
  totalFornecedoresAtivos: number;
  distribuicao: OcorrenciaCampo[];
  funcionarios: PessoaDoFornecedor[];
}

/** Resultado da importação de diaristas do cadastro de fornecedor. */
export interface SyncDiaristasResult extends SyncResult {
  campoTipoPessoa: string | null;
  /** Quem não entrou porque já está cadastrado como funcionário */
  ignoradosPorSerFuncionario: string[];
}

export interface PreviewDiaristas {
  campoTipoPessoa: string | null;
  valoresEstrangeiro: string[];
  tabelaBanco: string | null;
  totalFornecedoresAtivos: number;
  distribuicao: OcorrenciaCampo[];
  camposDisponiveis: string[];
  diaristas: Array<PessoaDoFornecedor & { jaEhFuncionario: boolean }>;
}

// ---------------------------------------------------------------------------
// Guias de imposto lidas do PDF da contabilidade
// ---------------------------------------------------------------------------
export type TipoGuia =
  | 'DARF_INSS'
  | 'FGTS'
  | 'DAS_SIMPLES'
  | 'DARE_ICMS'
  | 'PARCELAMENTO_SEFAZ'
  | 'OUTRA';

/**
 * O conjunto que a contabilidade manda todo mês, na ordem em que se lê. São
 * três fixos; o DARE do ICMS só aparece nos meses em que houve o que pagar —
 * daí "3 a 4 arquivos". A tela usa isto para dizer o que ainda falta do mês.
 */
export const GUIAS_DO_MES: TipoGuia[] = ['DARF_INSS', 'FGTS', 'DAS_SIMPLES'];

/**
 * Guias que existem em alguns meses só — a ausência não é pendência. O
 * parcelamento é a meia exceção: enquanto o acordo dura ele vem todo mês, e a
 * tela o cobra no mês seguinte a um que teve parcela.
 */
export const GUIAS_EVENTUAIS: TipoGuia[] = ['DARE_ICMS', 'PARCELAMENTO_SEFAZ', 'OUTRA'];

/**
 * O que o item representa no bolso da empresa. Somar tudo junto mente: o INSS
 * descontado do trabalhador só passa pela conta, e IRPJ/COFINS/ICMS são
 * imposto sobre faturamento, não sobre gente.
 */
export type ClasseTributo = 'FOLHA_PATRONAL' | 'FOLHA_RETIDO' | 'FATURAMENTO';

export const TIPO_GUIA_LABEL: Record<TipoGuia, string> = {
  DARF_INSS: 'DARF — INSS',
  FGTS: 'FGTS',
  DAS_SIMPLES: 'DAS — Simples Nacional',
  DARE_ICMS: 'DARE — ICMS',
  PARCELAMENTO_SEFAZ: 'Parcelamento — SEFAZ',
  OUTRA: 'Outra guia',
};

export const CLASSE_LABEL: Record<ClasseTributo, string> = {
  FOLHA_PATRONAL: 'Custo da empresa com pessoal',
  FOLHA_RETIDO: 'Retido do trabalhador (repasse)',
  FATURAMENTO: 'Tributo sobre faturamento',
};

export const CLASSE_CURTA: Record<ClasseTributo, string> = {
  FOLHA_PATRONAL: 'Patronal',
  FOLHA_RETIDO: 'Retido',
  FATURAMENTO: 'Faturamento',
};

export interface ItemGuia {
  id?: string;
  codigo: string | null;
  denominacao: string;
  valor: number;
  classe: ClasseTributo;
  /** O leitor não conhecia o código e chutou pela denominação. */
  classeIncerta?: boolean;
}

export interface Guia {
  id: string;
  tipo: TipoGuia;
  competencia: string;
  vencimento: string;
  valorTotal: number;
  numeroDocumento: string | null;
  cnpj: string | null;
  razaoSocial: string | null;
  trabalhadores: number | null;
  arquivoNome: string;
  itens: ItemGuia[];
  /**
   * A conta a pagar que esta guia virou. Null = ela ainda não está na fila de
   * pagamento — imposto que vence e não está na lista de ninguém.
   */
  contaPagar: {
    id: string;
    /** O título no IXC, que é por onde se acha a conta do outro lado */
    idFnApagarIxc: number | null;
    status: string;
    pagoEm: string | null;
  } | null;
  /** Vem só na resposta do lançamento: a conta que acabou de ser criada. */
  conta?: ContaDaGuia | null;
  /** Vem só no lançamento: por que a conta a pagar não saiu. */
  avisoConta?: string | null;
}

/** O que aconteceu ao transformar uma guia em conta a pagar. */
export interface ContaDaGuia {
  guiaId: string;
  contaPagarId: string;
  idFnApagarIxc: number | null;
  valor: number;
  vencimento: string;
  fornecedor: { id: number; nome: string };
  /** Como ela vai ser paga: o que veio impresso no PDF. */
  formaDePagamento: 'BOLETO' | 'PIX' | null;
  /** A conta já existia — a chamada não criou nada. */
  jaExistia: boolean;
  aviso: string | null;
}

/** O que o leitor entendeu do PDF, antes de alguém confirmar. */
export interface LeituraDaGuia {
  guia: {
    tipo: TipoGuia;
    competencia: string;
    vencimento: string;
    valorTotal: number;
    numeroDocumento: string | null;
    cnpj: string | null;
    razaoSocial: string | null;
    trabalhadores: number | null;
    itens: ItemGuia[];
    /** Como a guia se paga; null = o documento não trouxe (ou não se leu) o código. */
    pagamento?: { forma: 'BOLETO' | 'PIX' } | null;
  };
  arquivoNome: string;
  textoOriginal: string;
  divergencia: string | null;
  jaExiste: { id: string; competencia: string; valorTotal: number } | null;
  /** Lida da imagem do PDF (OCR): a tela pede para conferir cada número. */
  lidoDaImagem?: boolean;
}

// ---------------------------------------------------------------------------
// Férias — a previsão que a contabilidade manda todo mês, e a fila que sai dela
// ---------------------------------------------------------------------------

/** Onde a pessoa está em relação ao próprio prazo. */
export type SituacaoFerias = 'VENCIDA' | 'LIBERADA' | 'AGUARDANDO';

/** Férias já marcadas para alguém. */
export interface FeriasMarcada {
  id: string;
  inicio: string;
  fim: string;
  dias: number;
  observacao: string | null;
  /** Está de férias hoje. */
  emCurso: boolean;
}

export interface PessoaNaFila {
  itemId: string;
  ordem: number;
  codigo: string;
  nome: string;
  cargo: string | null;
  /** Cadastro daqui, quando o nome casou — dá para abrir a ficha. */
  funcionarioId: string | null;
  admissao: string | null;
  periodoInicio: string;
  periodoFim: string;
  dataLimite: string;
  diasDireito: number;
  diasAcumulados: number | null;
  situacao: SituacaoFerias;
  /** Dias até a data limite; negativo = já passou dela. */
  diasAteLimite: number;
  /** Dias até poder sair; 0 = já pode. */
  diasParaLiberar: number;
  ferias: FeriasMarcada | null;
}

export interface FilaDeFerias {
  previsao: {
    id: string;
    dataRelatorio: string;
    empresa: string | null;
    arquivoNome: string;
    diasDesdeORelatorio: number;
  } | null;
  fila: PessoaNaFila[];
  marcadas: PessoaNaFila[];
}

/** Uma pessoa como o leitor entendeu do PDF. */
export interface ItemPrevisaoLido {
  ordem: number;
  codigo: string;
  nome: string;
  cargo: string | null;
  admissao: string | null;
  periodoInicio: string;
  periodoFim: string;
  dataLimite: string;
  diasDireito: number;
  diasAcumulados: number | null;
  diasRestantes: number | null;
}

/** O que o leitor entendeu do PDF, antes de alguém confirmar. */
export interface LeituraDaPrevisao {
  previsao: {
    dataRelatorio: string;
    empresa: string | null;
    cnpj: string | null;
    mesesLimite: number | null;
    itens: ItemPrevisaoLido[];
    totalDeclarado: number | null;
  };
  arquivoNome: string;
  divergencia: string | null;
  jaExiste: { id: string; arquivoNome: string; itens: number } | null;
}

export interface ResumoImpostos {
  serie: {
    competencia: string;
    folhaPatronal: number;
    folhaRetido: number;
    faturamento: number;
  }[];
  total: {
    folhaPatronal: number;
    folhaRetido: number;
    faturamento: number;
  };
  guias: {
    id: string;
    tipo: TipoGuia;
    competencia: string;
    vencimento: string;
    valorTotal: number;
    trabalhadores: number | null;
  }[];
}

// ---------------------------------------------------------------------------
// Histórico do que já foi pago — a outra metade da mesma tabela do IXC
// ---------------------------------------------------------------------------

/**
 * O que o registro do IXC confirma sobre um pagamento — e o que nele não fecha.
 * É o motivo de a tela existir: "já pagou" é fácil de acreditar; o que precisa
 * de conferência é o que não bate.
 */
export interface ConferenciaDoPagamento {
  /** Nada a apontar: o IXC confirma o pagamento por inteiro e coerente */
  fecha: boolean;
  ressalvas: string[];
  /**
   * Alguém já olhou estas mesmas ressalvas e deu o pagamento por bom. A marca
   * vale para o texto conferido: ressalva nova no IXC, aviso de volta.
   */
  conferidoPor?: string | null;
  /** ISO */
  conferidoEm?: string | null;
}

export interface PagamentoFeito {
  idFnApagar: number;
  /** Saiu pelo ModoBank daqui e tem o comprovante do banco. */
  comprovanteDoBanco?: boolean;
  documento: string | null;
  fornecedor: { id: number | null; nome: string };
  /** Valor do título, como ele foi lançado */
  valor: number;
  /** Quanto saiu do caixa — com juros e multa, pode passar do valor do título */
  valorPago: number;
  /** O que ainda falta deste título: acima de zero = pagamento parcial */
  valorAberto: number;
  parcial: boolean;
  juros: number;
  multa: number;
  desconto: number;
  emissao: string | null;
  vencimento: string | null;
  /**
   * O dia em que o dinheiro saiu — o informado na baixa, quando ela pôde ser
   * lida. Ver `fonteDaData`.
   */
  pagoEm: string;
  /** O dia em que a baixa foi registrada no IXC (a coluna `campoDaBaixa`) */
  registradoEm: string;
  /** A hora desse registro ("11:45:31"), quando a coluna tem hora — ordena o mesmo dia */
  horaDoRegistro?: string | null;
  /**
   * De onde `pagoEm` saiu: `debito` = o dia do débito, gravado no próprio
   * título (o que a tela do IXC mostra como "Data pagamento"); `baixa` = o dia
   * informado na linha de baixa, que é o que a aba "Pagamentos" do IXC mostra;
   * `titulo` = o dia em que a baixa foi **registrada**, porque nenhum dos dois
   * estava disponível. É o que separa "pagou atrasado" de "lançou atrasado".
   */
  fonteDaData: 'debito' | 'baixa' | 'titulo';
  /** O número da linha de baixa no IXC, quando ela foi lida */
  baixaNoIxc: number | null;
  /** A coluna do IXC de onde a data da baixa saiu — é por ela que se procura lá */
  campoDaBaixa: string;
  /** A coluna que deu o dia do pagamento, quando ele veio do título */
  campoDoDia: string | null;
  /** 0 = pagou no dia, positivo = atrasado, negativo = adiantado, null = sem vencimento */
  diasDeAtraso: number | null;
  /** A parcela escrita no título, quando há uma. */
  parcela: MarcacaoDeParcela | null;
  formaPagamento: string | null;
  /** De qual conta/caixa o dinheiro saiu */
  caixa: { id: number | null; nome: string | null };
  baixadoPor: string | null;
  observacao: string | null;
  statusAuditoria: 'A' | 'R' | 'C' | null;
  /** O `status` cru do título: "A" com baixa é o status que ficou parado */
  statusNoIxc: string | null;
  /**
   * Se esse status é um dos que significam "pago" nesta base — nela é "F", não
   * o "P" da documentação. Quem decide é a API: uma segunda lista disso aqui
   * escreveria "baixado mesmo assim" em todo pagamento normal do IXC.
   */
  statusEhDePago: boolean;
  categoria: { id: number | null; nome: string | null };
  classificacao: EtiquetaDaConta | null;
  /** A fatura do cartão dividida pelas categorias das compras dentro dela. */
  rateio?: FatiaDoRateio[];
  origem: OrigemNaFolha | null;
  conferencia: ConferenciaDoPagamento;
}

export interface FatiaDePagamentos {
  quantidade: number;
  total: number;
}

export interface ResumoPagamentos {
  quantidade: number;
  /** Soma do que saiu do caixa */
  total: number;
  emDia: FatiaDePagamentos;
  emAtraso: FatiaDePagamentos;
  semVencimento: FatiaDePagamentos;
  parciais: FatiaDePagamentos;
  /** Com ressalva na conferência — é a fila de quem confere */
  comRessalva: FatiaDePagamentos;
  /** Juros e multa pagos: o preço do atraso, em dinheiro */
  jurosEMulta: number;
  desconto: number;
}

export interface HistoricoPagamentos {
  pagamentos: PagamentoFeito[];
  resumo: ResumoPagamentos;
  periodo: { de: string; ate: string };
  /** Quando a leitura foi feita — ela é de agora, não de um espelho */
  lidoEm: string;
  /** Como a lista foi obtida do IXC, por extenso */
  comoFoiLido: string;
  avisos: string[];
}

// --- Fechamento de caixa ---

export interface LancamentoDoCaixa {
  id: number;
  data: string;
  valor: number;
  historico: string;
  tipo: 'ENTRADA' | 'SAIDA';
  conferido: boolean;
  conferidoEm: string | null;
  /** Quantas fotos de nota há. As imagens vêm sob demanda, uma a uma. */
  qtdNotas: number;
  observacao: string | null;
  /**
   * Não entra na conta do que deve estar na gaveta.
   *
   * A saída de acerto: criada no IXC só para corrigir um saldo que já estava
   * errado lá, de um dinheiro que saiu da gaveta antes por outro caminho.
   * Continua na lista e na conferência — o que ela deixa de fazer é pesar no
   * saldo esperado.
   */
  foraDaGaveta: boolean;
  motivoForaDaGaveta: string | null;
  /**
   * Lançado no IXC depois do último fechamento, com data de um dia que ele já
   * tinha assinado. Pesa na gaveta de agora e entra no próximo fechamento.
   */
  depoisDoFechamento?: boolean;
}

/**
 * Uma linha do histórico: o retrato que a conferência copiou do lançamento.
 *
 * Vem daqui, e não do IXC — achar um pagamento de meses atrás varrendo lá seria
 * mês a mês de leitura. O preço é que só aparece o que passou pela conferência.
 */
export interface ItemDoHistorico {
  id: string;
  idLancamentoIxc: number;
  dataLancamento: string | null;
  valor: string | null;
  historico: string | null;
  observacao: string | null;
  conferidoEm: string | null;
  qtdNotas: number;
}

/** Uma saída de dia já passado que ainda espera conferência. */
export interface SaidaAtrasada {
  id: string;
  idLancamentoIxc: number;
  dataLancamento: string | null;
  valor: string | null;
  historico: string | null;
  observacao: string | null;
  qtdNotas: number;
}

/** O que se faz com o dinheiro que está na rua. */
export type TipoMovimentoDaRua = 'NOTA' | 'TROCO' | 'REFORCO';

/** Um acerto da conta de quem está com dinheiro da empresa. */
export interface MovimentoDaRua {
  id: string;
  entregaId: string;
  tipo: TipoMovimentoDaRua;
  valor: string;
  /** Dia em que aconteceu — não o dia em que foi digitado. */
  data: string;
  observacao: string | null;
  /** Quantas fotos de nota há neste acerto. */
  qtdNotas: number;
  /** Título gerado no IXC pela despesa desta nota. */
  idFnApagarIxc: number | null;
  contaPagarId: string | null;
  fornecedorNome: string | null;
  /** Dia em que o IXC deu a saída do gasto no caixa. */
  gastoPagoEm: string | null;
  createdAt: string;
}

/**
 * A conta de quem levou dinheiro da gaveta.
 *
 * Ela raramente se resolve de uma vez: leva 100, traz nota de 50, fica com 50
 * para a próxima compra. O `saldo` é o que ainda está com a pessoa.
 */
export interface ContaDaRua {
  id: string;
  caixaId: number;
  pessoa: string;
  /** A entrega que abriu a conta. */
  valor: string;
  entregueEm: string;
  motivo: string | null;
  /** Preenchido quando o saldo zerou. */
  baixadoEm: string | null;
  observacao: string | null;
  /** Quanto ainda está com a pessoa: entrega + reforços − notas − trocos. */
  saldo: number;
  movimentos: MovimentoDaRua[];
  createdAt: string;
}

/** O que aconteceu com a conta a pagar que a nota lançou. */
export interface DespesaDaPrestacao {
  contaPagarId: string;
  idFnApagarIxc: number | null;
  fornecedorNome: string;
  /** Null quando a baixa no IXC não saiu. */
  pagoEm: string | null;
  paga: boolean;
  valor: number;
  avisos: string[];
}

/** O acerto como o servidor o devolve. */
export interface MovimentoLancado {
  movimento: MovimentoDaRua;
  /** Quanto sobrou com a pessoa depois deste lançamento. */
  saldo: number;
  /** O saldo zerou e a conta se fechou. */
  acertada: boolean;
  despesa: DespesaDaPrestacao | null;
}

export interface FechamentoCaixa {
  id: string;
  caixaId: number;
  caixaNome: string;
  de: string;
  ate: string;
  totalEntradas: string;
  totalSaidas: string;
  lancamentos: number;
  conferidos: number;
  totalNaRua: string;
  saldoInicial: string;
  saldoFinal: string;
  /** O que se contou na gaveta. Null = fechado sem contar. */
  saldoContado: string | null;
  observacao: string | null;
  fechadoPor: string | null;
  createdAt: string;
}

export interface ExtratoDoCaixa {
  caixa: { id: number; nome: string };
  de: string;
  ate: string;
  lancamentos: LancamentoDoCaixa[];
  /**
   * Saídas por conferir de dias anteriores ao recorte.
   *
   * A nota do acerto da rua chega quando chega, e o acerto entra pelo dia em
   * que aconteceu — que já passou. Sem esta lista, a saída que ele cria ia para
   * a fila de conferir num dia que a tela não mostra mais, e ficava pendente
   * para sempre.
   */
  atrasados: SaidaAtrasada[];
  naRua: ContaDaRua[];
  resumo: {
    entradas: number;
    saidas: number;
    /**
     * As mesmas, sem os lançamentos tirados da conta da gaveta — é delas que
     * sai o saldo que o fechamento assina. As de cima são as da tela: um
     * lançamento fora da conta do saldo ainda é um movimento que aconteceu.
     */
    entradasNaGaveta: number;
    saidasNaGaveta: number;
    lancamentos: number;
    conferidos: number;
    /** Só as saídas: são elas que se confere uma a uma. */
    qtdSaidas: number;
    saidasConferidas: number;
    naRua: number;
    pessoasNaRua: number;
    /** Null = não há de onde partir; `fechadoAte` diz por qual dos dois motivos. */
    saldoInicial: number | null;
    /**
     * Até que dia este caixa já está conferido, ou null se nunca foi fechado.
     * Com `saldoInicial` nulo e este preenchido, o período pedido começa dentro
     * de um fechamento que já existe.
     */
    fechadoAte: string | null;
    entregueNoPeriodo: number;
    trocoNoPeriodo: number;
    /**
     * O que as saídas do IXC já descontam por conta da prestação: gasto que
     * saiu na entrega e voltou a sair como conta a pagar baixada no caixa.
     */
    gastoLancadoNoPeriodo: number;
    /**
     * De que dia a gaveta está sendo somada (AAAA-MM-DD) — o dia seguinte ao
     * último fechamento, seja qual for o `de` pedido.
     */
    gavetaDesde: string | null;
    /**
     * O que deve estar na gaveta agora. Null enquanto falta o inicial.
     *
     * Não depende do recorte: conta desde o último fechamento, mesmo que a
     * tela esteja mostrando só os últimos dias.
     */
    saldoEsperado: number | null;
  };
  fechamentos: FechamentoCaixa[];
}

/** Dinheiro que mudou de conta, como o registro daqui o guarda. */
export interface TransferenciaEntreContas {
  id: string;
  origemId: number;
  origemNome: string;
  destinoId: number;
  destinoNome: string;
  valor: string;
  data: string;
  historico: string;
  forma: string | null;
  /** As duas linhas criadas no IXC. Uma sem a outra = escrita pela metade. */
  idMovimOrigem: number | null;
  idMovimDestino: number | null;
  criadoPor: string | null;
  createdAt: string;
}

export interface CaixasDoFechamento {
  tabela: string | null;
  caixas: CaixaIxc[];
  /** O caixa configurado para o pagamento em mãos, quando há um. */
  emUso: number | null;
}

// ---------------------------------------------------------------------------
// RH — a estante de documentos
// ---------------------------------------------------------------------------

/** O que há numa pasta: quantos papéis, e quantos pedem atenção. */
export interface ResumoDaPasta {
  qtd: number;
  vencidos: number;
  aVencer: number;
  ultimoEm: string | null;
}

/** Uma pasta da estante: a de um funcionário, a da empresa, ou uma avulsa. */
export interface PastaRh extends ResumoDaPasta {
  id: string;
  nome: string;
  apelido: string | null;
  funcao: string | null;
  daEmpresa: boolean;
  /** A gaveta que guarda a pasta de cada funcionário. Só uma na estante. */
  dosFuncionarios: boolean;
  /**
   * Já tem item próprio no menu do RH — Empresa, Licitações, Notas Fiscais.
   * A estante parada não as repete; a busca continua achando.
   */
  temPortaPropria: boolean;
  funcionarioId: string | null;
  cpf: string | null;
  /** Vazio = pasta de primeiro nível, a que aparece na estante. */
  paiId: string | null;
  /** Quantas pastas ela tem dentro. */
  subpastas: number;
  /** Funcionário que já saiu da empresa. A pasta continua. */
  inativo: boolean;
  /** Criada à mão: o RH também a renomeia e a apaga. O ADMIN mexe em todas. */
  avulsa: boolean;
  /**
   * O nome foi escrito à mão e o cadastro deixou de mandar nele. Só o ADMIN
   * marca isso, e só ele desfaz.
   */
  nomeManual: boolean;
  /** O mesmo resumo, contando o que está nas subpastas. */
  naArvore: ResumoDaPasta;
}

export interface EstanteRh {
  pastas: PastaRh[];
  /** Os tipos já usados, para sugerir em vez de perguntar. */
  tipos: string[];
}

/**
 * Uma licitação: a pasta em que se monta o que vai ser entregue.
 *
 * Os documentos entram nela por cópia, e não por atalho — ela é a fotografia
 * do que foi mandado naquele dia, e renovar a certidão na pasta da empresa no
 * mês seguinte não reescreve o que já foi entregue.
 */
export interface Licitacao {
  id: string;
  nome: string;
  criadaEm: string;
  /** Quantos documentos já estão dentro dela. */
  qtd: number;
  vencidos: number;
  aVencer: number;
}

/** Um mês de notas fiscais: a pasta dele e o que há dentro. */
export interface MesDeNotas {
  /** A pasta — é dela que sai o zip, e é nela que os arquivos entram. */
  id: string;
  /** "AAAA-MM" */
  competencia: string;
  qtd: number;
  /** Quando o último arquivo entrou. Vazio no mês recém-aberto. */
  ultimoEm: string | null;
}

/** Onde um documento está no prazo dele. */
export type PrazoDoDocumento = 'sem-prazo' | 'vencido' | 'a-vencer' | 'em-dia';

/** Um documento guardado, sem o arquivo — ele vem por uma rota só dele. */
export interface DocumentoRh {
  id: string;
  pastaId: string;
  titulo: string;
  tipo: string;
  descricao: string | null;
  /** "AAAA-MM" quando o documento é de um mês (recibo de pagamento). */
  competencia: string | null;
  emitidoEm: string | null;
  valeAte: string | null;
  arquivoNome: string;
  arquivoTipo: string;
  arquivoTamanho: number;
  prazo: PrazoDoDocumento;
  criadoPor: string | null;
  createdAt: string;
  updatedAt: string;
}

/** Um recibo achado dentro do PDF da folha, e a pasta que ele parece ser. */
export interface ReciboDaFolha {
  paginas: number[];
  matricula: string;
  nome: string;
  cpf: string;
  cargo: string | null;
  pastaId: string | null;
  pastaNome: string | null;
  /** Como a pasta foi encontrada — para dar para discordar dela. */
  casouPor: 'cpf' | 'nome' | null;
  /** Este mês já está guardado nesta pasta: entraria repetido. */
  jaGuardado: boolean;
  /** O "Líquido a Receber" do recibo. Null = não deu para ler. */
  liquido: number | null;
  /** O "A receber na folha" de agora do dono do recibo (achado pelo CPF). */
  aReceberAtual: number | null;
  /** O que ele passa a ser ao guardar. Null = fica como está. */
  aReceberNovo: number | null;
  /** Por que não muda, ou por que muda sem a folha usar. */
  aReceberAviso: string | null;
  /** O bônus do 13º que o recibo vira. Null = é a folha do mês. */
  bonus13: {
    /** O valor do bônus que já existe (o PDF mandado de novo). */
    atual: number | null;
    /** O valor que ele passa a ter. Null = nada nasce nem muda. */
    novo: number | null;
    /** "AAAA-MM" da folha do quinto dia que o paga. */
    folha: string | null;
    aviso: string | null;
  } | null;
}

/** 1 = o adiantamento do 13º (novembro); 2 = a 2ª parcela (dezembro). */
export type ParcelaDo13 = 1 | 2;

export interface AnaliseDosRecibos {
  competencia: string;
  competenciaEscrita: string | null;
  /** De que parcela do 13º é o arquivo. Null = a folha do mês. */
  parcelaDo13: ParcelaDo13 | null;
  totalDePaginas: number;
  /** Páginas que não deram para reconhecer: contadas, não descartadas. */
  paginasSemDono: number[];
  /** O líquido vira o "A receber na folha" ao guardar: não, se o mês é velho. */
  atualizaAReceber: boolean;
  itens: ReciboDaFolha[];
}

export interface RecibosGuardados {
  competencia: string;
  parcelaDo13: ParcelaDo13 | null;
  /** O lançamento que isto virou no histórico. Null = nada foi guardado. */
  loteId: string | null;
  guardados: Array<{ pasta: string; nome: string }>;
  pulados: Array<{ nome: string; motivo: string }>;
  /** De quem o "A receber na folha" passou a ser o líquido do recibo. */
  aReceber: Array<{ nome: string; antes: string | null; depois: string }>;
  /** Recibos cujo dono ficou com o valor velho, e por quê. */
  semAtualizar: Array<{ nome: string; motivo: string }>;
  /** Atualizados, mas sem carteira assinada: a folha não usa o valor. */
  semCarteira: string[];
  atualizaAReceber: boolean;
  /** Os bônus do 13º lançados (ou com o valor acertado), e em que folha. */
  bonus: Array<{ nome: string; antes: string | null; depois: string; folha: string }>;
  /** Recibos do 13º que não viraram bônus, e por quê. */
  semBonus: Array<{ nome: string; motivo: string }>;
}

/** Uma vez em que o PDF do mês foi separado — e que dá para desfazer. */
export interface LoteDeRecibos {
  id: string;
  competencia: string;
  arquivoNome: string;
  /** Quantos entraram naquele dia. */
  quantidade: number;
  /** Quantos ainda estão guardados; menos que o de cima = alguém já apagou. */
  guardados: number;
  /** De que parcela do 13º é o lote. Null = a folha do mês. */
  parcelaDo13: ParcelaDo13 | null;
  /** Quantos bônus do 13º ele lançou. */
  bonus: number;
  criadoPor: string | null;
  createdAt: string;
}

/** Uma nota anexada a um título no IXC — a aba "Arquivos" da tela dele. */
export interface NotaDoTitulo {
  id: number;
  descricao: string;
  /** "png", "pdf" — é o que decide como o navegador abre o arquivo. */
  extensao: string;
  data: string | null;
  usuario: string | null;
}

// ---------------------------------------------------------------------------
// Segurança do Trabalho — a Análise Preliminar de Risco (APR)
// ---------------------------------------------------------------------------

/** O bloco a que um item do formulário pertence. */
export type CategoriaItemApr =
  | 'NORMA'
  | 'ATIVIDADE'
  | 'RISCO'
  | 'FERRAMENTA'
  | 'PROTECAO'
  | 'RELATO';

export type GravidadeApr = 'BAIXA' | 'MEDIA' | 'ALTA';

/** A resposta de uma pergunta do relato situacional. */
export type RespostaRelato = 'SIM' | 'NAO' | 'NAO_SE_APLICA';

export type StatusApr = 'RASCUNHO' | 'LIBERADA' | 'CANCELADA';

// A assinatura de um executante é a mesma coisa que a do recibo da diária,
// inclusive no modo: ver `ModoAssinatura`, mais acima.

/** O formulário em branco: o que se pergunta e o texto fixo que sai impresso. */
export interface ModeloApr {
  id: string;
  nome: string;
  titulo: string;
  tipoTrabalho: string;
  orientacoes: string;
  planoResgate: string;
  telefonesEmergencia: string;
  padrao: boolean;
  ativo: boolean;
}

/** Uma linha do formulário: um risco, um EPI, uma ferramenta, uma pergunta. */
export interface ItemApr {
  id: string;
  modeloId: string;
  categoria: CategoriaItemApr;
  texto: string;
  ordem: number;
  /** Marcar abre um campo de texto ("Outros, quais?"). */
  pedeDetalhe: boolean;
  /** Responder "Não" obriga a dizer o que foi feito a respeito. */
  exigeProvidencia: boolean;
  /** Já vem marcado na APR nova, para o técnico conferir em vez de marcar. */
  marcadoPorPadrao: boolean;
  ativo: boolean;
}

/** O formulário como a tela o desenha: o modelo e os blocos de itens ativos. */
export interface FormularioApr {
  modelo: ModeloApr;
  blocos: { categoria: CategoriaItemApr; itens: ItemApr[] }[];
}

/** O que foi marcado numa APR, com o texto que estava na tela na hora. */
export interface RespostaApr {
  id: string;
  itemId: string | null;
  categoria: CategoriaItemApr;
  texto: string;
  ordem: number;
  marcado: boolean;
  resposta: RespostaRelato | null;
  detalhe: string | null;
}

export interface ExecutanteApr {
  id: string;
  funcionarioId: string | null;
  nome: string;
  cpf: string | null;
  /** PNG em data URL. Vazio até a pessoa assinar. */
  assinaturaPng: string | null;
  assinadoEm: string | null;
  modo: ModoAssinatura;
  /**
   * Preenchido = a cópia do PDF já está em "Segurança do Trabalho", dentro da
   * pasta desta pessoa no RH. Vazio para quem não tem pasta na estante — o
   * terceirizado que apareceu no serviço.
   */
  documentoRhId: string | null;
}

/** Uma APR inteira, como a tela de detalhe a recebe. */
export interface Apr {
  id: string;
  numero: number;
  modeloId: string;
  modelo: { id: string; nome: string };
  status: StatusApr;

  empresaNome: string;
  empresaCnpj: string | null;
  titulo: string;
  tipoTrabalho: string;

  local: string;
  coordenador: string;
  previsaoInicio: string | null;
  previsaoFim: string | null;
  inicioEm: string;
  fimEm: string | null;
  prorrogacoes: number;
  motivoProrrogacao: string | null;

  descricaoEtapas: string;
  gravidade: GravidadeApr;

  orientacoes: string;
  planoResgate: string;
  telefonesEmergencia: string;

  criadoPorId: string | null;
  criadoPorNome: string;

  supervisorNome: string | null;
  supervisorAssinatura: string | null;
  supervisorEm: string | null;

  motivoCancelamento: string | null;
  canceladaEm: string | null;
  /**
   * Quando o PDF foi aberto pela primeira vez, ainda em rascunho. Null = ainda
   * não foi — e a liberação não passa sem isso (ver `pendencias`).
   */
  visualizouPdfEm: string | null;
  /**
   * Preenchido = o PDF já está na pasta da empresa, no RH. A cópia de cada
   * executante fica na pasta dele — ver `ExecutanteApr.documentoRhId`.
   */
  documentoRhId: string | null;

  /** A OS do IXC de que esta APR é. Null na avulsa, que só a Segurança do Trabalho abre. */
  osIxcId: number | null;
  /** O PDF na aba "Arquivos" da OS no IXC — vai ao liberar. */
  arquivoNaOsIxcId: number | null;
  arquivoNaOsEm: string | null;
  /** Por que o último envio do PDF à OS não foi. */
  arquivoNaOsErro: string | null;

  respostas: RespostaApr[];
  executantes: ExecutanteApr[];

  /** Os riscos marcados, já filtrados — é o que o cabeçalho mostra. */
  riscos: string[];
  /** As perguntas respondidas com "Não", com a providência de cada uma. */
  alertas: { pergunta: string; providencia: string | null }[];
  /** O que falta para liberar. Vazio quando já foi liberada. */
  pendencias: string[];
  /**
   * Só na resposta de uma gravação do rascunho: quantas assinaturas ela
   * desfez, porque a análise mudou depois de assinada.
   */
  assinaturasDesfeitas?: number;
}

/** A APR na listagem: só o que se lê de relance. */
export interface AprResumo {
  id: string;
  numero: number;
  status: StatusApr;
  local: string;
  coordenador: string;
  tipoTrabalho: string;
  gravidade: GravidadeApr;
  inicioEm: string;
  fimEm: string | null;
  prorrogacoes: number;
  criadoPorNome: string;
  supervisionada: boolean;
  arquivadaNoRh: boolean;
  /** A OS do IXC de que ela é. Null na avulsa. */
  osIxcId: number | null;
  /** O PDF já está na aba "Arquivos" da OS no IXC. */
  naOs: boolean;
  executantes: string[];
  assinaturasFaltando: number;
  riscos: string[];
  /** Quantas perguntas do relato foram respondidas com "Não". */
  alertas: number;
}

/** Quem pode entrar numa equipe. */
export interface PessoaDaEquipe {
  id: string;
  nome: string;
  apelido: string | null;
  cpf: string | null;
  funcao: string | null;
}

/** Na tela da Segurança do Trabalho: a pessoa, e se foi tirada da lista de executantes. */
export interface PessoaQuePodeExecutar extends PessoaDaEquipe {
  foraDasAprs: boolean;
}

/** O bloco de notas de quem está logado. */
export interface Agenda {
  texto: string;
  /** Última gravação, ou null enquanto o bloco nunca recebeu nada. */
  atualizadoEm: string | null;
}

// ---------------------------------------------------------------------------
// Cotações de preços — o que a casa compra, e por quanto, em cada fornecedor
// ---------------------------------------------------------------------------

/**
 * A unidade em que o produto é comprado. Ela mora no produto, e não no preço:
 * é isso que faz a comparação valer — todos os preços de um item falam da
 * mesma unidade.
 */
export type UnidadeProduto =
  | 'UN'
  | 'M'
  | 'KM'
  | 'CX'
  | 'ROLO'
  | 'PCT'
  | 'KG'
  | 'L'
  | 'PAR';

/** Quem vende material para a casa. Nada a ver com o fornecedor do IXC. */
export interface FornecedorCotacao {
  id: string;
  nome: string;
  nomeFantasia: string | null;
  cnpj: string | null;
  contato: string | null;
  telefone: string | null;
  email: string | null;
  site: string | null;
  observacao: string | null;
  ativo: boolean;
  /** Quantos produtos diferentes ele já cotou. */
  produtos: number;
  /** Em quantos deles ele é o mais barato hoje — é isto que diz de quem comprar. */
  maisBaratoEm: number;
  /** Quantas cotações ele tem no histórico. */
  cotacoes: number;
  createdAt: string;
  updatedAt: string;
}

/** O preço que vale hoje, de um fornecedor. */
export interface PrecoDoFornecedor {
  id: string;
  fornecedor: { id: string; nome: string; ativo: boolean };
  valor: number;
  /** "AAAA-MM-DD" — o dia em que o vendedor passou o preço. */
  data: string;
  quantidadeMinima: number | null;
  observacao: string | null;
  registradoPor: string | null;
  /** Quanto este custa a mais que o mais barato, por unidade. Zero no campeão. */
  aMaisQueOMenor: number;
}

/** Uma linha do histórico: toda cotação já lançada, valendo ou não. */
export interface CotacaoDoHistorico
  extends Omit<PrecoDoFornecedor, 'aMaisQueOMenor'> {
  /** É este o preço que vale hoje deste fornecedor? */
  vale: boolean;
}

export interface ProdutoCotado {
  id: string;
  nome: string;
  codigo: string | null;
  unidade: UnidadeProduto;
  observacao: string | null;
  ativo: boolean;
  /** Um por fornecedor — o mais recente dele —, do mais barato ao mais caro. */
  precos: PrecoDoFornecedor[];
  /** O primeiro de `precos`. Null = ninguém cotou este produto ainda. */
  maisBarato: PrecoDoFornecedor | null;
  /**
   * O que se deixa de gastar por unidade comprando do mais barato em vez do
   * mais caro. Null com um fornecedor só — não há escolha a fazer.
   */
  economia: { valor: number; percentual: number } | null;
  /** Quantas cotações há no histórico, e não só as que valem hoje. */
  cotacoes: number;
}

/** O produto com o histórico junto — o que a janela de detalhe recebe. */
export interface ProdutoCotadoDetalhado extends ProdutoCotado {
  historico: CotacaoDoHistorico[];
}

// ---------------------------------------------------------------------------
// Almoxarifado — o estoque lido do IXC e o caderno de ferramentas
// ---------------------------------------------------------------------------

/** Quanto há de um produto num almoxarifado. */
export interface SaldoNoAlmoxarifado {
  almoxId: number;
  almoxarifado: string;
  saldo: number;
  /** Do cadastro de mínimo/máximo do IXC. Null = ninguém definiu. */
  minimo: number | null;
  maximo: number | null;
  abaixoDoMinimo: boolean;
  /** É Perdas e Falhas: aparece, mas não soma no que a casa tem. */
  perdas?: boolean;
  /** É Saídas — o material que já foi embora. Não soma no que a casa tem. */
  saidas?: boolean;
}

/** Uma saída de material, como o histórico do produto a mostra. */
export interface SaidaDeEstoque {
  id: string;
  data: string;
  quantidade: number;
  unidade: string | null;
  almoxarifado: string;
  destino: string;
  quemPegou: string;
  observacao: string | null;
  transferenciaIxcId: number | null;
  registradoPor: string;
}

export interface HistoricoDeSaidas {
  saidas: SaidaDeEstoque[];
  /** Pra onde e quem já apareceram — o campo sugere. */
  destinos: string[];
  pessoas: string[];
}

/** Um item do estoque, com o saldo de cada almoxarifado. */
export interface ItemDeEstoque {
  produtoId: number;
  descricao: string;
  unidade: string | null;
  precoBase: number | null;
  ativo: boolean;
  /** `produtos.tipo`: P é patrimônio — anda peça por peça, cada uma com tombo, série e MAC. */
  tipo?: string;
  /** Um por almoxarifado, do maior saldo para o menor. */
  saldos: SaldoNoAlmoxarifado[];
  /** A soma de todos os almoxarifados — o "quanto a casa tem". */
  total: number;
  abaixoDoMinimo: boolean;
  semNenhum: boolean;
  /** Serviço: o IXC não soma entrada dele, e o negativo não é falta de material. */
  servico?: boolean;
}

export interface EstoqueNaTela {
  itens: ItemDeEstoque[];
  resumo: {
    itens: number;
    abaixoDoMinimo: number;
    semNenhum: number;
    /** Quanto vale o que está guardado, pelo preço base do cadastro do IXC. */
    valorEmEstoque: number;
  };
  /** Quando o IXC foi lido — a tela diz isso, porque o dado é de lá. */
  lidoEm: string;
  almoxarifados: Array<{ id: number; nome: string }>;
}

/** Um produto do estoque, como a janela de edição o mostra — lido agora do IXC. */
export interface ProdutoNoIxc {
  id: number;
  descricao: string;
  precoBase: number;
  ativo: boolean;
  unidadeId: number;
  unidade: string | null;
  tipo: string;
  /** "Controla estoque" no IXC — desligado, transferência e entrada não mexem no saldo. */
  controlaEstoque: boolean;
  /** O fiscal obrigatório que falta no cadastro ("o NCM"…) — sem ele o IXC não grava. */
  faltaFiscal: string[];
  saldos: ItemDeEstoque['saldos'];
  total: number;
}

/** Um movimento do IXC no rastreio, com o saldo que ficou depois dele. */
export interface MovimentoNoRastreio {
  id: number;
  data: string | null;
  /** "saída #159097", "transferência #2887", "OS ou comodato (…)". */
  referencia: string;
  quantidade: number;
  saldoDepois: number;
}

/** Em qual movimento o saldo de um produto ficou negativo num almoxarifado. */
export interface RastreioDoNegativo {
  saldoPelosMovimentos: number;
  movimentos: number;
  semEfeito: number;
  ficouNegativoEm: MovimentoNoRastreio | null;
  saidasDesde: MovimentoNoRastreio[];
  incompleto: boolean;
}

/** Um saldo negativo que o acerto zera. */
export interface NegativoParaAcertar {
  chave: string;
  produtoId: number;
  descricao: string;
  tipoProduto: string;
  almoxId: number;
  almoxarifado: string;
  almoxAtivo: boolean;
  saldo: number;
  quantidade: number;
  unidadeSigla: string;
  precoBase: number;
}

export interface NegativosNaTela {
  itens: NegativoParaAcertar[];
  deFora: Array<{
    chave: string;
    produtoId: number;
    descricao: string;
    almoxarifado: string;
    saldo: number;
    motivo: string;
  }>;
}

interface LinhaDoAcerto {
  chave: string;
  descricao: string;
  almoxarifado: string;
  quantidade: number;
  unidadeSigla: string;
}

/** O acerto dos negativos, rodando no servidor. */
export interface AndamentoDoAcerto {
  id: string;
  status: 'rodando' | 'terminou' | 'falhou';
  total: number;
  feitos: number;
  compras: number[];
  lancados: LinhaDoAcerto[];
  falharam: Array<LinhaDoAcerto & { motivo: string }>;
  zerados: number | null;
  aindaNegativos: LinhaDoAcerto[] | null;
  erro: string | null;
}

/** O cadastro de um almoxarifado — a tabela `almox` do IXC, e não o saldo. */
export interface AlmoxarifadoCadastro {
  id: number;
  descricao: string;
  /** 0 quando o sistema não enxerga o cadastro (não liberado). */
  filialId: number;
  filial: string | null;
  ativo: boolean;
  /**
   * O usuário do IXC do sistema está ligado a ele. Sem isso o IXC esconde o
   * cadastro da API — não dá para editar nem transferir para ele.
   */
  liberado: boolean;
  /** Quem está ligado a ele no IXC — o técnico dono, quando é de técnico. */
  usuarios: Array<{ id: number; nome: string; padrao: boolean }>;
}

/** Um equipamento (peça de patrimônio) de um produto num almoxarifado. */
export interface PecaDoProduto {
  patrimonioId: number;
  /** O tombo: o "Número do patrimônio" da casa. */
  numeroPatrimonial: string | null;
  numeroSerie: string | null;
  mac: string | null;
  situacao: string;
  /** Fora da prateleira (alocada, indisponível) ainda conta no saldo, mas não se move. */
  naPrateleira: boolean;
  /** De qual cliente veio, quando a última passagem pelas OS foi uma retirada. */
  veioDe: { cliente: string | null; osIxcId: number; em: string } | null;
}

/** Um produto com saldo num almoxarifado — o que "mover tudo" levaria. */
export interface ItemDoAlmoxarifado {
  produtoId: number;
  descricao: string;
  saldo: number;
  unidade: string | null;
}

/** Uma peça achada pelo código bipado, e onde ela está. */
export interface PecaAchada {
  patrimonioId: number;
  produtoId: number;
  descricao: string;
  numeroPatrimonial: string | null;
  mac: string | null;
  numeroSerie: string | null;
  /** 0 quando a peça não está em almoxarifado nenhum. */
  almoxId: number;
  almoxarifado: string;
  /** "disponível", "alocada", "em comodato"… */
  situacao: string;
  podeMover: boolean;
  /** Por que não dá para transferi-la agora — null quando dá. */
  impedimento: string | null;
}

/** Uma peça de patrimônio (ONU, roteador…) na prateleira de um almoxarifado. */
export interface PatrimonioDoAlmoxarifado {
  patrimonioId: number;
  produtoId: number;
  descricao: string;
  numeroPatrimonial: string | null;
  mac: string | null;
  numeroSerie: string | null;
  unidadeSigla: string;
}

/** O que um almoxarifado tem agora: o que vai por quantidade, peça a peça, e o que fica. */
export interface ConteudoDoAlmoxarifado {
  almoxId: number;
  nome: string;
  moviveis: Array<ItemDoAlmoxarifado & { unidadeSigla: string }>;
  patrimonios: PatrimonioDoAlmoxarifado[];
  /**
   * Saldo de patrimônio sem peça cadastrada (sem MAC nem número) — pode ir
   * pela quantidade, se pedirem. O motivo diz onde estão as peças dele.
   */
  semPeca: Array<ItemDoAlmoxarifado & { unidadeSigla: string; motivo: string }>;
  /** Serviço, produto sem unidade, patrimônio com peça presa — com o motivo. */
  deFora: Array<ItemDoAlmoxarifado & { motivo: string }>;
}

/** Uma linha do resultado de uma transferência: "40 UND" ou "nº 00123 · MAC …". */
export interface LinhaDaTransferencia {
  chave: string;
  descricao: string;
  detalhe: string;
}

/** Uma transferência de vários itens, rodando no servidor. */
export interface AndamentoDaTransferencia {
  id: string;
  de: { id: number; nome: string };
  para: { id: number; nome: string };
  transferenciaId: number;
  /** O dia dela no IXC, "AAAA-MM-DD" — hoje, ou o de antes que se escolheu. */
  data?: string;
  status: 'rodando' | 'terminou' | 'falhou';
  total: number;
  feitos: number;
  /** Recusados na primeira passada que estão sendo tentados de novo, um por vez. */
  tentandoDeNovo: number;
  movidos: LinhaDaTransferencia[];
  /** `jaSaiu`: o IXC deu erro, mas a origem relida já não tem — não se oferece de novo. */
  falharam: Array<LinhaDaTransferencia & { motivo: string; jaSaiu: boolean }>;
  deFora: Array<ItemDoAlmoxarifado & { motivo: string }>;
  restouNaOrigem: number | null;
  erro: string | null;
  iniciadoEm: string;
  terminadoEm: string | null;
}

/** As opções do formulário de almoxarifado. */
export interface OpcoesDoAlmoxarifado {
  filiais: Array<{ id: number; nome: string }>;
  /** Usuários do IXC ativos que são de um colaborador. */
  tecnicos: Array<{ id: number; nome: string }>;
  /** Todos os usuários ativos do IXC, para ligar alguém a um almoxarifado. */
  usuarios: Array<{ id: number; nome: string }>;
}

/** As escolhas dos formulários do estoque, lidas do IXC. */
export interface OpcoesDoEstoque {
  unidades: Array<{ id: number; sigla: string; descricao: string }>;
  almoxarifados: Array<{ id: number; nome: string; filialId: number; ativo: boolean }>;
  tiposDeDocumento: Array<{ id: number; nome: string }>;
  condicoesDePagamento: Array<{ id: number; nome: string }>;
  /** De onde vem o fiscal que falta quando ninguém escolhe outro modelo. */
  modeloFiscalPadrao: { id: number; nome: string };
}

/** A conferência do saldo no IXC depois de mexer nele. */
export interface ConferenciaDeSaldo {
  confere: boolean;
  antes: number;
  depois: number;
}

/** Uma peça em comodato, e onde ela está. */
export interface ItemEmComodato {
  id: number;
  produtoId: number;
  produto: string;
  quantidade: number;
  numeroSerie: string | null;
  mac: string | null;
  patrimonio: string | null;
  desde: string | null;
  almoxarifado: string | null;
  contratoId: number;
  plano: string | null;
  contratoStatus: string | null;
  clienteId: number | null;
  cliente: string;
  endereco: string | null;
}

export interface ComodatoNaTela {
  itens: ItemEmComodato[];
  porProduto: Array<{ produtoId: number; produto: string; quantidade: number; contratos: number }>;
  lidoEm: string;
}

/** Uma saída de ferramenta: quem levou, quando, e quando devolveu. */
export interface EmprestimoDeFerramenta {
  id: string;
  quem: string;
  funcionarioId: string | null;
  saiuEm: string;
  previsaoDeVolta: string | null;
  /** Null = ainda está na rua. */
  voltouEm: string | null;
  observacao: string | null;
  registradoPor: string | null;
  recebidoPor: string | null;
  /** Está fora e o dia combinado já passou. */
  atrasado: boolean;
  diasFora: number;
}

/** Uma ferramenta e a resposta que a tela existe para dar: com quem ela está. */
export interface Ferramenta {
  id: string;
  nome: string;
  patrimonio: string | null;
  descricao: string | null;
  ixcProdutoId: number | null;
  ativa: boolean;
  /** Null = está no almoxarifado. */
  comQuem: EmprestimoDeFerramenta | null;
  saidas: number;
}

/** Quem pode levar uma ferramenta. Só o que o campo precisa. */
export interface PessoaDoAlmoxarifado {
  id: string;
  nome: string;
  apelido: string | null;
}

// ---------------------------------------------------------------------------
// Conferência de estoque — o inventário na prateleira, lançado no IXC
// ---------------------------------------------------------------------------

export type SituacaoConferencia = 'EM_ANDAMENTO' | 'BATEU' | 'AJUSTADO' | 'INCOMPLETO' | 'DESFEITO';

/** Uma transferência ou compra que a conferência mandou ao IXC. */
export interface LancamentoDaConferencia {
  tipo: 'transferencia' | 'compra';
  motivo: string;
  ok: boolean;
  erro?: string;
  transferenciaId?: number | null;
  entradaId?: number | null;
  quantidade?: number;
  de?: { id: number; nome: string };
  para?: { id: number; nome: string };
  pecas?: Array<{ patrimonioId: number; identificacao: string }>;
  falharam?: Array<{ patrimonioId: number; identificacao: string; motivo: string }>;
  pecasCriadas?: string[];
  apagada?: boolean;
  desfeito?: boolean;
}

export interface ConferenciaDeEstoque {
  id: string;
  rodadaId: string;
  almoxId: number;
  almoxarifado: string;
  produtoId: number;
  descricao: string;
  unidade: string | null;
  patrimonio: boolean;
  sistema: number;
  contado: number;
  valorUnitario: number | null;
  situacao: SituacaoConferencia;
  /** Ainda lançando no IXC (ou desfazendo). */
  rodando: boolean;
  saldoDepois: number | null;
  lancamentos: LancamentoDaConferencia[];
  lancamentosDitos: string[];
  pendencias: string[];
  observacao: string | null;
  erro: string | null;
  conferidoPor: string;
  criadoEm: string;
  terminadoEm: string | null;
  desfeitoEm: string | null;
  desfeitoPor: string | null;
  podeDesfazer: boolean;
}

export interface RodadaDeInventario {
  id: string;
  nome: string;
  iniciadoEm: string;
  iniciadoPor: string;
  conferidos: number;
}

export interface RodadaEncerradaDeInventario extends RodadaDeInventario {
  encerradoEm: string;
  encerradoPor: string | null;
}

export interface PainelDaConferencia {
  rodada: RodadaDeInventario | null;
  /** Sem inventário aberto: o último que foi encerrado, para reabrir. */
  encerrada: RodadaEncerradaDeInventario | null;
  perdas: { id: number; nome: string; ativo: boolean } | null;
  almoxarifados: Array<{
    id: number;
    nome: string;
    ativo: boolean;
    liberado: boolean;
    /** Produtos com saldo lá (ou já conferidos lá nesta rodada). */
    itens: number;
    conferidos: number;
  }>;
}

export interface ItemParaConferir {
  produtoId: number;
  descricao: string;
  unidade: string | null;
  precoBase: number | null;
  patrimonio: boolean;
  controlaEstoque: boolean;
  saldo: number;
  conferencia: ConferenciaDeEstoque | null;
}

export interface ConferenciaDoAlmoxarifado {
  almox: { id: number; nome: string; ativo: boolean; liberado: boolean };
  rodada: RodadaDeInventario | null;
  lidoEm: string;
  itens: ItemParaConferir[];
  /** Ativo com "Controla estoque: Não": não se confere aqui, e não conta no progresso. */
  foraDaConferencia: Array<{ produtoId: number; descricao: string; saldo: number; unidade: string | null; motivo: string }>;
}

export interface PecaParaConferir {
  patrimonioId: number;
  numeroPatrimonial: string | null;
  mac: string | null;
  numeroSerie: string | null;
  identificacao: string;
  situacao: string;
  naPrateleira: boolean;
  identificada: boolean;
}

export interface ProdutoParaConferir {
  produtoId: number;
  descricao: string;
  unidade: string | null;
  unidadeId: number;
  precoBase: number;
  custoMedio: number;
  tipo: string;
  patrimonio: boolean;
  ativo: boolean;
  controlaEstoque: boolean;
  almox: { id: number; nome: string; ativo: boolean };
  perdas: { id: number; nome: string; ativo: boolean } | null;
  saldo: number;
  saldoEmPerdas: number;
  pecas: PecaParaConferir[] | null;
  impedimento: string | null;
  conferencias: ConferenciaDeEstoque[];
}

export interface ProdutoAchadoParaConferir {
  produtoId: number;
  descricao: string;
  patrimonio: boolean;
}

/** Um lembrete da aba Controle: quem deve a quem está logado, e quanto. */
export interface AReceber {
  id: string;
  pessoa: string;
  valor: number;
  observacao: string | null;
  /** Null = ainda deve. */
  recebidoEm: string | null;
  createdAt: string;
}

// ---------------------------------------------------------------------------
// Patrocínio — quem a ILNET patrocina. Cada patrocinado é um fornecedor do IXC:
// paga-se por conta a pagar, e o que já saiu é lido dos títulos dele lá.
// ---------------------------------------------------------------------------

/**
 * Fixo em dinheiro (todo mês), fixo em desconto na mensalidade da internet
 * (todo mês, sem dinheiro), ou avulso (de vez em quando, sem combinado).
 */
export type TipoDePatrocinio = 'FIXO' | 'DESCONTO' | 'AVULSO';

export interface Patrocinado {
  id: string;
  tipo: TipoDePatrocinio;
  nome: string;
  projeto: string | null;
  cpfCnpj: string | null;
  responsavel: string | null;
  telefone: string | null;
  email: string | null;
  instagram: string | null;
  cidade: string | null;
  /** Decimal do Prisma: chega como texto. No desconto, o tamanho do desconto. */
  valorMensal: string | null;
  inicio: string | null;
  fim: string | null;
  observacoes: string | null;
  ativo: boolean;
  /** O fornecedor do IXC por onde ele recebe */
  idFornecedorIxc: number | null;
  fornecedorNome: string | null;
  createdAt: string;
}

export type SituacaoDoContrato = 'ASSINADO' | 'AGUARDANDO' | 'VENCIDO' | 'SEM_CONTRATO';
export type SituacaoDoPagamento = 'PAGO' | 'EM_ABERTO';

export interface ResumoDosPagamentos {
  totalPago: number;
  quantidadePagos: number;
  /** Lançado no IXC e ainda não pago */
  totalEmAberto: number;
  ultimoPagamento: string | null;
}

export interface PatrocinadoNaLista {
  patrocinado: Patrocinado;
  contrato: SituacaoDoContrato;
  arquivos: number;
}

export type OrigemDoContrato = 'LINK' | 'ESCANEADO';

export interface ContratoDePatrocinio {
  id: string;
  origem: OrigemDoContrato;
  token: string | null;
  expiraEm: string | null;
  assinadoEm: string | null;
  nomeAssinante: string | null;
  modo: ModoAssinatura;
  arquivoNome: string | null;
  arquivoTipo: string | null;
  arquivoTamanho: number | null;
  createdAt: string;
  /** Só na consulta de um contrato (a janela do link) */
  assinaturaPng?: string | null;
}

export interface ArquivoDoPatrocinado {
  id: string;
  titulo: string;
  arquivoNome: string;
  arquivoTipo: string;
  arquivoTamanho: number;
  createdAt: string;
}

/** A nota de recebimento que o patrocinado assina por um pagamento. */
export interface NotaDeRecebimento {
  id: string;
  patrocinadoId: string;
  idFnApagar: number;
  token: string;
  expiraEm: string;
  /** Decimal do Prisma: chega como texto */
  valor: string;
  referente: string;
  vencimento: string | null;
  pagoEm: string | null;
  nomePatrocinado: string;
  assinadoEm: string | null;
  nomeAssinante: string | null;
  modo: ModoAssinatura;
  baixadaEm: string | null;
  baixadaPor: string | null;
  createdAt: string;
  /** Só na consulta de uma nota (a janela do link) */
  assinaturaPng?: string | null;
}

/** As abas da tela de notas. */
export type SituacaoDaNota = 'A_BAIXAR' | 'AGUARDANDO' | 'BAIXADAS';

export interface NotaNaAba extends NotaDeRecebimento {
  patrocinado: { id: string; nome: string; telefone: string | null; responsavel: string | null };
}

export interface NotasDoPatrocinio {
  situacao: SituacaoDaNota;
  notas: NotaNaAba[];
  contagem: Record<SituacaoDaNota, number>;
}

/** A nota como a tela pública (sem login) a mostra. */
export interface NotaPublica {
  empresa: { nome: string; cnpj: string | null };
  patrocinado: { nome: string; cpfCnpj: string | null; projeto: string | null };
  quemAssina: string;
  /** A frase que sai no papel — o que a assinatura confirma */
  declaracao: string;
  valor: string;
  referente: string;
  vencimento: string | null;
  pagoEm: string | null;
  assinado: boolean;
  assinadoEm: string | null;
  assinaturaPng: string | null;
  nomeAssinante: string | null;
  modo: ModoAssinatura;
}

/** Um título do fornecedor no IXC, visto como pagamento ao patrocinado. */
export interface PagamentoAoPatrocinado {
  idFnApagar: number;
  situacao: SituacaoDoPagamento;
  /** Pago: o que saiu. Em aberto: o que falta pagar. */
  valor: number;
  vencimento: string | null;
  pagoEm: string | null;
  descricao: string | null;
  documento: string | null;
  /** A nota de recebimento deste pagamento, quando já se pediu uma */
  nota: NotaDeRecebimento | null;
}

export interface FichaDoPatrocinado {
  patrocinado: Patrocinado;
  contrato: SituacaoDoContrato;
  contratos: ContratoDePatrocinio[];
  arquivos: ArquivoDoPatrocinado[];
  pagamentos: PagamentoAoPatrocinado[];
  resumo: ResumoDosPagamentos;
  /** O IXC não deixou ler os pagamentos: o motivo */
  avisoPagamentos: string | null;
}

/** Um fornecedor do IXC achado na busca, e de quem ele já é. */
export interface FornecedorParaPatrocinio {
  idFornecedor: number;
  nome: string;
  nomeFantasia: string | null;
  cpfCnpj: string | null;
  patrocinado: { id: string; nome: string } | null;
}

export type SituacaoDoMes = 'PAGO' | 'EM_ABERTO' | 'PARCIAL' | 'FALTA' | 'SEM_PAGAMENTO';

/** Um patrocinado ativo no mês escolhido. */
export interface LinhaDosPagamentos {
  patrocinado: PatrocinadoDoMes;
  mes: { pago: number; emAberto: number; pagamentos: PagamentoAoPatrocinado[] };
  situacao: SituacaoDoMes;
  /** De sempre, não só do mês */
  resumo: ResumoDosPagamentos;
  /** O IXC não deixou ler os títulos deste fornecedor */
  erro: string | null;
}

export type PatrocinadoDoMes = Pick<
  Patrocinado,
  | 'id'
  | 'tipo'
  | 'nome'
  | 'projeto'
  | 'telefone'
  | 'valorMensal'
  | 'inicio'
  | 'fim'
  | 'idFornecedorIxc'
  | 'fornecedorNome'
>;

export interface PagamentosDoPatrocinio {
  /** "AAAA-MM" */
  mes: string;
  /** O fixo em dinheiro e o avulso */
  linhas: LinhaDosPagamentos[];
  /** O desconto na mensalidade: não sai dinheiro, e fica à parte */
  descontos: PatrocinadoDoMes[];
  totais: { combinado: number; pago: number; emAberto: number; faltam: number; desconto: number };
}

export type BlocoDoContrato =
  | { tipo: 'secao'; texto: string }
  | { tipo: 'item'; texto: string }
  | { tipo: 'paragrafo'; texto: string };

/** O contrato como a tela pública (sem login) o mostra. */
export interface ContratoPublico {
  empresa: { nome: string; cnpj: string | null };
  patrocinado: { nome: string; cpfCnpj: string | null; projeto: string | null };
  quemAssina: string;
  /** Diz se o valor do mês é dinheiro ou desconto na mensalidade */
  tipo: TipoDePatrocinio;
  valorMensal: string | null;
  inicio: string | null;
  fim: string | null;
  texto: string;
  assinado: boolean;
  assinadoEm: string | null;
  assinaturaPng: string | null;
  nomeAssinante: string | null;
  modo: ModoAssinatura;
}
