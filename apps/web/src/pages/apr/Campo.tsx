import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Suspense, useEffect, useState, type ReactNode } from 'react';
import { Link, Navigate, NavLink, Outlet, useNavigate, useParams } from 'react-router-dom';
import {
  IconeBomba,
  IconeOs,
  IconeCapacete,
  IconeChecklist,
  IconeTrofeu,
  type Icone,
} from '../../components/icones';
import { PainelDePontos } from '../../components/PainelDePontos';
import { Aviso, Carregando, Selo } from '../../components/ui';
import { api, mensagemErro } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import {
  abreAnaliseDeRisco,
  cartoesDoColaborador,
  useInicioDoColaborador,
} from '../../lib/colaborador';
import {
  GRAVIDADE_LABEL,
  GRAVIDADE_TOM,
  STATUS_APR_LABEL,
  STATUS_APR_TOM,
} from '../../lib/status';
import type { MinhasOs, OsAberta } from '../../lib/os';
import type { Apr, AprResumo } from '../../lib/types';
import {
  FormularioDeAbastecimento,
  type DadosDoAbastecimento,
  type VeiculosDoResponsavel,
} from '../pontos/Abastecimento';
import { type MinhaPontuacao, TelaDaMinhaPontuacao } from '../pontos/MinhaPontuacao';
import { DetalheApr } from './DetalheApr';
import { FormularioApr } from './FormularioApr';
import { TelaProtegida } from '../../components/TelaProtegida';

/**
 * A tela do colaborador — e, para o técnico de campo, a única que ele vê do
 * sistema inteiro.
 *
 * Sem barra lateral, sem escolha de módulo, sem nada além do que é da pessoa:
 * a pontuação dela, o abastecimento do veículo que está no nome dela, e a
 * análise de risco do serviço. O login de TECNICO cai aqui e não sai daqui;
 * qualquer outro endereço o traz de volta (ver o `App.tsx`), e o servidor
 * recusa o resto por conta própria (ver o `ModulosGuard`).
 *
 * É o mesmo login do sistema, e não um login a mais: quem a pessoa é vem do
 * vínculo do login com o cadastro. Quem trabalha nos módulos também chega
 * aqui, pelo cartão "Minha área" da tela de módulos.
 */
export function Campo() {
  const { usuario, logout } = useAuth();
  const navigate = useNavigate();

  function sair() {
    logout();
    navigate('/login');
  }

  return (
    <div className="min-h-screen bg-fundo">
      <header className="sticky top-0 z-20 border-b border-tinta-200 bg-papel/95 backdrop-blur">
        {/* pr-14: o bloco de notas fica na quina da tela, e numa janela
            estreita ele cairia em cima do "Sair". */}
        <div className="mx-auto flex w-full max-w-3xl items-center justify-between gap-3 py-3 pl-4 pr-14">
          <NavLink to="/campo" className="flex items-center gap-2.5">
            <img
              src="/logo-ilnet.png"
              alt="ilnet"
              width={92}
              height={57}
              className="h-auto w-[72px]"
            />
            <span className="hidden text-[10px] font-medium uppercase tracking-[0.18em] text-tinta-400 sm:block">
              Minha área
            </span>
          </NavLink>

          <div className="flex min-w-0 items-center gap-2">
            {/* Quem também trabalha nos módulos volta para eles por aqui. O
                técnico não tem para onde voltar: esta é a tela dele. */}
            {usuario && usuario.role !== 'TECNICO' && (
              <NavLink
                to="/modulos"
                className="shrink-0 text-[13px] font-medium text-brand-700 hover:underline dark:text-brand-300"
              >
                Módulos
              </NavLink>
            )}
            <NavLink
              to="/campo/minha-conta"
              className="max-w-[9rem] truncate text-[13px] font-medium text-tinta-600 hover:text-tinta-900"
              title="Minha conta"
            >
              {usuario?.nome}
            </NavLink>
            <button
              onClick={sair}
              className="rounded-lg border border-tinta-200 px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-tinta-500 transition hover:border-tinta-300 hover:text-tinta-800"
            >
              Sair
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-3xl px-4 py-5">
        {/* A tela vem sob demanda (`telaSobDemanda`) e o erro dela fica nela: o
            menu fica de pé enquanto ela chega, e se ela quebrar. */}
        <TelaProtegida>
          <Suspense fallback={<Carregando />}>
            <Outlet />
          </Suspense>
        </TelaProtegida>
      </main>
    </div>
  );
}

/**
 * A primeira coisa que o colaborador vê: o que é dele, em cartões grandes.
 *
 * - **Minha pontuação** — só a dele, quando o login está ligado ao cadastro;
 * - **Abastecimento** — só quando algum veículo da frota está no nome dele;
 * - **Pontuar** — para o coordenador;
 * - **Ordens de serviço** — as OS dele no IXC: o aparelho que instala, o que
 *   retira e o material que gasta;
 * - **Análise de risco** — a de sempre, para quem já a abria. O coordenador
 *   não a vê: pontuar é o serviço dele, e subir no poste não.
 *
 * As três primeiras o administrador marca login a login, junto dos módulos.
 *
 * O que não é da pessoa nem aparece: um cartão que leva a um "isto não é seu"
 * é pior que cartão nenhum.
 */
export function CampoInicio() {
  const { usuario } = useAuth();
  const inicio = useInicioDoColaborador();
  const colaborador = inicio.data?.colaborador ?? null;
  const cartoes = cartoesDoColaborador(inicio.data, usuario);
  // Quem coordena não vê a APR mesmo quando o cartão de pontuar não
  // aparece aqui — ele some por estar repetido no módulo, e não por a
  // pessoa ter deixado de pontuar.
  const apr = abreAnaliseDeRisco(usuario) && !cartoes.coordena;

  const nome = colaborador?.nome ?? usuario?.nome.split(' ')[0] ?? '';

  return (
    <div className="space-y-5">
      <div>
        <p className="eyebrow mb-1">Minha área</p>
        <h1 className="titulo-pagina">Olá, {nome}</h1>
      </div>

      {inicio.isLoading && <Carregando texto="Carregando…" />}

      {inicio.isError && <Aviso tom="erro">{mensagemErro(inicio.error)}</Aviso>}

      {inicio.isSuccess && cartoes.faltaLigar && (
        <Aviso tom="atencao">
          Seu login ainda não está ligado ao seu cadastro de funcionário, e por isso a
          sua pontuação e as suas ordens de serviço não aparecem. Peça ao
          administrador para ligar, na tela de Usuários.
        </Aviso>
      )}

      {!inicio.isLoading && (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          {cartoes.pontuacao && (
            <CartaoDaArea
              para="/campo/pontuacao"
              icone={IconeTrofeu}
              tom="bg-amber-400/15 text-amber-600 dark:text-amber-300"
              titulo="Minha pontuação"
              descricao="Seus pontos do mês, o motivo de cada um e em que lugar você está"
            />
          )}
          {cartoes.abastecimento && (
            <CartaoDaArea
              para="/campo/abastecimento"
              icone={IconeBomba}
              tom="bg-sky-500/15 text-sky-600 dark:text-sky-300"
              titulo="Abastecimento"
              descricao="O km ou o horímetro e a foto da nota do posto, no veículo que está com você"
            />
          )}
          {cartoes.pontuar && (
            <CartaoDaArea
              para="/campo/pontuar"
              icone={IconeChecklist}
              tom="bg-emerald-500/15 text-emerald-600 dark:text-emerald-300"
              titulo="Pontuar"
              descricao="Dar ou tirar pontos dos funcionários, com o motivo e a foto"
            />
          )}
          {cartoes.os && (
            <CartaoDaArea
              para="/campo/os"
              icone={IconeOs}
              tom="bg-sky-500/15 text-sky-600 dark:text-sky-300"
              titulo="Ordens de serviço"
              descricao="O aparelho que instalou, o que retirou e o material que gastou em cada OS"
            />
          )}
          {apr && (
            <CartaoDaArea
              para="/campo/aprs"
              icone={IconeCapacete}
              tom="bg-rose-500/15 text-rose-600 dark:text-rose-300"
              titulo="Análise de risco"
              descricao="A APR que vem com cada OS: preencher, colher as assinaturas e encerrar"
            />
          )}
        </div>
      )}

      {inicio.isSuccess && !cartoes.algum && !apr && !cartoes.faltaLigar && (
        <p className="text-sm text-tinta-500">Por enquanto não há nada para você aqui.</p>
      )}
    </div>
  );
}

/** Um cartão da tela inicial: grande, para o dedo. */
function CartaoDaArea({
  para,
  icone: Icone,
  tom,
  titulo,
  descricao,
}: {
  para: string;
  icone: Icone;
  tom: string;
  titulo: string;
  descricao: string;
}) {
  return (
    <Link to={para} className="card card-hover flex items-start gap-3.5 p-4 sm:flex-col sm:p-5">
      <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${tom}`}>
        <Icone className="h-5 w-5" />
      </span>
      <span className="min-w-0">
        <span className="block font-display text-[16px] font-semibold text-tinta-900">{titulo}</span>
        <span className="mt-1 block text-[13px] leading-snug text-tinta-500">{descricao}</span>
      </span>
    </Link>
  );
}

/** A volta para a tela inicial, no alto de cada uma das três. */
export function VoltarAoInicio({ children }: { children?: ReactNode }) {
  const { usuario } = useAuth();
  // Quem trabalha nos módulos chegou pelo cartão de lá, e volta para lá.
  const tecnico = usuario?.role === 'TECNICO';
  return (
    <Link
      to={tecnico ? '/campo' : '/modulos'}
      className="mb-4 inline-flex items-center gap-1 text-sm font-medium text-tinta-500 hover:text-tinta-800"
    >
      ‹ {children ?? (tecnico ? 'Minha área' : 'Módulos')}
    </Link>
  );
}

/** A pontuação de quem entrou, pelo login — só a dele. */
export function CampoPontuacao() {
  return (
    <>
      <VoltarAoInicio />
      <TelaDaMinhaPontuacao
        chave={['colaborador', 'pontuacao']}
        buscar={async (competencia) =>
          (await api.get<MinhaPontuacao>('/colaborador/pontuacao', { params: { competencia } })).data
        }
        buscarFoto={async (lancamentoId) =>
          (await api.get<{ foto: string }>(`/colaborador/pontuacao/${lancamentoId}/foto`)).data.foto
        }
      />
    </>
  );
}

/**
 * O painel de pontuar do coordenador, pelo login: o mesmo do portal e o mesmo
 * do administrador, com a API da tela do colaborador — que só atende o login
 * com "Pontuar" marcado.
 */
export function CampoPontuar() {
  return (
    <>
      <VoltarAoInicio />
      <p className="eyebrow mb-1">Pontuação</p>
      <h1 className="titulo-pagina mb-4">Pontuar</h1>
      <PainelDePontos cliente={api} base="/colaborador/pontos" />
    </>
  );
}

/**
 * O abastecimento pelo login. O veículo vem do vínculo que já existe (o
 * responsável dele, na aba Veículos): a pessoa só põe o km e a foto da nota, e
 * ficam gravados o login, o colaborador, o veículo, a data e a hora.
 */
export function CampoAbastecimento() {
  return (
    <>
      <VoltarAoInicio />
      <FormularioDeAbastecimento
        chave={['colaborador', 'abastecimento']}
        buscar={async () =>
          (await api.get<VeiculosDoResponsavel>('/colaborador/abastecimento')).data
        }
        lancar={async (dados: DadosDoAbastecimento) =>
          (await api.post('/colaborador/abastecimento', dados)).data
        }
        foto={async (id) =>
          (await api.get<{ foto: string }>(`/colaborador/abastecimento/${id}/foto`)).data.foto
        }
      />
    </>
  );
}

/**
 * As análises de risco: o botão de abrir a APR do serviço, e as dele.
 *
 * A lista existe por três motivos concretos, e nenhum deles é histórico: um
 * rascunho interrompido precisa de onde ser retomado, uma APR liberada precisa
 * de onde ser encerrada no fim do dia, e o papel precisa de onde ser mostrado a
 * quem o pedir na obra.
 */
export function CampoAprs() {
  const navigate = useNavigate();
  const { usuario } = useAuth();
  // O técnico não abre APR solta: ela vem com a OS (pedido de 24/11/2026).
  const tecnico = usuario?.role === 'TECNICO';

  const lista = useQuery({
    queryKey: ['aprs', 'minhas'],
    queryFn: async () =>
      (await api.get<AprResumo[]>('/apr', { params: { minhas: true } })).data,
  });

  const aprs = lista.data ?? [];
  const emExecucao = aprs.filter(emExecucaoAgora);
  const rascunhos = aprs.filter((a) => a.status === 'RASCUNHO');
  const resto = aprs.filter((a) => a.status !== 'RASCUNHO' && !emExecucaoAgora(a));

  // O que está em andamento vem antes do que falta começar: com muita OS na
  // caixa, a lista "A preencher" empurrava a APR do serviço em curso para o
  // fim da tela, justo quando o técnico precisa dela para encerrar.
  return (
    <div className="space-y-6">
      <VoltarAoInicio />
      {!tecnico && (
        <button
          type="button"
          onClick={() => navigate('/campo/nova')}
          className="btn btn-primario w-full justify-center gap-2.5 py-5 text-base"
        >
          <IconeCapacete className="h-5 w-5" />
          Nova análise de risco
        </button>
      )}

      {lista.isLoading && <Carregando texto="Carregando…" />}

      {lista.isError && (
        <p className="rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {mensagemErro(lista.error)}
        </p>
      )}

      {emExecucao.length > 0 && (
        <section>
          <h2 className="eyebrow mb-2">Em execução · {emExecucao.length}</h2>
          <div className="space-y-2">
            {emExecucao.map((a) => (
              <CartaoEmExecucao key={a.id} apr={a} />
            ))}
          </div>
        </section>
      )}

      {rascunhos.length > 0 && (
        <section>
          <h2 className="eyebrow mb-2">Em preenchimento</h2>
          <div className="space-y-2">
            {rascunhos.map((a) => (
              <CartaoApr key={a.id} apr={a} />
            ))}
          </div>
        </section>
      )}

      {tecnico && <AprsDasMinhasOs />}

      {resto.length > 0 && (
        <section>
          <h2 className="eyebrow mb-2">Análises registradas</h2>
          <div className="space-y-2">
            {resto.map((a) => (
              <CartaoApr key={a.id} apr={a} />
            ))}
          </div>
        </section>
      )}

      {!lista.isLoading && aprs.length === 0 && (
        <div className="rounded-2xl border border-dashed border-tinta-300 px-5 py-10 text-center">
          <p className="text-sm font-semibold text-tinta-500">
            Nenhuma análise de risco registrada
          </p>
        </div>
      )}
    </div>
  );
}

/**
 * As APRs que o sistema encaminhou ao técnico: uma por OS aberta com ele no
 * IXC que ainda não tem a sua. Tocar abre o formulário já com a OS — é o
 * único caminho do técnico para uma APR nova.
 */
function AprsDasMinhasOs() {
  const navigate = useNavigate();
  const minhas = useQuery({
    queryKey: ['minhas-os'],
    queryFn: async () => (await api.get<MinhasOs>('/minhas-os')).data,
    retry: 0,
  });
  const aPreencher = (minhas.data?.os ?? []).filter(
    (o) => o.status !== 'F' && o.apr && (o.apr.situacao === 'FALTA' || o.apr.deOutro),
  );

  return (
    <section>
      <h2 className="eyebrow mb-2">A preencher, das suas OS</h2>
      {minhas.isLoading && <Carregando texto="Lendo suas OS no IXC…" />}
      {minhas.isError && <Aviso tom="erro">{mensagemErro(minhas.error)}</Aviso>}
      {minhas.isSuccess && aPreencher.length === 0 && (
        <p className="rounded-xl border border-dashed border-tinta-300 px-4 py-5 text-center text-[13px] text-tinta-500">
          Nenhuma OS sua esperando a análise de risco. Quando o IXC passar uma OS para você, a APR dela aparece
          aqui e na própria OS.
        </p>
      )}
      <div className="space-y-2">
        {aPreencher.map((o) => (
          <button
            key={o.id}
            type="button"
            onClick={() => navigate(`/campo/os/${o.id}/apr`)}
            className="card card-hover w-full p-4 text-left"
          >
            <div className="flex flex-wrap items-center gap-1.5">
              <Selo tom="atencao" ponto>
                A preencher
              </Selo>
              <span className="ml-auto text-[11px] text-tinta-400">OS {o.id}</span>
            </div>
            <p className="mt-2 text-[15px] font-semibold leading-snug text-tinta-900">
              {o.assunto ?? 'OS'} {o.cliente ? `— ${o.cliente}` : ''}
            </p>
            {o.endereco && <p className="mt-0.5 text-[13px] text-tinta-500">{o.endereco}</p>}
          </button>
        ))}
      </div>
    </section>
  );
}

/** Liberada e ainda não encerrada: o serviço está acontecendo. */
function emExecucaoAgora(a: AprResumo): boolean {
  return a.status === 'LIBERADA' && !a.fimEm;
}

/**
 * A APR do serviço em curso, com o "Encerrar" no próprio cartão: no fim do
 * serviço o técnico encerra daqui, sem abrir a APR. Tocar no resto do cartão
 * abre a APR, para prorrogar ou mandar o PDF à OS.
 */
function CartaoEmExecucao({ apr }: { apr: AprResumo }) {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const encerrar = useMutation({
    mutationFn: async () => (await api.post<Apr>(`/apr/${apr.id}/encerrar`, {})).data,
    onSuccess: (encerrada) => {
      qc.setQueryData(['apr', apr.id], encerrada);
      void qc.invalidateQueries({ queryKey: ['aprs'] });
    },
  });

  function pedirEncerrar() {
    // Encerrada, a APR não se prorroga nem se cancela: um toque sem querer
    // na lista não pode fechar o serviço que ainda está acontecendo.
    if (confirm(`Encerrar a APR nº ${apr.numero}? É o fim do serviço: depois disso ela não se prorroga.`)) {
      encerrar.mutate();
    }
  }

  return (
    <div className="card border-emerald-200 p-4 dark:border-emerald-500/30">
      <button
        type="button"
        onClick={() => navigate(`/campo/${apr.id}`)}
        className="block w-full text-left"
      >
        <div className="flex flex-wrap items-center gap-1.5">
          <Selo tom="pago" ponto>
            Em execução
          </Selo>
          <Selo tom={GRAVIDADE_TOM[apr.gravidade]} pequeno>
            {GRAVIDADE_LABEL[apr.gravidade]}
          </Selo>
          {apr.prorrogacoes > 0 && (
            <Selo tom="atencao" pequeno>
              {apr.prorrogacoes}ª prorrogação
            </Selo>
          )}
          {apr.osIxcId && !apr.naOs && (
            <Selo tom="erro" pequeno>
              PDF fora da OS
            </Selo>
          )}
          <span className="ml-auto text-[11px] text-tinta-400">APR nº {apr.numero}</span>
        </div>
        <p className="mt-2 text-[15px] font-semibold leading-snug text-tinta-900">{apr.local}</p>
        <p className="mt-0.5 text-[12px] text-tinta-500">
          {apr.osIxcId ? `OS ${apr.osIxcId} · ` : ''}início {formatDataHora(apr.inicioEm)}
        </p>
      </button>
      {encerrar.isError && (
        <p className="mt-2 text-[12px] text-rose-600 dark:text-rose-300">{mensagemErro(encerrar.error)}</p>
      )}
      <button
        type="button"
        onClick={pedirEncerrar}
        disabled={encerrar.isPending}
        className="btn btn-pagar mt-3 w-full justify-center py-3"
      >
        {encerrar.isPending ? 'Encerrando…' : 'Encerrar a APR'}
      </button>
    </div>
  );
}

/** Uma APR na lista do técnico: só o que ele precisa para reconhecê-la. */
function CartaoApr({ apr }: { apr: AprResumo }) {
  const navigate = useNavigate();

  return (
    <button
      type="button"
      onClick={() => navigate(`/campo/${apr.id}`)}
      className="card card-hover w-full p-4 text-left"
    >
      <div className="flex flex-wrap items-center gap-1.5">
        <Selo tom={STATUS_APR_TOM[apr.status]} ponto>
          {STATUS_APR_LABEL[apr.status]}
        </Selo>
        <Selo tom={GRAVIDADE_TOM[apr.gravidade]} pequeno>
          {GRAVIDADE_LABEL[apr.gravidade]}
        </Selo>
        {apr.assinaturasFaltando > 0 && (
          <Selo tom="atencao" pequeno>
            {apr.assinaturasFaltando} sem assinar
          </Selo>
        )}
      </div>

      <p className="mt-2 text-[15px] font-semibold leading-snug text-tinta-900">
        {apr.local}
      </p>
      <p className="mt-0.5 text-[12px] text-tinta-500">
        APR nº {apr.numero}
        {apr.osIxcId ? ` · OS ${apr.osIxcId}` : ''} · {formatDataHora(apr.inicioEm)}
        {apr.fimEm ? ' · encerrada' : ''}
      </p>
      {apr.riscos.length > 0 && (
        <p className="mt-1.5 line-clamp-2 text-[12px] leading-snug text-tinta-400">
          {apr.riscos.join(' · ')}
        </p>
      )}
    </button>
  );
}

/** O formulário, abrindo em branco. O técnico não chega aqui: a APR dele vem com a OS. */
export function CampoNova() {
  const navigate = useNavigate();
  const { usuario } = useAuth();
  if (usuario?.role === 'TECNICO') return <Navigate to="/campo/aprs" replace />;
  return (
    <FormularioApr
      onSair={() => navigate('/campo/aprs')}
      onPronta={(id) => navigate(`/campo/${id}`, { replace: true })}
    />
  );
}

/** Uma APR do técnico: retomar o rascunho, ver o papel, encerrar. */
export function CampoApr() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [continuando, setContinuando] = useState(false);

  if (!id) return null;

  if (continuando) {
    return (
      <FormularioApr
        aprId={id}
        onSair={() => setContinuando(false)}
        onPronta={() => setContinuando(false)}
      />
    );
  }

  return (
    <DetalheApr
      id={id}
      onContinuar={() => setContinuando(true)}
      onSair={() => navigate('/campo/aprs')}
    />
  );
}

/**
 * A APR de uma OS, aberta pela OS: a que já existe (o rascunho direto no
 * formulário, a liberada no papel), ou a nova, com o local da OS. Ao sair ou
 * liberar, volta para a OS.
 *
 * O que abrir é decidido uma vez, na chegada. A lista da OS se relê quando o
 * técnico volta à aba (de ver o PDF, por exemplo), e a APR nova ganha um id no
 * primeiro "Continuar": decidir de novo a cada leitura remontaria o formulário
 * no primeiro passo, no meio do preenchimento.
 */
export function CampoAprDaOs() {
  const { osId } = useParams<{ osId: string }>();
  const id = Number(osId);
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [abrir, setAbrir] = useState<{ aprId: string | null; local: string } | null>(null);
  const [continuando, setContinuando] = useState(false);

  const aberta = useQuery({
    queryKey: ['minhas-os', id],
    queryFn: async () => (await api.get<OsAberta>(`/minhas-os/${id}`)).data,
    enabled: id > 0,
    retry: 0,
  });

  const dados = aberta.data;
  useEffect(() => {
    if (abrir || !dados?.os.apr) return;
    const apr = dados.os.apr;
    const dele = apr.id && !apr.deOutro ? apr.id : null;
    setAbrir({
      aprId: dele,
      local: [dados.os.cliente, dados.os.endereco].filter(Boolean).join(' — '),
    });
    setContinuando(!!dele && apr.situacao === 'RASCUNHO');
  }, [abrir, dados]);

  function voltar() {
    void qc.invalidateQueries({ queryKey: ['minhas-os'] });
    void qc.invalidateQueries({ queryKey: ['aprs'] });
    navigate(`/campo/os/${id}`);
  }

  if (!(id > 0)) return null;
  if (aberta.isLoading) return <Carregando texto="Lendo a OS no IXC…" />;
  if (aberta.isError) return <Aviso tom="erro">{mensagemErro(aberta.error)}</Aviso>;
  if (dados && !dados.os.apr) {
    return (
      <>
        <Link to={`/campo/os/${id}`} className="mb-4 inline-flex text-sm font-medium text-tinta-500">
          ‹ Voltar à OS
        </Link>
        <Aviso tom="info">O assunto desta OS não pede análise de risco.</Aviso>
      </>
    );
  }
  if (!abrir) return <Carregando texto="Abrindo a análise de risco…" />;

  if (abrir.aprId) {
    return continuando ? (
      <FormularioApr aprId={abrir.aprId} onSair={() => setContinuando(false)} onPronta={voltar} />
    ) : (
      <DetalheApr id={abrir.aprId} onContinuar={() => setContinuando(true)} onSair={voltar} />
    );
  }
  return <FormularioApr os={{ id, local: abrir.local }} onSair={voltar} onPronta={voltar} />;
}

function formatDataHora(iso: string): string {
  return new Intl.DateTimeFormat('pt-BR', {
    dateStyle: 'short',
    timeStyle: 'short',
  }).format(new Date(iso));
}
