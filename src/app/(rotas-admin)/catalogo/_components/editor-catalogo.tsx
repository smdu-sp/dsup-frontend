'use client';

import { useMemo, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { ArrowDown, ArrowUp, ChevronRight, EllipsisVertical, Eye, EyeOff, Pencil, Plus } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuSeparator,
	DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Ajuda } from '@/components/ajuda';
import { AJUDA, type TextoAjuda } from '@/lib/ajuda';
import { FRENTES } from '@/lib/frente';
import { IconeCatalogo } from '@/components/icone-catalogo';
import { cn } from '@/lib/utils';
import * as catalogo from '@/shared/services/catalogo.services';
import type { ICategoriaCatalogo, NivelCatalogo } from '@/shared/services/catalogo.services';
import { FormItemCatalogo, type EdicaoCatalogo } from './form-item-catalogo';

interface ItemColuna {
	id: string;
	nome: string;
	descricao: string | null;
	icone?: string | null;
	status: boolean;
	totalChamados: number;
	/** Quantidade de filhos ativos (subcategorias/solicitações). */
	filhos?: number;
	frente?: keyof typeof FRENTES;
}

const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;

export function EditorCatalogo({ arvore }: { arvore: ICategoriaCatalogo[] }) {
	const router = useRouter();
	const [, iniciar] = useTransition();
	const [mostrarInativos, setMostrarInativos] = useState(false);
	const [catId, setCatId] = useState<string | undefined>(arvore[0]?.id);
	const [subId, setSubId] = useState<string | undefined>(arvore[0]?.subcategorias[0]?.id);
	const [edicao, setEdicao] = useState<EdicaoCatalogo | null>(null);

	const visivel = <T extends { status: boolean }>(lista: T[]) => (mostrarInativos ? lista : lista.filter((i) => i.status));

	const categorias = visivel(arvore);
	const categoria = categorias.find((c) => c.id === catId) ?? categorias[0];
	const subcategorias = categoria ? visivel(categoria.subcategorias) : [];
	const subcategoria = subcategorias.find((s) => s.id === subId) ?? subcategorias[0];
	const solicitacoes = subcategoria ? visivel(subcategoria.solicitacoes) : [];

	const resumo = useMemo(() => {
		const subs = arvore.flatMap((c) => c.subcategorias);
		return { categorias: arvore.length, subcategorias: subs.length, solicitacoes: subs.flatMap((s) => s.solicitacoes).length };
	}, [arvore]);

	function executar(acao: () => Promise<{ ok: boolean; error?: string }>, sucesso: string) {
		iniciar(async () => {
			const r = await acao();
			if (!r.ok) toast.error(r.error ?? 'Não foi possível concluir.');
			else {
				toast.success(sucesso);
				router.refresh();
			}
		});
	}

	/** Move dentro da lista completa de irmãos (inclusive inativos), para a ordem salva ser estável. */
	function mover(nivel: NivelCatalogo, irmaos: { id: string }[], id: string, direcao: -1 | 1) {
		const ids = irmaos.map((i) => i.id);
		const de = ids.indexOf(id);
		const para = de + direcao;
		if (de < 0 || para < 0 || para >= ids.length) return;
		[ids[de], ids[para]] = [ids[para], ids[de]];
		executar(() => catalogo.reordenar(nivel, ids), 'Ordem atualizada');
	}

	function acoes(nivel: NivelCatalogo, irmaosTodos: { id: string }[]) {
		return {
			onMover: (id: string, d: -1 | 1) => mover(nivel, irmaosTodos, id, d),
			onStatus: (id: string, status: boolean) =>
				executar(() => catalogo.alterarStatus(nivel, id, status), status ? 'Item reativado' : 'Item desativado'),
		};
	}

	return (
		<div className='flex flex-col gap-4'>
			<div className='flex flex-wrap items-center justify-between gap-3'>
				<p className='text-sm text-muted-foreground'>
					{plural(resumo.categorias, 'categoria', 'categorias')} · {plural(resumo.subcategorias, 'subcategoria', 'subcategorias')} ·{' '}
					{plural(resumo.solicitacoes, 'solicitação', 'solicitações')}
				</p>
				<div className='flex items-center gap-2'>
					<Switch id='mostrar-inativos' checked={mostrarInativos} onCheckedChange={setMostrarInativos} />
					<Label htmlFor='mostrar-inativos' className='font-normal'>
						Mostrar inativos
					</Label>
					<Ajuda {...AJUDA.catalogo.inativos} />
				</div>
			</div>

			<div className='grid grid-cols-1 gap-4 lg:grid-cols-3'>
				<Coluna
					titulo='Categorias'
					ajuda={AJUDA.catalogo.categoria}
					nivel='categoria'
					itens={categorias.map((c) => ({ ...c, filhos: c.subcategorias.filter((s) => s.status).length }))}
					selecionado={categoria?.id}
					onSelecionar={(id) => {
						setCatId(id);
						setSubId(undefined);
					}}
					onNovo={() => setEdicao({ nivel: 'categoria' })}
					onEditar={(item) => setEdicao({ nivel: 'categoria', item })}
					vazio='Nenhuma categoria cadastrada.'
					{...acoes('categoria', arvore)}
				/>
				<Coluna
					titulo='Subcategorias'
					subtitulo={categoria?.nome}
					ajuda={AJUDA.catalogo.subcategoria}
					nivel='subcategoria'
					itens={subcategorias.map((s) => ({ ...s, filhos: s.solicitacoes.filter((o) => o.status).length }))}
					selecionado={subcategoria?.id}
					onSelecionar={setSubId}
					onNovo={categoria ? () => setEdicao({ nivel: 'subcategoria', paiId: categoria.id, paiNome: categoria.nome }) : undefined}
					onEditar={(item) => setEdicao({ nivel: 'subcategoria', paiId: categoria!.id, paiNome: categoria!.nome, item })}
					vazio={categoria ? 'Esta categoria ainda não tem subcategorias.' : 'Escolha uma categoria.'}
					{...acoes('subcategoria', categoria?.subcategorias ?? [])}
				/>
				<Coluna
					titulo='Solicitações'
					subtitulo={subcategoria?.nome}
					ajuda={AJUDA.catalogo.solicitacao}
					nivel='solicitacao'
					itens={solicitacoes.map((s) => ({ ...s, frente: s.frente_padrao }))}
					onNovo={
						subcategoria ? () => setEdicao({ nivel: 'solicitacao', paiId: subcategoria.id, paiNome: `${categoria!.nome} › ${subcategoria.nome}` }) : undefined
					}
					onEditar={(item) => {
						const sol = subcategoria!.solicitacoes.find((s) => s.id === item.id)!;
						setEdicao({ nivel: 'solicitacao', paiId: subcategoria!.id, paiNome: `${categoria!.nome} › ${subcategoria!.nome}`, item: sol });
					}}
					vazio={
						subcategoria
							? 'Sem solicitações ainda. Enquanto estiver vazia, quem escolher esta subcategoria cai na opção "Não encontrei" e a triagem classifica.'
							: 'Escolha uma subcategoria.'
					}
					{...acoes('solicitacao', subcategoria?.solicitacoes ?? [])}
				/>
			</div>

			<FormItemCatalogo edicao={edicao} onFechar={() => setEdicao(null)} />
		</div>
	);
}

function Coluna({
	titulo,
	subtitulo,
	ajuda,
	nivel,
	itens,
	selecionado,
	onSelecionar,
	onNovo,
	onEditar,
	onStatus,
	onMover,
	vazio,
}: {
	titulo: string;
	subtitulo?: string;
	ajuda: TextoAjuda;
	nivel: NivelCatalogo;
	itens: ItemColuna[];
	selecionado?: string;
	onSelecionar?: (id: string) => void;
	onNovo?: () => void;
	onEditar: (item: ItemColuna) => void;
	onStatus: (id: string, status: boolean) => void;
	onMover: (id: string, direcao: -1 | 1) => void;
	vazio: string;
}) {
	const selecionavel = !!onSelecionar;
	return (
		<section className='flex min-h-[420px] flex-col overflow-hidden rounded-2xl border border-border/70 bg-card shadow-xs' aria-label={titulo}>
			<header className='flex items-center justify-between gap-2 border-b border-border/70 px-4 py-3'>
				<div className='min-w-0'>
					<div className='flex items-center gap-1'>
						<h2 className='text-base font-semibold'>{titulo}</h2>
						<Ajuda {...ajuda} />
					</div>
					{subtitulo && <p className='truncate text-xs text-muted-foreground'>em {subtitulo}</p>}
				</div>
				<Button size='sm' onClick={onNovo} disabled={!onNovo}>
					<Plus /> Nova
				</Button>
			</header>

			{itens.length === 0 ? (
				<p className='m-4 rounded-lg border border-dashed p-4 text-sm text-muted-foreground'>{vazio}</p>
			) : (
				<ul className='flex flex-col gap-1 overflow-y-auto p-2 lg:max-h-[60vh]'>
					{itens.map((item, i) => {
						const ativo = item.id === selecionado;
						const conteudo = (
							<>
								{nivel !== 'solicitacao' && (
									<span className={cn('grid size-9 shrink-0 place-items-center rounded-lg', ativo ? 'bg-primary-foreground/15' : 'bg-primary/10 text-primary')}>
										<IconeCatalogo nome={item.icone} className='size-[18px]' />
									</span>
								)}
								<span className='min-w-0 flex-1'>
									<span className='flex items-center gap-1.5'>
										<span className={cn('line-clamp-2 text-sm font-medium leading-snug', !item.status && 'line-through opacity-70')} title={item.nome}>{item.nome}</span>
										{!item.status && <Badge variant='outline'>Inativo</Badge>}
									</span>
									<span className={cn('mt-0.5 flex flex-wrap gap-x-2 text-xs', ativo ? 'text-primary-foreground/80' : 'text-muted-foreground')}>
										{item.filhos !== undefined && (
											<span>{plural(item.filhos, nivel === 'categoria' ? 'subcategoria' : 'solicitação', nivel === 'categoria' ? 'subcategorias' : 'solicitações')}</span>
										)}
										{item.frente && <span>{FRENTES[item.frente].curto}</span>}
										<span>{plural(item.totalChamados, 'chamado', 'chamados')}</span>
									</span>
								</span>
								{selecionavel && <ChevronRight className='size-4 shrink-0 opacity-60' />}
							</>
						);
						return (
							<li key={item.id} className='group flex items-center gap-1'>
								{selecionavel ? (
									<button
										type='button'
										onClick={() => onSelecionar!(item.id)}
										aria-current={ativo ? 'true' : undefined}
										className={cn(
											'flex min-w-0 flex-1 items-center gap-3 rounded-lg px-2.5 py-2 text-left transition-colors',
											ativo ? 'bg-primary text-primary-foreground' : 'hover:bg-accent',
										)}>
										{conteudo}
									</button>
								) : (
									<div className='flex min-w-0 flex-1 items-center gap-3 rounded-lg px-2.5 py-2'>{conteudo}</div>
								)}
								<DropdownMenu>
									<DropdownMenuTrigger asChild>
										<Button size='icon' variant='ghost' className='size-8 shrink-0 text-muted-foreground' aria-label={`Ações de ${item.nome}`}>
											<EllipsisVertical />
										</Button>
									</DropdownMenuTrigger>
									<DropdownMenuContent align='end'>
										<DropdownMenuItem onClick={() => onEditar(item)}>
											<Pencil /> Editar
										</DropdownMenuItem>
										<DropdownMenuItem disabled={i === 0} onClick={() => onMover(item.id, -1)}>
											<ArrowUp /> Mover para cima
										</DropdownMenuItem>
										<DropdownMenuItem disabled={i === itens.length - 1} onClick={() => onMover(item.id, 1)}>
											<ArrowDown /> Mover para baixo
										</DropdownMenuItem>
										<DropdownMenuSeparator />
										<DropdownMenuItem onClick={() => onStatus(item.id, !item.status)}>
											{item.status ? (
												<>
													<EyeOff /> Desativar
												</>
											) : (
												<>
													<Eye /> Reativar
												</>
											)}
										</DropdownMenuItem>
									</DropdownMenuContent>
								</DropdownMenu>
							</li>
						);
					})}
				</ul>
			)}
		</section>
	);
}
