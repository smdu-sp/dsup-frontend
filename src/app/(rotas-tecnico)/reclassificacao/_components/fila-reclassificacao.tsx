'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
	ArchiveX, ChevronLeft, ChevronRight, ExternalLink, Inbox, Loader2, MapPin, Search, Sparkles, Undo2, Wrench, X,
} from 'lucide-react';
import { toast } from 'sonner';
import { Ajuda } from '@/components/ajuda';
import { IconeCatalogo } from '@/components/icone-catalogo';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Progress } from '@/components/ui/progress';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { AJUDA } from '@/lib/ajuda';
import { rotuloAndar } from '@/lib/andar';
import { folhasDoCatalogo, sugerir, type ArvoreSugestao, type FolhaCatalogo, type Sugestao } from '@/lib/sugestao-classificacao';
import { cn } from '@/lib/utils';
import * as servico from '@/shared/services/reclassificacao.services';
import type { FiltroFila, IEstadoClassificacao, IItemFila, IResumoFila, ModoFila } from '@/shared/services/reclassificacao.services';
import { SeletorClassificacao } from './seletor-classificacao';

const STATUS = ['', 'Aberto', 'Em andamento', 'Aguardando avaliação', 'Concluído'];
const TODOS = '__todos__';
type Pagina = { itens: IItemFila[]; total: number; pagina: number; limite: number };

const classificacaoAtual = (i: IItemFila) =>
	[i.categoria?.nome, i.subcategoria?.nome, i.solicitacao?.nome].filter(Boolean).join(' › ');
// O rótulo "Materiais:" é só de exibição — não pode casar com o serviço "Pedido de materiais".
const textoDoChamado = (i: IItemFila) => [i.observacoes, ...i.registrosTecnicos.map((r) => r.replace(/^Materiais: /, ''))].join('\n');
const pedido = (f: FolhaCatalogo) => ({
	categoria_id: f.categoria.id, subcategoria_id: f.subcategoria?.id ?? null, solicitacao_id: f.solicitacao?.id ?? null,
});

export function FilaReclassificacao({ arvore, tipos, anos, resumoInicial, buscaInicial }: {
	arvore: ArvoreSugestao[];
	tipos: { id: string; nome: string }[];
	anos: number[];
	resumoInicial: IResumoFila | null;
	buscaInicial: string;
}) {
	const folhas = useMemo(() => folhasDoCatalogo(arvore), [arvore]);
	const [filtros, setFiltros] = useState<FiltroFila>({ modo: buscaInicial ? 'todos' : 'pendentes', busca: buscaInicial, pagina: 1 });
	const [termo, setTermo] = useState(buscaInicial);
	const [dados, setDados] = useState<Pagina | null>(null);
	const [resumo, setResumo] = useState(resumoInicial);
	const [atualId, setAtualId] = useState<string | null>(null);
	const [selecionados, setSelecionados] = useState<Set<string>>(new Set());
	const [ocupado, setOcupado] = useState(false);
	const painel = useRef<HTMLDivElement>(null);

	const buscar = useCallback((f: FiltroFila) => servico.listarFila(f).then((r) => {
		if (!r.ok) { toast.error(r.error); return null; }
		setDados(r.data);
		return r.data;
	}), []);

	// Recarrega quando os filtros mudam; o primeiro da lista vira o atual.
	useEffect(() => {
		void buscar(filtros).then((d) => { if (d) { setAtualId(d.itens[0]?.id ?? null); setSelecionados(new Set()); } });
	}, [buscar, filtros]);

	// Busca com atraso, para não consultar a cada tecla.
	useEffect(() => {
		const t = setTimeout(() => setFiltros((f) => (f.busca === termo ? f : { ...f, busca: termo, pagina: 1 })), 350);
		return () => clearTimeout(t);
	}, [termo]);

	const itens = useMemo(() => dados?.itens ?? [], [dados]);
	const atual = itens.find((i) => i.id === atualId) ?? null;
	const sugestoes = useMemo(() => {
		const m = new Map<string, Sugestao[]>();
		for (const i of itens) m.set(i.id, sugerir(textoDoChamado(i), folhas, { categoriaAtual: i.categoria?.id }));
		return m;
	}, [itens, folhas]);
	const emLote = selecionados.size > 0;

	/** Sugestões mais frequentes entre os selecionados. */
	const sugestoesLote = useMemo(() => {
		const contagem = new Map<string, { folha: FolhaCatalogo; vezes: number }>();
		for (const id of selecionados) {
			for (const s of sugestoes.get(id) ?? []) {
				const c = contagem.get(s.folha.chave) ?? { folha: s.folha, vezes: 0 };
				c.vezes++;
				contagem.set(s.folha.chave, c);
			}
		}
		return [...contagem.values()].sort((a, b) => b.vezes - a.vezes).slice(0, 3);
	}, [selecionados, sugestoes]);

	const mudaFiltro = (parcial: Partial<FiltroFila>) => setFiltros((f) => ({ ...f, ...parcial, pagina: parcial.pagina ?? 1 }));

	async function recarregar(proximo: string | null) {
		const [d, r] = await Promise.all([buscar(filtros), servico.resumoFila()]);
		if (r.ok) setResumo(r.data);
		if (d) setAtualId(d.itens.some((i) => i.id === proximo) ? proximo : d.itens[0]?.id ?? null);
	}

	function vizinho(id: string, passo = 1) {
		const idx = itens.findIndex((i) => i.id === id);
		return itens[idx + passo]?.id ?? itens[idx - passo]?.id ?? null;
	}

	async function executar(
		acao: () => Promise<{ ok: true; data: IEstadoClassificacao[] } | { ok: false; error: string }>,
		mensagem: string,
		ids: string[],
	) {
		setOcupado(true);
		try {
			const r = await acao();
			if (!r.ok) { toast.error(r.error); return; }
			const anteriores = r.data;
			toast.success(mensagem, {
				duration: 8000,
				action: {
					label: 'Desfazer',
					onClick: () => {
						void servico.desfazer(anteriores).then((d) => {
							if (d.ok) { toast.info('Alteração desfeita.'); void recarregar(ids[0]); } else toast.error(d.error);
						});
					},
				},
			});
			const proximo = ids.length === 1 && filtros.modo !== 'todos' ? vizinho(ids[0]) : ids.length === 1 ? ids[0] : null;
			setSelecionados(new Set());
			await recarregar(proximo);
		} finally {
			setOcupado(false);
		}
	}

	const aplicar = (ids: string[], f: FolhaCatalogo) => executar(
		() => servico.reclassificar(ids, pedido(f)),
		ids.length === 1 ? `${ids[0]} → ${f.categoria.nome} › ${f.rotulo}` : `${ids.length} chamados → ${f.rotulo}`,
		ids,
	);
	const foraDoCatalogo = (ids: string[], fora = true) => executar(
		() => servico.marcarForaCatalogo(ids, fora),
		fora ? `${ids.length === 1 ? ids[0] : `${ids.length} chamados`} marcado(s) como fora do catálogo` : 'Chamado(s) de volta à fila',
		ids,
	);

	// Atalhos: 1–3 aplicam sugestão, J/K navegam, F = fora do catálogo.
	useEffect(() => {
		function tecla(e: KeyboardEvent) {
			const alvo = e.target as HTMLElement;
			if (ocupado || e.ctrlKey || e.metaKey || e.altKey || alvo.closest('input, textarea, [role=dialog], [cmdk-root]')) return;
			if (!atual || emLote) return;
			const s = sugestoes.get(atual.id) ?? [];
			if (['1', '2', '3'].includes(e.key) && s[Number(e.key) - 1]) { e.preventDefault(); void aplicar([atual.id], s[Number(e.key) - 1].folha); }
			else if (e.key === 'j') setAtualId(vizinho(atual.id, 1) ?? atual.id);
			else if (e.key === 'k') setAtualId(vizinho(atual.id, -1) ?? atual.id);
			else if (e.key === 'f' && !atual.fora_catalogo) void foraDoCatalogo([atual.id]);
		}
		window.addEventListener('keydown', tecla);
		return () => window.removeEventListener('keydown', tecla);
	});

	const revisados = resumo ? resumo.classificados + resumo.fora : 0;
	const paginas = dados ? Math.max(1, Math.ceil(dados.total / dados.limite)) : 1;
	const todosDaPaginaMarcados = itens.length > 0 && itens.every((i) => selecionados.has(i.id));

	return (
		<div className='mt-4 space-y-4'>
			{/* Progresso geral */}
			{resumo && (
				<section className='rounded-xl border bg-card p-4 shadow-xs'>
					<div className='flex flex-wrap items-end justify-between gap-3'>
						<div>
							<p className='text-sm text-muted-foreground'>Chamados com classificação completa</p>
							<p className='text-2xl font-semibold tabular-nums'>
								{revisados} <span className='text-base font-normal text-muted-foreground'>de {resumo.total}</span>
							</p>
						</div>
						<div className='flex flex-wrap gap-2 text-sm'>
							<Badge variant='secondary' className='gap-1.5 py-1'><Inbox className='size-3.5' /> {resumo.pendentes} pendentes</Badge>
							<Badge variant='secondary' className='py-1'>{resumo.classificados} classificados</Badge>
							<Badge variant='secondary' className='gap-1.5 py-1'><ArchiveX className='size-3.5' /> {resumo.fora} fora do catálogo</Badge>
						</div>
					</div>
					<Progress value={resumo.total ? (revisados / resumo.total) * 100 : 0} className='mt-3 h-2' aria-label='Progresso da reclassificação' />
					<div className='mt-3 flex flex-wrap gap-2'>
						{resumo.porTipo.filter((t) => t.pendentes > 0).map((t) => {
							const valor = t.tipo_id ?? 'nenhum';
							const ativo = filtros.tipo_id === valor;
							return (
								<button
									key={valor} type='button'
									onClick={() => mudaFiltro({ tipo_id: ativo ? '' : valor })}
									className={cn('rounded-full border px-3 py-1 text-xs transition hover:border-primary', ativo && 'border-primary bg-primary/10 text-primary')}>
									{t.nome}: <strong>{t.pendentes}</strong> pendentes
								</button>
							);
						})}
					</div>
				</section>
			)}

			{/* Filtros */}
			<div className='flex flex-wrap items-center gap-2'>
				<Tabs value={filtros.modo} onValueChange={(v) => mudaFiltro({ modo: v as ModoFila })}>
					<TabsList>
						<TabsTrigger value='pendentes'>Pendentes</TabsTrigger>
						<TabsTrigger value='classificados'>Classificados</TabsTrigger>
						<TabsTrigger value='fora'>Fora do catálogo</TabsTrigger>
						<TabsTrigger value='todos'>Todos</TabsTrigger>
					</TabsList>
				</Tabs>
				<div className='relative w-full flex-1 sm:w-auto sm:min-w-64'>
					<Search className='pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground' />
					<Input value={termo} onChange={(e) => setTermo(e.target.value)} placeholder='Buscar na descrição, nº do chamado ou sala…' className='pl-9' aria-label='Buscar chamados' />
				</div>
				<Select value={filtros.tipo_id || TODOS} onValueChange={(v) => mudaFiltro({ tipo_id: v === TODOS ? '' : v })}>
					<SelectTrigger className='w-full sm:w-44 sm:shrink-0' aria-label='Tipo antigo'><SelectValue /></SelectTrigger>
					<SelectContent>
						<SelectItem value={TODOS}>Todos os tipos</SelectItem>
						{tipos.map((t) => <SelectItem key={t.id} value={t.id}>Tipo: {t.nome}</SelectItem>)}
						<SelectItem value='nenhum'>Sem tipo (catálogo novo)</SelectItem>
					</SelectContent>
				</Select>
				<Select value={filtros.categoria_id || TODOS} onValueChange={(v) => mudaFiltro({ categoria_id: v === TODOS ? '' : v })}>
					<SelectTrigger className='w-full sm:w-52 sm:shrink-0' aria-label='Categoria atual'><SelectValue /></SelectTrigger>
					<SelectContent>
						<SelectItem value={TODOS}>Qualquer categoria</SelectItem>
						<SelectItem value='nenhuma'>Sem categoria</SelectItem>
						{arvore.map((c) => <SelectItem key={c.id} value={c.id}>{c.nome}</SelectItem>)}
					</SelectContent>
				</Select>
				<Select value={filtros.ano ? String(filtros.ano) : TODOS} onValueChange={(v) => mudaFiltro({ ano: v === TODOS ? undefined : Number(v) })}>
					<SelectTrigger className='min-w-0 flex-1 whitespace-nowrap sm:w-40 sm:flex-none sm:shrink-0' aria-label='Ano'><SelectValue /></SelectTrigger>
					<SelectContent>
						<SelectItem value={TODOS}>Todos os anos</SelectItem>
						{anos.map((a) => <SelectItem key={a} value={String(a)}>{a}</SelectItem>)}
					</SelectContent>
				</Select>
				<Ajuda {...AJUDA.reclassificacao.atalhos} />
			</div>

			<div className='grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,1fr)_26rem]'>
				{/* Lista */}
				<section className='overflow-hidden rounded-xl border bg-card shadow-xs' aria-label='Chamados'>
					<div className='flex items-center gap-3 border-b px-3 py-2 text-sm'>
						<Checkbox
							checked={todosDaPaginaMarcados}
							onCheckedChange={(v) => setSelecionados(v ? new Set(itens.map((i) => i.id)) : new Set())}
							aria-label='Selecionar todos desta página'
							disabled={!itens.length}
						/>
						<span className='text-muted-foreground'>
							{dados ? `${dados.total} chamado${dados.total === 1 ? '' : 's'}` : 'Carregando…'}
							{emLote && <> · <strong className='text-foreground'>{selecionados.size} selecionado{selecionados.size > 1 ? 's' : ''}</strong></>}
						</span>
						<Ajuda {...AJUDA.reclassificacao.lote} />
					</div>
					{dados && itens.length === 0 && (
						<p className='px-4 py-10 text-center text-sm text-muted-foreground'>
							{filtros.modo === 'pendentes' ? 'Nenhum chamado pendente com esses filtros. 🎉' : 'Nenhum chamado encontrado.'}
						</p>
					)}
					<ul className='divide-y'>
						{itens.map((i) => {
							const s = sugestoes.get(i.id)?.[0];
							const ativo = i.id === atualId;
							return (
								<li key={i.id} className={cn('flex gap-3 px-3 py-2.5 transition', ativo ? 'bg-primary/5 shadow-[inset_3px_0] shadow-primary' : 'hover:bg-muted/50')}>
									<Checkbox
										className='mt-1'
										checked={selecionados.has(i.id)}
										onCheckedChange={(v) => setSelecionados((atuais) => {
											const novo = new Set(atuais);
											if (v) novo.add(i.id); else novo.delete(i.id);
											return novo;
										})}
										aria-label={`Selecionar ${i.id}`}
									/>
									<button type='button' className='min-w-0 flex-1 text-left' onClick={() => { setAtualId(i.id); painel.current?.scrollIntoView({ block: 'nearest' }); }}>
										<span className='flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground'>
											<strong className='text-sm text-foreground'>{i.id}</strong>
											<span>{new Date(i.data_solicitacao).toLocaleDateString('pt-BR')}</span>
											{i.tipo && <Badge variant='outline' className='h-5 px-1.5 text-[11px]'>{i.tipo.nome}</Badge>}
											{i.categoria && <Badge variant='secondary' className='h-5 px-1.5 text-[11px]'>{classificacaoAtual(i)}</Badge>}
											{i.fora_catalogo && <Badge variant='outline' className='h-5 border-dashed px-1.5 text-[11px]'>fora do catálogo</Badge>}
										</span>
										<span className='mt-0.5 line-clamp-2 block text-sm'>{i.observacoes || <em className='text-muted-foreground'>sem descrição</em>}</span>
										{s && i.pendente && (
											<span className='mt-1 flex items-center gap-1 text-xs text-primary'>
												<Sparkles className='size-3' /> {s.folha.rotulo}
											</span>
										)}
									</button>
								</li>
							);
						})}
					</ul>
					{dados && paginas > 1 && (
						<div className='flex items-center justify-between border-t px-3 py-2 text-sm'>
							<Button variant='ghost' size='sm' disabled={dados.pagina <= 1} onClick={() => mudaFiltro({ pagina: dados.pagina - 1 })}>
								<ChevronLeft className='size-4' /> Anterior
							</Button>
							<span className='text-muted-foreground'>Página {dados.pagina} de {paginas}</span>
							<Button variant='ghost' size='sm' disabled={dados.pagina >= paginas} onClick={() => mudaFiltro({ pagina: dados.pagina + 1 })}>
								Próxima <ChevronRight className='size-4' />
							</Button>
						</div>
					)}
				</section>

				{/* Painel */}
				<div ref={painel} className='lg:sticky lg:top-4'>
					{emLote ? (
						<section className='space-y-4 rounded-xl border border-primary/40 bg-card p-4 shadow-sm'>
							<header className='flex items-center justify-between gap-2'>
								<h2 className='font-semibold'>{selecionados.size} chamado{selecionados.size > 1 ? 's' : ''} selecionado{selecionados.size > 1 ? 's' : ''}</h2>
								<Button variant='ghost' size='sm' onClick={() => setSelecionados(new Set())}><X className='size-4' /> Limpar</Button>
							</header>
							{sugestoesLote.length > 0 && (
								<div className='space-y-2'>
									<p className='flex items-center gap-1.5 text-sm font-medium'><Sparkles className='size-4 text-primary' /> Sugestões mais comuns <Ajuda {...AJUDA.reclassificacao.sugestoes} /></p>
									{sugestoesLote.map(({ folha, vezes }) => (
										<BotaoSugestao key={folha.chave} folha={folha} detalhe={`sugerida para ${vezes} de ${selecionados.size}`} desabilitado={ocupado}
											onClick={() => void aplicar([...selecionados], folha)} />
									))}
								</div>
							)}
							<div className='space-y-1.5'>
								<p className='text-sm font-medium'>Aplicar a todos os selecionados</p>
								<SeletorClassificacao folhas={folhas} desabilitado={ocupado} onEscolher={(f) => void aplicar([...selecionados], f)} />
							</div>
							<div className='flex items-center gap-1 border-t pt-3'>
								<Button variant='outline' size='sm' disabled={ocupado} onClick={() => void foraDoCatalogo([...selecionados])}>
									<ArchiveX className='size-4' /> Fora do catálogo
								</Button>
								<Ajuda {...AJUDA.reclassificacao.foraCatalogo} />
							</div>
						</section>
					) : atual ? (
						<DetalheChamado
							item={atual}
							sugestoes={sugestoes.get(atual.id) ?? []}
							folhas={folhas}
							ocupado={ocupado}
							onAplicar={(f) => void aplicar([atual.id], f)}
							onFora={(fora) => void foraDoCatalogo([atual.id], fora)}
							onPular={() => setAtualId(vizinho(atual.id) ?? atual.id)}
						/>
					) : (
						<section className='rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground'>
							{dados ? 'Selecione um chamado na lista.' : <Loader2 className='mx-auto size-5 animate-spin' />}
						</section>
					)}
				</div>
			</div>
		</div>
	);
}

function BotaoSugestao({ folha, detalhe, atalho, onClick, desabilitado }: {
	folha: FolhaCatalogo; detalhe?: string; atalho?: number; onClick: () => void; desabilitado?: boolean;
}) {
	return (
		<button
			type='button' onClick={onClick} disabled={desabilitado}
			className='group flex w-full items-center gap-3 rounded-lg border p-2.5 text-left transition hover:border-primary hover:bg-primary/5 disabled:opacity-50'>
			<span className='grid size-8 shrink-0 place-items-center rounded-md bg-primary/10 text-primary group-hover:bg-primary group-hover:text-primary-foreground'>
				<IconeCatalogo nome={folha.categoria.icone} className='size-4' />
			</span>
			<span className='min-w-0 flex-1'>
				<span className='block text-sm font-medium leading-snug'>{folha.solicitacao?.nome ?? folha.subcategoria?.nome ?? folha.categoria.nome}</span>
				<span className='block truncate text-xs text-muted-foreground'>
					{[folha.categoria.nome, folha.solicitacao ? folha.subcategoria?.nome : null].filter(Boolean).join(' › ')}
					{detalhe && ` · ${detalhe}`}
				</span>
			</span>
			{atalho && <kbd className='rounded border bg-muted px-1.5 text-xs text-muted-foreground'>{atalho}</kbd>}
		</button>
	);
}

function DetalheChamado({ item, sugestoes, folhas, ocupado, onAplicar, onFora, onPular }: {
	item: IItemFila;
	sugestoes: Sugestao[];
	folhas: FolhaCatalogo[];
	ocupado: boolean;
	onAplicar: (f: FolhaCatalogo) => void;
	onFora: (fora: boolean) => void;
	onPular: () => void;
}) {
	return (
		<section className='space-y-4 rounded-xl border bg-card p-4 shadow-sm' aria-labelledby='titulo-atual'>
			<header className='flex items-start justify-between gap-2'>
				<div>
					<h2 id='titulo-atual' className='text-lg font-semibold'>Chamado {item.id}</h2>
					<p className='text-xs text-muted-foreground'>
						{new Date(item.data_solicitacao).toLocaleDateString('pt-BR')} · {STATUS[item.status]}
						{item.tipo && <> · tipo antigo <strong>{item.tipo.nome}</strong></>}
					</p>
				</div>
				<Button asChild variant='ghost' size='sm'>
					<Link href={`/chamados/detalhes/${item.id}`} target='_blank'><ExternalLink className='size-4' /> Abrir</Link>
				</Button>
			</header>

			<div className='space-y-2 text-sm'>
				<p className='flex items-center gap-1.5 text-xs text-muted-foreground'>
					<MapPin className='size-3.5' /> {[item.unidade, rotuloAndar(item.andar), item.sala].filter(Boolean).join(' · ')}
				</p>
				<p className='max-h-48 overflow-y-auto whitespace-pre-wrap rounded-lg bg-muted/50 p-3'>{item.observacoes || <em className='text-muted-foreground'>sem descrição</em>}</p>
				{item.registrosTecnicos.length > 0 && (
					<div className='rounded-lg border border-dashed p-3'>
						<p className='mb-1 flex items-center gap-1.5 text-xs font-medium text-muted-foreground'><Wrench className='size-3.5' /> Registrado pelo técnico</p>
						{item.registrosTecnicos.map((r, n) => <p key={n} className='whitespace-pre-wrap text-sm'>{r}</p>)}
					</div>
				)}
				<p className='text-xs text-muted-foreground'>
					Classificação atual: <strong className='text-foreground'>{classificacaoAtual(item) || 'nenhuma'}</strong>
					{item.fora_catalogo && ' · fora do catálogo'}
				</p>
			</div>

			<div className='space-y-2'>
				<p className='flex items-center gap-1.5 text-sm font-medium'>
					<Sparkles className='size-4 text-primary' /> Sugestões <Ajuda {...AJUDA.reclassificacao.sugestoes} />
				</p>
				{sugestoes.length === 0 && <p className='text-sm text-muted-foreground'>Nenhuma sugestão para este texto — escolha no catálogo abaixo.</p>}
				{sugestoes.map((s, n) => (
					<BotaoSugestao
						key={s.folha.chave} folha={s.folha} atalho={n + 1} desabilitado={ocupado}
						detalhe={`${s.forca === 'forte' ? 'forte' : 'possível'}: ${s.motivos.join(', ')}`}
						onClick={() => onAplicar(s.folha)}
					/>
				))}
				<SeletorClassificacao folhas={folhas} desabilitado={ocupado} onEscolher={onAplicar} />
			</div>

			<footer className='flex flex-wrap items-center gap-1 border-t pt-3'>
				{item.fora_catalogo ? (
					<Button variant='outline' size='sm' disabled={ocupado} onClick={() => onFora(false)}>
						<Undo2 className='size-4' /> Voltar para a fila
					</Button>
				) : (
					<Button variant='outline' size='sm' disabled={ocupado} onClick={() => onFora(true)}>
						<ArchiveX className='size-4' /> Fora do catálogo
					</Button>
				)}
				<Ajuda {...AJUDA.reclassificacao.foraCatalogo} />
				<Button variant='ghost' size='sm' className='ml-auto' disabled={ocupado} onClick={onPular}>
					Pular <ChevronRight className='size-4' />
				</Button>
			</footer>
		</section>
	);
}
