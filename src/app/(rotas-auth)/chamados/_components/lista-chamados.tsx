'use client';

import { useEffect, useEffectEvent, useState, useTransition } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { Building2, Inbox, Loader2, Search, User, UserPlus, X } from 'lucide-react';
import { DialogoAtribuir, type TecnicoOpcao } from '@/components/chamado/dialogo-atribuir';
import { Combobox, type OpcaoCombobox } from '@/components/combobox';
import { Paginacao } from '@/components/lista/paginacao';
import { Selo } from '@/components/selo';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { rotuloAndar } from '@/lib/andar';
import { PRIORIDADES, STATUS_CHAMADO, dataHora, nomeCurto, tomDoTipo } from '@/lib/chamado';
import { cn } from '@/lib/utils';

export interface FiltroChamados {
	status: number;
	pagina: number;
	limite: number;
	unidade_id: string;
	solicitante_id: string;
	tipo_id: string;
	categoria: string;
	busca: string;
}

export interface LinhaChamado {
	id: string;
	status: number;
	prioridade: number;
	aberto: string;
	observacoes: string;
	local: { unidade: string; unidadeNome: string; unidade_id: string; andar: number; sala: string };
	solicitante: string | null;
	tecnico: string | null;
	tipo: { id: string; nome: string; cor: string } | null;
	classificacao: string[];
}

const TODAS = '__todas__';

export function ListaChamados({ ordens, total, filtro, perfil, opcoes }: {
	ordens: LinhaChamado[];
	total: number;
	filtro: FiltroChamados;
	perfil: { equipe: boolean; atribui: boolean; tecnico: boolean };
	opcoes: {
		categorias: { id: string; nome: string }[];
		tipos: { id: string; nome: string }[];
		unidades: OpcaoCombobox[];
		solicitantes: OpcaoCombobox[];
		tecnicos: TecnicoOpcao[];
	};
}) {
	const router = useRouter();
	const pathname = usePathname();
	const [carregando, iniciar] = useTransition();
	const [termo, setTermo] = useState(filtro.busca);
	const [atribuindo, setAtribuindo] = useState<LinhaChamado | null>(null);

	const aplicar = (mudanca: Partial<FiltroChamados>) => {
		const f = { ...filtro, pagina: 1, ...mudanca };
		const q = new URLSearchParams();
		if (f.status) q.set('status', String(f.status));
		if (f.busca) q.set('busca', f.busca);
		if (f.categoria) q.set('categoria', f.categoria);
		if (f.tipo_id) q.set('tipo_id', f.tipo_id);
		if (f.unidade_id) q.set('unidade_id', f.unidade_id);
		if (f.solicitante_id) q.set('solicitante_id', f.solicitante_id);
		if (f.pagina > 1) q.set('pagina', String(f.pagina));
		if (f.limite !== 25) q.set('limite', String(f.limite));
		iniciar(() => router.replace(q.size ? `${pathname}?${q}` : pathname, { scroll: false }));
	};

	const buscarTermo = useEffectEvent((b: string) => aplicar({ busca: b }));
	useEffect(() => {
		if (termo.trim() === filtro.busca) return;
		const t = setTimeout(() => buscarTermo(termo.trim()), 400);
		return () => clearTimeout(t);
	}, [termo, filtro.busca]);

	const filtrado = !!(filtro.busca || filtro.categoria || filtro.tipo_id || filtro.unidade_id || filtro.solicitante_id);
	const podeIniciar = perfil.atribui || perfil.tecnico;

	return (
		<Card className='gap-0 px-4 py-4 sm:px-5'>
			<Tabs value={String(filtro.status)} onValueChange={(v) => aplicar({ status: Number(v) })} className='mb-3'>
				<TabsList className='h-auto flex-wrap'>
					<TabsTrigger value='0'>Todos</TabsTrigger>
					{Object.entries(STATUS_CHAMADO).map(([k, s]) => (
						<TabsTrigger key={k} value={k}>{s.rotulo}</TabsTrigger>
					))}
				</TabsList>
			</Tabs>

			<div className='mb-4 flex flex-wrap items-center gap-2'>
				<div className='relative w-full flex-1 sm:w-auto sm:min-w-56'>
					<Search className='pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground' />
					<Input value={termo} onChange={(e) => setTermo(e.target.value)} placeholder='Buscar pelo número ou pela descrição' className='pl-8' aria-label='Buscar chamado' />
				</div>
				<Select value={filtro.categoria || TODAS} onValueChange={(v) => aplicar({ categoria: v === TODAS ? '' : v })}>
					<SelectTrigger className='w-full sm:w-52' aria-label='Categoria'><SelectValue /></SelectTrigger>
					<SelectContent>
						<SelectItem value={TODAS}>Todas as categorias</SelectItem>
						{opcoes.categorias.map((c) => (
							<SelectItem key={c.id} value={c.id}>{c.nome}</SelectItem>
						))}
						<SelectItem value='nenhuma'>Sem categoria (antigos)</SelectItem>
					</SelectContent>
				</Select>
				<Select value={filtro.tipo_id || TODAS} onValueChange={(v) => aplicar({ tipo_id: v === TODAS ? '' : v })}>
					<SelectTrigger className='w-full sm:w-44' aria-label='Tipo antigo'><SelectValue /></SelectTrigger>
					<SelectContent>
						<SelectItem value={TODAS}>Todos os tipos</SelectItem>
						{opcoes.tipos.map((t) => (
							<SelectItem key={t.id} value={t.id}>{t.nome}</SelectItem>
						))}
					</SelectContent>
				</Select>
				{perfil.equipe && (
					<>
						<div className='w-full sm:w-52'>
							<Combobox
								opcoes={opcoes.unidades}
								valor={filtro.unidade_id}
								onChange={(v) => aplicar({ unidade_id: v })}
								placeholder='Unidade'
								textoTodos='Todas as unidades'
								busca='Buscar por sigla ou nome…'
								vazio='Nenhuma unidade encontrada.'
								icone={<Building2 className='size-4 shrink-0 text-muted-foreground' />}
							/>
						</div>
						<div className='w-full sm:w-56'>
							<Combobox
								opcoes={opcoes.solicitantes}
								valor={filtro.solicitante_id}
								onChange={(v) => aplicar({ solicitante_id: v })}
								placeholder='Solicitante'
								textoTodos='Todos os solicitantes'
								busca='Buscar por nome ou login…'
								vazio='Ninguém encontrado.'
								icone={<User className='size-4 shrink-0 text-muted-foreground' />}
							/>
						</div>
					</>
				)}
				{filtrado && (
					<Button variant='ghost' size='sm' onClick={() => { setTermo(''); aplicar({ busca: '', categoria: '', tipo_id: '', unidade_id: '', solicitante_id: '' }); }}>
						<X /> Limpar
					</Button>
				)}
				{carregando && <Loader2 className='size-4 animate-spin text-muted-foreground' />}
			</div>

			<div className={cn('transition-opacity', carregando && 'opacity-60')}>
				{ordens.length === 0 ? (
					<div className='flex flex-col items-center gap-2 rounded-lg border border-dashed py-12 text-center text-sm text-muted-foreground'>
						<Inbox className='size-8 opacity-50' />
						{filtrado || filtro.status ? 'Nenhum chamado com esses filtros.' : 'Nenhum chamado ainda.'}
					</div>
				) : (
					<Table>
						<TableHeader>
							<TableRow>
								<TableHead>Chamado</TableHead>
								<TableHead>Pedido</TableHead>
								<TableHead>Local</TableHead>
								<TableHead>Pessoas</TableHead>
								<TableHead>Situação</TableHead>
								{podeIniciar && <TableHead className='w-0' />}
							</TableRow>
						</TableHeader>
						<TableBody>
							{ordens.map((o) => (
								<TableRow key={o.id} className='group relative'>
									<TableCell className='align-top'>
										{/* O link cobre a linha toda; os botões ficam por cima (relative z-10). */}
										<Link href={`/chamados/detalhes/${o.id}`} className='font-semibold tabular-nums after:absolute after:inset-0 hover:underline'>
											{o.id}
										</Link>
										<p className='whitespace-nowrap text-xs text-muted-foreground tabular-nums'>{dataHora(o.aberto)}</p>
									</TableCell>
									<TableCell className='max-w-md whitespace-normal align-top'>
										<div className='flex flex-wrap items-center gap-1'>
											{o.classificacao.length ? (
												<span className='text-sm font-medium'>{o.classificacao.join(' › ')}</span>
											) : o.tipo ? (
												<Selo tom={tomDoTipo(o.tipo.cor)}>{o.tipo.nome}</Selo>
											) : (
												<span className='text-sm text-muted-foreground'>Sem classificação</span>
											)}
										</div>
										<p className='line-clamp-1 text-xs text-muted-foreground' title={o.observacoes}>{o.observacoes}</p>
									</TableCell>
									<TableCell className='align-top text-sm'>
										<span className='font-medium' title={o.local.unidadeNome}>{o.local.unidade}</span>
										<p className='text-xs text-muted-foreground'>{rotuloAndar(o.local.andar)} · {o.local.sala || '—'}</p>
									</TableCell>
									<TableCell className='align-top text-sm'>
										<p title='Solicitante'>{nomeCurto(o.solicitante)}</p>
										<p className='text-xs text-muted-foreground' title='Técnico'>{o.tecnico ? `Técnico: ${nomeCurto(o.tecnico)}` : 'Sem técnico'}</p>
									</TableCell>
									<TableCell className='align-top'>
										<div className='flex flex-col items-start gap-1'>
											<Selo tom={STATUS_CHAMADO[o.status]?.tom}>{STATUS_CHAMADO[o.status]?.rotulo ?? '—'}</Selo>
											{perfil.equipe && o.status < 4 && o.prioridade > 1 && (
												<Selo tom={PRIORIDADES[o.prioridade]?.tom}>Prioridade {PRIORIDADES[o.prioridade]?.rotulo.toLowerCase()}</Selo>
											)}
										</div>
									</TableCell>
									{podeIniciar && (
										<TableCell className='align-top'>
											{o.status === 1 && (
												<Button size='sm' variant='outline' className='relative z-10' onClick={() => setAtribuindo(o)}>
													<UserPlus /> {perfil.atribui ? 'Atribuir' : 'Assumir'}
												</Button>
											)}
										</TableCell>
									)}
								</TableRow>
							))}
						</TableBody>
					</Table>
				)}
				<Paginacao
					total={total}
					pagina={filtro.pagina}
					limite={filtro.limite}
					onPagina={(p) => aplicar({ pagina: p })}
					onLimite={(l) => aplicar({ limite: l })}
					desabilitado={carregando}
				/>
			</div>

			<DialogoAtribuir ordem={atribuindo} tecnicos={opcoes.tecnicos} atribui={perfil.atribui} onFechar={() => setAtribuindo(null)} />
		</Card>
	);
}
