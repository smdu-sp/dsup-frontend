import Link from 'next/link';
import { ArrowRight, House, Plus } from 'lucide-react';
import { PageHeader, PageShell } from '@/components/page-shell';
import { Selo } from '@/components/selo';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { rotuloAndar } from '@/lib/andar';
import { PRIORIDADES, STATUS_CHAMADO, dataHora } from '@/lib/chamado';
import { getUsuarioAtual } from '@/shared/lib/getUsuarioAtual';
import { ehTecnico } from '@/shared/lib/permissao';
import { prisma } from '@/shared/lib/prisma';
import { AtualizaSozinho } from './_components/atualiza-sozinho';

export const metadata = { title: 'Início | DSUP Chamados' };

const ordemSelect = {
	id: true, status: true, prioridade: true, data_solicitacao: true, andar: true, sala: true, observacoes: true,
	unidade: { select: { sigla: true } },
	tipoChamado: { select: { nome: true } },
	categoria: { select: { nome: true } },
	solicitacao: { select: { nome: true } },
} as const;

type Item = { id: string; status: number; prioridade: number; data_solicitacao: Date; andar: number; sala: string; observacoes: string; unidade: { sigla: string }; tipoChamado: { nome: string } | null; categoria: { nome: string } | null; solicitacao: { nome: string } | null };

/** Página inicial da equipe: números grandes (serve também para a TV da sala) e as filas do dia. */
export default async function InicioPage() {
	const usuario = await getUsuarioAtual();
	const tecnico = ehTecnico(usuario);
	const [naoAtribuidos, emAndamento, aguardando, fila, meus] = await Promise.all([
		prisma.ordem.count({ where: { status: 1 } }),
		prisma.ordem.count({ where: { status: 2 } }),
		prisma.ordem.count({ where: { status: 3 } }),
		prisma.ordem.findMany({ where: { status: 1 }, orderBy: [{ prioridade: 'desc' }, { data_solicitacao: 'asc' }], take: 8, select: ordemSelect }),
		tecnico && usuario
			? prisma.ordem.findMany({
					where: { status: 2, servicos: { some: { tecnico_id: usuario.id, status: { in: [1, 5] } } } },
					orderBy: [{ prioridade: 'desc' }, { data_solicitacao: 'asc' }],
					take: 8,
					select: ordemSelect,
				})
			: Promise.resolve([]),
	]);

	return (
		<PageShell max='wide'>
			<PageHeader
				icon={House}
				title='Início'
				actions={
					<div className='flex flex-wrap items-center gap-3'>
						<AtualizaSozinho />
						<Button asChild variant='outline'><Link href='/chamados'>Todos os chamados</Link></Button>
						<Button asChild><Link href='/chamados/novo'><Plus /> Novo chamado</Link></Button>
					</div>
				}
			/>
			<div className='grid gap-4 md:grid-cols-3'>
				<Numero href='/chamados?status=1' valor={naoAtribuidos} rotulo='Aguardando técnico' destaque={naoAtribuidos > 0} />
				<Numero href='/chamados?status=2' valor={emAndamento} rotulo='Em andamento' />
				<Numero href='/chamados?status=3' valor={aguardando} rotulo='Aguardando avaliação do solicitante' />
			</div>
			<div className='mt-6 grid gap-4 lg:grid-cols-2'>
				{tecnico && <Lista titulo='Meus atendimentos' vazio='Nenhum atendimento seu em andamento.' itens={meus} href='/chamados?status=2' />}
				<Lista titulo='Aguardando técnico' vazio='Nenhum chamado esperando: fila em dia.' itens={fila} href='/chamados?status=1' />
			</div>
		</PageShell>
	);
}

function Numero({ href, valor, rotulo, destaque }: { href: string; valor: number; rotulo: string; destaque?: boolean }) {
	return (
		<Link href={href} className='group'>
			<Card className={`gap-1 px-6 py-6 transition-colors group-hover:border-primary/40 ${destaque ? 'border-amber-500/50 bg-amber-500/5' : ''}`}>
				<span className='text-6xl font-semibold tracking-tight tabular-nums lg:text-7xl'>{valor}</span>
				<span className='flex items-center gap-1 text-muted-foreground'>
					{rotulo} <ArrowRight className='size-4 opacity-0 transition-opacity group-hover:opacity-100' />
				</span>
			</Card>
		</Link>
	);
}

function Lista({ titulo, vazio, itens, href }: { titulo: string; vazio: string; itens: Item[]; href: string }) {
	return (
		<Card className='gap-3 px-5 py-5'>
			<div className='flex items-center justify-between'>
				<h2 className='font-semibold'>{titulo}</h2>
				<Link href={href} className='text-sm text-muted-foreground hover:text-foreground'>Ver todos</Link>
			</div>
			{itens.length === 0 ? (
				<p className='py-6 text-center text-sm text-muted-foreground'>{vazio}</p>
			) : (
				<ul className='divide-y'>
					{itens.map((o) => (
						<li key={o.id}>
							<Link href={`/chamados/detalhes/${o.id}`} className='-mx-2 flex items-start gap-3 rounded-md px-2 py-2.5 hover:bg-accent'>
								<div className='min-w-0 flex-1'>
									<p className='truncate text-sm font-medium'>
										<span className='tabular-nums'>{o.id}</span> · {o.solicitacao?.nome ?? o.categoria?.nome ?? o.tipoChamado?.nome ?? 'Sem classificação'}
									</p>
									<p className='truncate text-xs text-muted-foreground'>
										{o.unidade.sigla} · {rotuloAndar(o.andar)} · {o.sala} — {o.observacoes}
									</p>
								</div>
								<div className='flex shrink-0 flex-col items-end gap-1'>
									{o.prioridade > 1 ? <Selo tom={PRIORIDADES[o.prioridade].tom}>{PRIORIDADES[o.prioridade].rotulo}</Selo> : <Selo tom={STATUS_CHAMADO[o.status].tom}>{STATUS_CHAMADO[o.status].rotulo}</Selo>}
									<span className='text-[11px] text-muted-foreground tabular-nums'>{dataHora(o.data_solicitacao)}</span>
								</div>
							</Link>
						</li>
					))}
				</ul>
			)}
		</Card>
	);
}
