'use client';

import { useEffect, useEffectEvent, useState, useTransition } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { Building2, CalendarRange, DoorOpen, HardHat, Inbox, List, Loader2, Rows3, Search, SlidersHorizontal, User, UserPlus, X } from 'lucide-react';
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
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { temConsentimento } from '@/lib/privacidade/consentimento';
import { COOKIE_VISAO, UM_ANO_SEGUNDOS, type VisaoLista } from '@/lib/preferencias-chamados';
import { rotuloAndar } from '@/lib/andar';
import { PERIODOS, PRIORIDADES_FILTRO, SITUACOES, TECNICO_EU, TECNICO_NENHUM } from '@/lib/filtro-chamados';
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
	/** Id do técnico, 'eu' ou 'nenhum'. */
	tecnico: string;
	periodo: string;
	de: string;
	ate: string;
	/** Número do andar em texto ('' = todos). */
	andar: string;
	sala_id: string;
	prioridade: string;
	situacao: string;
}

/** Filtros que ficam em "Mais filtros". */
const EXTRAS = ['tipo_id', 'unidade_id', 'solicitante_id', 'andar', 'sala_id', 'prioridade', 'situacao'] as const;
const LIMPO = { busca: '', categoria: '', tipo_id: '', unidade_id: '', solicitante_id: '', tecnico: '', periodo: '', de: '', ate: '', andar: '', sala_id: '', prioridade: '', situacao: '' } satisfies Partial<FiltroChamados>;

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


/** O que foi pedido, no nível mais específico que o chamado tem. */
const tituloDe = (o: LinhaChamado) => o.classificacao.at(-1) ?? o.tipo?.nome ?? (o.observacoes || 'Sem classificação');

export function ListaChamados({ ordens, total, filtro, perfil, opcoes, visao = 'detalhada' }: {
	ordens: LinhaChamado[];
	total: number;
	filtro: FiltroChamados;
	perfil: { equipe: boolean; atribui: boolean; tecnico: boolean };
	visao?: VisaoLista;
	opcoes: {
		categorias: { id: string; nome: string }[];
		tipos: { id: string; nome: string }[];
		unidades: OpcaoCombobox[];
		solicitantes: OpcaoCombobox[];
		tecnicos: TecnicoOpcao[];
		/** Para o filtro: todos os técnicos, inclusive inativos. */
		tecnicosFiltro: OpcaoCombobox[];
		andares: number[];
		salas: { id: string; andar: number; nome: string }[];
	};
}) {
	const router = useRouter();
	const pathname = usePathname();
	const [carregando, iniciar] = useTransition();
	const [termo, setTermo] = useState(filtro.busca);
	const [atribuindo, setAtribuindo] = useState<LinhaChamado | null>(null);
	const ativosExtras = EXTRAS.filter((k) => filtro[k] && (perfil.equipe || !['unidade_id', 'solicitante_id', 'prioridade', 'situacao'].includes(k))).length;
	const [maisFiltros, setMaisFiltros] = useState(ativosExtras > 0);

	const aplicar = (mudanca: Partial<FiltroChamados>, novaVisao: VisaoLista = visao) => {
		const f = { ...filtro, pagina: 1, ...mudanca };
		const q = new URLSearchParams();
		if (novaVisao === 'simples') q.set('visao', 'simples');
		if (f.status) q.set('status', String(f.status));
		if (f.busca) q.set('busca', f.busca);
		if (f.categoria) q.set('categoria', f.categoria);
		if (f.tipo_id) q.set('tipo_id', f.tipo_id);
		if (f.unidade_id) q.set('unidade_id', f.unidade_id);
		if (f.solicitante_id) q.set('solicitante_id', f.solicitante_id);
		for (const k of ['tecnico', 'periodo', 'andar', 'sala_id', 'prioridade', 'situacao'] as const) if (f[k]) q.set(k, f[k]);
		if (f.periodo === 'personalizado') {
			if (f.de) q.set('de', f.de);
			if (f.ate) q.set('ate', f.ate);
		}
		if (f.pagina > 1) q.set('pagina', String(f.pagina));
		if (f.limite !== 25) q.set('limite', String(f.limite));
		iniciar(() => router.replace(q.size ? `${pathname}?${q}` : pathname, { scroll: false }));
	};

	const mudarVisao = (v: string) => {
		if (v !== 'detalhada' && v !== 'simples') return;
		if (temConsentimento('funcional')) document.cookie = `${COOKIE_VISAO}=${v}; path=/; max-age=${UM_ANO_SEGUNDOS}; samesite=lax`;
		// Sem o cookie (consentimento recusado), a visão fica na URL.
		aplicar({ pagina: filtro.pagina }, v);
	};

	const buscarTermo = useEffectEvent((b: string) => aplicar({ busca: b }));
	useEffect(() => {
		if (termo.trim() === filtro.busca) return;
		const t = setTimeout(() => buscarTermo(termo.trim()), 400);
		return () => clearTimeout(t);
	}, [termo, filtro.busca]);

	const filtrado = (Object.keys(LIMPO) as (keyof typeof LIMPO)[]).some((k) => !!filtro[k]);
	const salasDoAndar = opcoes.salas.filter((s) => String(s.andar) === filtro.andar).map((s) => ({ valor: s.id, rotulo: s.nome }));
	const opcoesTecnico: OpcaoCombobox[] = [
		...(perfil.tecnico ? [{ valor: TECNICO_EU, rotulo: 'Meus chamados', detalhe: 'em que eu atuo ou atuei' }] : []),
		{ valor: TECNICO_NENHUM, rotulo: 'Sem técnico', detalhe: 'na fila, ninguém atuando' },
		...opcoes.tecnicosFiltro,
	];
	const podeIniciar = perfil.atribui || perfil.tecnico;

	return (
		<Card className='gap-0 px-4 py-4 sm:px-5'>
			<div className='mb-3 flex flex-wrap items-center justify-between gap-2'>
				<Tabs value={String(filtro.status)} onValueChange={(v) => aplicar({ status: Number(v) })}>
					<TabsList className='h-auto flex-wrap'>
						<TabsTrigger value='0'>Todos</TabsTrigger>
						{Object.entries(STATUS_CHAMADO).map(([k, s]) => (
							<TabsTrigger key={k} value={k}>{s.rotulo}</TabsTrigger>
						))}
					</TabsList>
				</Tabs>
				<ToggleGroup type='single' variant='outline' size='sm' value={visao} onValueChange={mudarVisao} aria-label='Visão da lista'>
					<ToggleGroupItem value='detalhada' aria-label='Visão detalhada' title='Visão detalhada' className='px-2.5'>
						<Rows3 /> <span className='max-sm:sr-only'>Detalhada</span>
					</ToggleGroupItem>
					<ToggleGroupItem value='simples' aria-label='Visão simplificada' title='Visão simplificada' className='px-2.5'>
						<List /> <span className='max-sm:sr-only'>Simplificada</span>
					</ToggleGroupItem>
				</ToggleGroup>
			</div>

			<div className='mb-4 flex flex-wrap items-center gap-2'>
				<div className='relative w-full flex-1 sm:w-auto sm:min-w-56'>
					<Search className='pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground' />
					<Input value={termo} onChange={(e) => setTermo(e.target.value)} placeholder='Número ou descrição' className='pl-8' aria-label='Buscar chamado' />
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
				{perfil.equipe && (
					<div className='w-full sm:w-52'>
						<Combobox
							opcoes={opcoesTecnico}
							valor={filtro.tecnico}
							onChange={(v) => aplicar({ tecnico: v })}
							placeholder='Técnico'
							textoTodos='Todos os técnicos'
							busca='Buscar técnico…'
							vazio='Ninguém encontrado.'
							icone={<HardHat className='size-4 shrink-0 text-muted-foreground' />}
						/>
					</div>
				)}
				<Select value={filtro.periodo || TODAS} onValueChange={(v) => aplicar({ periodo: v === TODAS ? '' : v, de: '', ate: '' })}>
					<SelectTrigger className='w-full sm:w-52 *:data-[slot=select-value]:flex-1' aria-label='Período de abertura'>
						<CalendarRange className='size-4 text-muted-foreground' /><SelectValue />
					</SelectTrigger>
					<SelectContent>
						<SelectItem value={TODAS}>Qualquer data</SelectItem>
						{Object.entries(PERIODOS).map(([k, r]) => <SelectItem key={k} value={k}>{r}</SelectItem>)}
					</SelectContent>
				</Select>
				{filtro.periodo === 'personalizado' && (
					<div className='flex w-full items-center gap-1.5 sm:w-auto'>
						<Input type='date' value={filtro.de} max={filtro.ate || undefined} onChange={(e) => aplicar({ de: e.target.value })} className='w-full sm:w-38' aria-label='Aberto de' />
						<span className='text-sm text-muted-foreground'>até</span>
						<Input type='date' value={filtro.ate} min={filtro.de || undefined} onChange={(e) => aplicar({ ate: e.target.value })} className='w-full sm:w-38' aria-label='Aberto até' />
					</div>
				)}
				<Button variant={maisFiltros ? 'secondary' : 'outline'} aria-expanded={maisFiltros} onClick={() => setMaisFiltros((v) => !v)}>
					<SlidersHorizontal /> Mais filtros
					{ativosExtras > 0 && <span className='grid size-5 place-items-center rounded-full bg-primary text-[11px] font-semibold text-primary-foreground tabular-nums'>{ativosExtras}</span>}
				</Button>
				{filtrado && (
					<Button variant='ghost' size='sm' onClick={() => { setTermo(''); aplicar(LIMPO); }}>
						<X /> Limpar
					</Button>
				)}
				{carregando && <Loader2 className='size-4 animate-spin text-muted-foreground' />}
			</div>
			{maisFiltros && (
				<div className='-mt-2 mb-4 flex flex-wrap items-center gap-2 rounded-lg border border-dashed bg-muted/30 p-2'>
					<Select value={filtro.andar || TODAS} onValueChange={(v) => aplicar({ andar: v === TODAS ? '' : v, sala_id: '' })}>
						<SelectTrigger className='w-full bg-background sm:w-48' aria-label='Andar'><SelectValue /></SelectTrigger>
						<SelectContent>
							<SelectItem value={TODAS}>Todos os andares</SelectItem>
							{opcoes.andares.map((a) => <SelectItem key={a} value={String(a)}>{rotuloAndar(a)}</SelectItem>)}
						</SelectContent>
					</Select>
					<div className='w-full sm:w-44'>
						<Combobox
							opcoes={salasDoAndar}
							valor={filtro.sala_id}
							onChange={(v) => aplicar({ sala_id: v })}
							placeholder={filtro.andar ? 'Sala' : 'Escolha o andar'}
							textoTodos='Todas as salas'
							busca='Buscar sala…'
							vazio='Nenhuma sala neste andar.'
							desabilitado={!filtro.andar}
							className='bg-background'
							icone={<DoorOpen className='size-4 shrink-0 text-muted-foreground' />}
						/>
					</div>
					{perfil.equipe && (
						<>
							<Select value={filtro.prioridade || TODAS} onValueChange={(v) => aplicar({ prioridade: v === TODAS ? '' : v })}>
								<SelectTrigger className='w-full bg-background sm:w-52' aria-label='Prioridade'><SelectValue /></SelectTrigger>
								<SelectContent>
									<SelectItem value={TODAS}>Qualquer prioridade</SelectItem>
									{Object.entries(PRIORIDADES_FILTRO).map(([k, r]) => <SelectItem key={k} value={k}>{r}</SelectItem>)}
								</SelectContent>
							</Select>
							<Select value={filtro.situacao || TODAS} onValueChange={(v) => aplicar({ situacao: v === TODAS ? '' : v })}>
								<SelectTrigger className='w-full bg-background sm:w-72' aria-label='Situação'><SelectValue /></SelectTrigger>
								<SelectContent>
									<SelectItem value={TODAS}>Qualquer situação</SelectItem>
									{Object.entries(SITUACOES).map(([k, r]) => <SelectItem key={k} value={k}>{r}</SelectItem>)}
								</SelectContent>
							</Select>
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
					<Select value={filtro.tipo_id || TODAS} onValueChange={(v) => aplicar({ tipo_id: v === TODAS ? '' : v })}>
						<SelectTrigger className='w-full sm:w-44 bg-background' aria-label='Tipo antigo'><SelectValue /></SelectTrigger>
						<SelectContent>
							<SelectItem value={TODAS}>Todos os tipos</SelectItem>
							{opcoes.tipos.map((t) => (
								<SelectItem key={t.id} value={t.id}>{t.nome}</SelectItem>
							))}
						</SelectContent>
					</Select>
				</div>
			)}

			<div className={cn('transition-opacity', carregando && 'opacity-60')}>
				{ordens.length === 0 ? (
					<div className='flex flex-col items-center gap-2 rounded-lg border border-dashed py-12 text-center text-sm text-muted-foreground'>
						<Inbox className='size-8 opacity-50' />
						{filtrado || filtro.status ? 'Nenhum chamado com esses filtros.' : 'Nenhum chamado ainda.'}
					</div>
				) : visao === 'simples' ? (
					<ListaSimples ordens={ordens} equipe={perfil.equipe} />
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

/** Visão simplificada: uma linha curta por chamado (número, o que é, onde, situação). */
function ListaSimples({ ordens, equipe }: { ordens: LinhaChamado[]; equipe: boolean }) {
	const selos = (o: LinhaChamado) => (
		<>
			{equipe && o.status < 4 && o.prioridade >= 3 && <Selo tom={PRIORIDADES[o.prioridade]?.tom}>{PRIORIDADES[o.prioridade]?.rotulo}</Selo>}
			<Selo tom={STATUS_CHAMADO[o.status]?.tom}>{STATUS_CHAMADO[o.status]?.rotulo ?? '—'}</Selo>
		</>
	);
	return (
		<ul className='divide-y rounded-lg border'>
			{ordens.map((o) => (
				<li key={o.id} className='relative flex items-center gap-3 px-3 py-2.5 transition-colors hover:bg-muted/50'>
					<div className='min-w-0 flex-1'>
						<div className='flex items-center gap-2'>
							<Link href={`/chamados/detalhes/${o.id}`} className='shrink-0 font-semibold tabular-nums after:absolute after:inset-0 hover:underline'>{o.id}</Link>
							<span className='min-w-0 truncate text-sm max-sm:hidden' title={o.observacoes}>{tituloDe(o)}</span>
							{/* No celular, as etiquetas sobem para a linha do número e o título ganha a linha toda. */}
							<span className='ml-auto flex flex-wrap justify-end gap-1 sm:hidden'>{selos(o)}</span>
						</div>
						<p className='truncate text-sm sm:hidden' title={o.observacoes}>{tituloDe(o)}</p>
						<p className='truncate text-xs text-muted-foreground'>
							{rotuloAndar(o.local.andar)} · {o.local.sala || '—'} · {o.local.unidade}
							{equipe && ` · ${nomeCurto(o.solicitante)}`}
							<span className='sm:hidden'> · {dataHora(o.aberto)}</span>
						</p>
					</div>
					<div className='flex shrink-0 flex-col items-end gap-1 max-sm:hidden'>
						<div className='flex flex-wrap justify-end gap-1'>{selos(o)}</div>
						<span className='text-xs text-muted-foreground tabular-nums'>{dataHora(o.aberto)}</span>
					</div>
				</li>
			))}
		</ul>
	);
}
