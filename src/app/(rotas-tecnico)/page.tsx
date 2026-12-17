import Link from 'next/link';
import type { ReactNode } from 'react';
import { formatDistanceToNowStrict } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { ArrowRight, CircleCheck, Clock, Hourglass, House, Pause, Plus, Star, Wrench } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { PageHeader, PageShell } from '@/components/page-shell';
import { ComoFunciona } from '@/components/como-funciona';
import { GUIAS } from '@/lib/guias';
import { Selo } from '@/components/selo';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { rotuloAndar } from '@/lib/andar';
import { PRIORIDADES, dataHora, nomeCurto } from '@/lib/chamado';
import { cn } from '@/lib/utils';
import { getUsuarioAtual } from '@/shared/lib/getUsuarioAtual';
import { ehTecnico } from '@/shared/lib/permissao';
import { prisma } from '@/shared/lib/prisma';
import { AtualizaSozinho } from './_components/atualiza-sozinho';

export const metadata = { title: 'Início | DSUP Chamados' };

const DIA = 24 * 60 * 60 * 1000;
/** Avaliação sem resposta depois disso conta como parada. */
const ESPERA_LONGA_DIAS = 7;
/** Na lista, chamado aberto (ou sem avaliação) há mais que isso aparece em destaque. */
const DESTAQUE_DIAS = 30;
const FUSO = 'America/Sao_Paulo';

const ordemSelect = {
	id: true, status: true, prioridade: true, data_solicitacao: true, andar: true, sala: true, observacoes: true,
	unidade: { select: { sigla: true } },
	tipoChamado: { select: { nome: true } },
	categoria: { select: { nome: true } },
	solicitacao: { select: { nome: true } },
} as const;

type Item = {
	id: string; prioridade: number; data_solicitacao: Date; andar: number; sala: string; observacoes: string;
	unidade: { sigla: string }; tipoChamado: { nome: string } | null; categoria: { nome: string } | null; solicitacao: { nome: string } | null;
	/** Data que conta para "há quanto tempo" (abertura, ou fim do serviço na avaliação). */
	desde?: Date;
	pausado?: boolean;
};

const ha = (d: Date) => formatDistanceToNowStrict(d, { locale: ptBR, addSuffix: true });
const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;

function saudacao(agora: Date) {
	const hora = Number(agora.toLocaleString('pt-BR', { hour: '2-digit', hour12: false, timeZone: FUSO }));
	return hora < 12 ? 'Bom dia' : hora < 18 ? 'Boa tarde' : 'Boa noite';
}

/** Página inicial da equipe: números do momento (serve também para a TV da sala) e as filas do dia. */
export default async function InicioPage() {
	const usuario = await getUsuarioAtual();
	const tecnico = ehTecnico(usuario);
	const agora = new Date();
	const semanaPassada = new Date(agora.getTime() - 7 * DIA);
	const limiteEspera = new Date(agora.getTime() - ESPERA_LONGA_DIAS * DIA);
	const limiteDestaque = new Date(agora.getTime() - DESTAQUE_DIAS * DIA);

	const [aguardandoTecnico, urgentes, maisAntigo, emAndamento, pausados, aguardandoAvaliacao, avaliacaoParada, concluidosSemana, abertosSemana, fila, meus, avaliacoes] =
		await Promise.all([
			prisma.ordem.count({ where: { status: 1 } }),
			prisma.ordem.count({ where: { status: 1, prioridade: 4 } }),
			prisma.ordem.findFirst({ where: { status: 1 }, orderBy: { data_solicitacao: 'asc' }, select: { data_solicitacao: true } }),
			prisma.ordem.count({ where: { status: 2 } }),
			prisma.ordem.count({ where: { status: 2, servicos: { some: { status: 5 } } } }),
			prisma.ordem.count({ where: { status: 3 } }),
			prisma.ordem.count({ where: { status: 3, servicos: { some: { status: 2, data_fim: { lt: limiteEspera } } } } }),
			prisma.ordem.count({ where: { status: 4, servicos: { some: { status: 3, data_fim: { gte: semanaPassada } } } } }),
			prisma.ordem.count({ where: { data_solicitacao: { gte: semanaPassada } } }),
			prisma.ordem.findMany({ where: { status: 1 }, orderBy: [{ prioridade: 'desc' }, { data_solicitacao: 'asc' }], take: 6, select: ordemSelect }),
			tecnico && usuario
				? prisma.ordem.findMany({
						where: { status: 2, servicos: { some: { tecnico_id: usuario.id, status: { in: [1, 5] } } } },
						orderBy: [{ prioridade: 'desc' }, { data_solicitacao: 'asc' }],
						select: { ...ordemSelect, servicos: { where: { tecnico_id: usuario.id, status: { in: [1, 5] } }, select: { status: true } } },
					})
				: Promise.resolve([]),
			prisma.ordem.findMany({
				where: { status: 3 },
				select: { ...ordemSelect, servicos: { where: { status: 2 }, orderBy: { data_fim: 'desc' }, take: 1, select: { data_fim: true } } },
			}),
		]);

	const meusItens: Item[] = meus.map(({ servicos, ...o }) => ({ ...o, pausado: servicos.every((s) => s.status === 5) }));
	// Avaliações paradas há mais tempo primeiro (pela data em que o serviço terminou).
	const avaliacoesItens: Item[] = avaliacoes
		.map(({ servicos, ...o }) => ({ ...o, desde: servicos[0]?.data_fim ?? o.data_solicitacao }))
		.sort((a, b) => a.desde.getTime() - b.desde.getTime())
		.slice(0, 5);

	const primeiroNome = usuario?.nome ? nomeCurto(usuario.nome).split(' ')[0] : null;
	const hoje = agora.toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: FUSO });

	return (
		<PageShell max='wide'>
			<PageHeader
				icon={House}
				eyebrow={<span className='first-letter:uppercase'>{hoje}</span>}
				title={primeiroNome ? `${saudacao(agora)}, ${primeiroNome}` : 'Início'}
				actions={
					<div className='flex flex-wrap items-center gap-3'>
						<AtualizaSozinho />
						<ComoFunciona guia={GUIAS.inicio} />
						<Button asChild variant='outline'><Link href='/chamados'>Todos os chamados</Link></Button>
						<Button asChild><Link href='/chamados/novo'><Plus /> Novo chamado</Link></Button>
					</div>
				}
			/>

			<div className='grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4'>
				<Indicador
					href='/chamados?status=1'
					icone={Hourglass}
					valor={aguardandoTecnico}
					rotulo='Aguardando técnico'
					tom={urgentes > 0 ? 'vermelho' : aguardandoTecnico > 0 ? 'ambar' : undefined}
					detalhe={
						urgentes > 0
							? plural(urgentes, 'urgente', 'urgentes')
							: maisAntigo
								? `Mais antigo: ${ha(maisAntigo.data_solicitacao)}`
								: 'Fila em dia'
					}
				/>
				<Indicador
					href='/chamados?status=2'
					icone={Wrench}
					valor={emAndamento}
					rotulo='Em andamento'
					detalhe={pausados > 0 ? plural(pausados, 'pausado', 'pausados') : 'Nenhum pausado'}
				/>
				<Indicador
					href='/chamados?status=3'
					icone={Star}
					valor={aguardandoAvaliacao}
					rotulo='Aguardando avaliação'
					detalhe={avaliacaoParada > 0 ? `${plural(avaliacaoParada, 'parado', 'parados')} há +${ESPERA_LONGA_DIAS} dias` : 'Nenhum parado'}
				/>
				<Indicador
					href='/chamados?status=4'
					icone={CircleCheck}
					valor={concluidosSemana}
					rotulo='Concluídos (7 dias)'
					detalhe={`${plural(abertosSemana, 'aberto', 'abertos')} na semana`}
				/>
			</div>

			<div className='mt-6 grid grid-cols-1 items-start gap-4 lg:grid-cols-2'>
				{tecnico && (
					<Lista
						titulo='Meus atendimentos'
						total={meusItens.length}
						vazio='Nenhum atendimento seu em andamento.'
						itens={meusItens.slice(0, 8)}
						href='/chamados?status=2'
						rotuloData='aberto'
						limiteDestaque={limiteDestaque}
					/>
				)}
				<div className={cn('min-w-0 gap-4', tecnico ? 'flex flex-col' : 'contents')}>
					<Lista
						titulo='Aguardando técnico'
						total={aguardandoTecnico}
						vazio='Nenhum chamado esperando: fila em dia.'
						itens={fila}
						href='/chamados?status=1'
						rotuloData='aberto'
						limiteDestaque={limiteDestaque}
					/>
					<Lista
						titulo='Avaliações paradas há mais tempo'
						total={aguardandoAvaliacao}
						vazio='Nenhum chamado esperando avaliação.'
						itens={avaliacoesItens}
						href='/chamados?status=3'
						rotuloData='concluído'
						limiteDestaque={limiteDestaque}
						dica='O solicitante ainda não avaliou o serviço. Vale lembrá-lo.'
					/>
				</div>
			</div>
		</PageShell>
	);
}

const TOM_INDICADOR = {
	ambar: 'border-amber-500/50 bg-amber-500/5 [&_[data-icone]]:bg-amber-500/15 [&_[data-icone]]:text-amber-700 dark:[&_[data-icone]]:text-amber-400',
	vermelho: 'border-red-500/50 bg-red-500/5 [&_[data-icone]]:bg-red-500/15 [&_[data-icone]]:text-red-700 dark:[&_[data-icone]]:text-red-400',
} as const;

function Indicador({ href, icone: Icone, valor, rotulo, detalhe, tom }: {
	href: string; icone: LucideIcon; valor: number; rotulo: string; detalhe: string; tom?: keyof typeof TOM_INDICADOR;
}) {
	return (
		<Link href={href} className='group h-full rounded-xl focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none'>
			<Card className={cn('h-full gap-2 px-4 py-4 transition-colors sm:gap-3 sm:px-5 sm:py-5 group-hover:border-primary/40', tom && TOM_INDICADOR[tom])}>
				<div className='flex items-center justify-between gap-2'>
					<span className='text-sm font-medium text-muted-foreground'>{rotulo}</span>
					<span data-icone className='hidden size-8 shrink-0 sm:flex items-center justify-center rounded-lg bg-primary/10 text-primary'>
						<Icone className='size-4' />
					</span>
				</div>
				<span className='text-4xl font-semibold tracking-tight tabular-nums sm:text-5xl lg:text-6xl'>{valor}</span>
				<span className='mt-auto flex items-center justify-between gap-2 text-xs text-muted-foreground sm:text-sm'>
					{detalhe}
					<ArrowRight className='size-4 shrink-0 opacity-0 transition-opacity group-hover:opacity-100' />
				</span>
			</Card>
		</Link>
	);
}

function Lista({ titulo, total, vazio, itens, href, rotuloData, dica, limiteDestaque }: {
	/** Antes disso a espera aparece em destaque. */
	limiteDestaque: Date;
	titulo: string; total: number; vazio: string; itens: Item[]; href: string; rotuloData: string; dica?: ReactNode;
}) {
	return (
		<Card className='min-w-0 gap-3 px-5 py-5'>
			<div className='flex items-center justify-between gap-3'>
				<h2 className='font-semibold'>
					{titulo} <span className='ml-1 font-normal text-muted-foreground tabular-nums'>{total}</span>
				</h2>
				{total > 0 && (
					<Link href={href} className='shrink-0 text-sm text-muted-foreground hover:text-foreground'>
						{total > itens.length ? `Ver todos (${total})` : 'Ver na lista'}
					</Link>
				)}
			</div>
			{dica && itens.length > 0 && <p className='-mt-2 text-xs text-muted-foreground'>{dica}</p>}
			{itens.length === 0 ? (
				<p className='py-6 text-center text-sm text-muted-foreground'>{vazio}</p>
			) : (
				<ul className='divide-y'>
					{itens.map((o) => {
						const desde = o.desde ?? o.data_solicitacao;
						const demorado = desde < limiteDestaque;
						return (
							<li key={o.id}>
								<Link href={`/chamados/detalhes/${o.id}`} className='-mx-2 flex flex-col gap-1 rounded-md px-2 py-2.5 hover:bg-accent sm:flex-row sm:items-start sm:gap-3'>
									<div className='min-w-0 flex-1'>
										<p className='truncate text-sm font-medium'>
											<span className='tabular-nums'>{o.id}</span> · {o.solicitacao?.nome ?? o.categoria?.nome ?? o.tipoChamado?.nome ?? 'Sem classificação'}
										</p>
										<p className='truncate text-xs text-muted-foreground'>
											{o.unidade.sigla} · {rotuloAndar(o.andar)} · {o.sala} — {o.observacoes}
										</p>
									</div>
									<div className='flex shrink-0 flex-row-reverse items-center justify-end gap-2 sm:flex-col sm:items-end sm:gap-1'>
										<div className='flex gap-1'>
											{o.pausado && <Selo tom='neutro'><Pause className='size-3' /> Pausado</Selo>}
											{o.prioridade > 1 && <Selo tom={PRIORIDADES[o.prioridade].tom}>{PRIORIDADES[o.prioridade].rotulo}</Selo>}
										</div>
										<span
											className={cn('flex items-center gap-1 text-[11px] tabular-nums', demorado ? 'font-medium text-amber-700 dark:text-amber-400' : 'text-muted-foreground')}
											title={`${rotuloData[0].toUpperCase()}${rotuloData.slice(1)} em ${dataHora(desde)}`}>
											{demorado && <Clock className='size-3' />}
											{rotuloData} {ha(desde)}
										</span>
									</div>
								</Link>
							</li>
						);
					})}
				</ul>
			)}
		</Card>
	);
}
