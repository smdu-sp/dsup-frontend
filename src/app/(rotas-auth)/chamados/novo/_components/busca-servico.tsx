'use client';

import { useMemo, useState } from 'react';
import { Search, X } from 'lucide-react';
import { Ajuda } from '@/components/ajuda';
import { IconeCatalogo } from '@/components/icone-catalogo';
import { Input } from '@/components/ui/input';
import { AJUDA } from '@/lib/ajuda';
import type {
	ICategoriaCatalogo, ISolicitacaoCatalogo, ISubcategoriaCatalogo,
} from '@/shared/services/catalogo.services';

export interface ResultadoBusca {
	categoria: ICategoriaCatalogo;
	subcategoria: ISubcategoriaCatalogo;
	solicitacao: ISolicitacaoCatalogo | null;
}

const normaliza = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

interface Entrada extends ResultadoBusca {
	nome: string;
	principal: string;
	extra: string;
}

/**
 * "O que você precisa?": procura em serviços (nome, descrição e
 * palavras-chave) e em subcategorias que ainda não têm serviços. Todas as
 * palavras digitadas precisam aparecer; o que casa no nome vem primeiro.
 */
export function BuscaServico({ arvore, onEscolher }: { arvore: ICategoriaCatalogo[]; onEscolher: (r: ResultadoBusca) => void }) {
	const [termo, setTermo] = useState('');

	const indice = useMemo<Entrada[]>(() => arvore.flatMap((categoria) => categoria.subcategorias.flatMap((subcategoria): Entrada[] => {
		const contexto = normaliza(`${categoria.nome} ${subcategoria.nome}`);
		if (subcategoria.solicitacoes.length === 0) {
			return [{ categoria, subcategoria, solicitacao: null, nome: subcategoria.nome, principal: normaliza(subcategoria.nome), extra: `${contexto} ${normaliza(subcategoria.descricao ?? '')}` }];
		}
		return subcategoria.solicitacoes.map((solicitacao) => ({
			categoria, subcategoria, solicitacao,
			nome: solicitacao.nome,
			principal: normaliza(solicitacao.nome),
			extra: `${normaliza(solicitacao.palavras_chave ?? '')} ${normaliza(solicitacao.descricao ?? '')} ${contexto}`,
		}));
	})), [arvore]);

	const resultados = useMemo(() => {
		const palavras = normaliza(termo).split(/\s+/).filter((p) => p.length >= 2);
		if (!palavras.length) return [];
		return indice
			.map((e) => {
				let pontos = 0;
				for (const p of palavras) {
					if (e.principal.includes(p)) pontos += 3;
					else if (e.extra.includes(p)) pontos += 1;
					else return null;
				}
				return { e, pontos };
			})
			.filter((r): r is { e: Entrada; pontos: number } => !!r)
			.sort((a, b) => b.pontos - a.pontos || a.e.nome.localeCompare(b.e.nome))
			.slice(0, 8)
			.map((r) => r.e);
	}, [indice, termo]);

	const buscando = normaliza(termo).trim().length >= 2;

	return (
		<div className='relative'>
			<div className='flex items-center gap-2'>
				<div className='relative flex-1'>
					<Search className='pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground' aria-hidden />
					<Input
						value={termo}
						onChange={(e) => setTermo(e.target.value)}
						placeholder='O que você precisa? Ex.: lâmpada queimada, cadeira quebrada, vazamento…'
						className='h-12 rounded-xl pl-9 pr-9 text-base'
						aria-label='Buscar serviço'
						role='combobox'
						aria-expanded={buscando}
						aria-controls='resultados-busca'
					/>
					{termo && (
						<button type='button' onClick={() => setTermo('')} className='absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground' aria-label='Limpar busca'>
							<X className='size-4' />
						</button>
					)}
				</div>
				<Ajuda {...AJUDA.novo.busca} />
			</div>
			{buscando && (
				<ul id='resultados-busca' role='listbox' className='absolute inset-x-0 top-full z-20 mt-2 overflow-hidden rounded-xl border bg-popover text-popover-foreground shadow-lg animate-in fade-in slide-in-from-top-1'>
					{resultados.length === 0 && (
						<li className='px-4 py-3 text-sm text-muted-foreground'>Nada encontrado para “{termo}”. Escolha a categoria mais próxima abaixo.</li>
					)}
					{resultados.map((r) => (
						<li key={r.solicitacao?.id ?? r.subcategoria.id} role='option' aria-selected={false}>
							<button
								type='button'
								onClick={() => { setTermo(''); onEscolher(r); }}
								className='flex w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-accent focus-visible:bg-accent focus-visible:outline-none'>
								<IconeCatalogo nome={r.subcategoria.icone ?? r.categoria.icone} className='size-4 shrink-0 text-primary' />
								<span className='min-w-0'>
									<span className='block truncate font-medium'>{r.nome}</span>
									<span className='block truncate text-xs text-muted-foreground'>
										{r.categoria.nome}{r.solicitacao ? ` › ${r.subcategoria.nome}` : ''}
									</span>
								</span>
							</button>
						</li>
					))}
				</ul>
			)}
		</div>
	);
}
