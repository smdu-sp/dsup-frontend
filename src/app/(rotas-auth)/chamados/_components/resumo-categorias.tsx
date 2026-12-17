'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ChevronDown, LayoutGrid, TriangleAlert } from 'lucide-react';
import { Ajuda } from '@/components/ajuda';
import { IconeCatalogo } from '@/components/icone-catalogo';
import { Card } from '@/components/ui/card';
import { EXPLICA_ATENCAO } from '@/lib/filtro-chamados';
import { COOKIE_RESUMO, UM_ANO_SEGUNDOS } from '@/lib/preferencias-chamados';
import { temConsentimento } from '@/lib/privacidade/consentimento';
import { cn } from '@/lib/utils';
import type { IResumoCategoria } from '@/shared/services/ordem.services';


const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;

/**
 * Para a equipe, acima da lista: chamados abertos, em atendimento e que
 * precisam de atenção por categoria, agora. Cada número filtra a lista.
 */
export function ResumoCategorias({ itens, abertoInicial, categoriaAtual, visao }: {
	itens: IResumoCategoria[];
	abertoInicial: boolean;
	categoriaAtual: string;
	/** Mantém a visão da lista nos links. */
	visao: string;
}) {
	const [aberto, setAberto] = useState(abertoInicial);
	const total = itens.reduce((t, c) => ({ abertos: t.abertos + c.abertos, em: t.em + c.emAtendimento, atencao: t.atencao + c.atencao }), { abertos: 0, em: 0, atencao: 0 });
	const href = (q: Record<string, string>) => {
		const p = new URLSearchParams(q);
		if (visao === 'simples') p.set('visao', 'simples');
		return `/chamados?${p}`;
	};
	const alternar = () => {
		const novo = !aberto;
		setAberto(novo);
		if (temConsentimento('funcional')) document.cookie = `${COOKIE_RESUMO}=${novo ? 'aberto' : 'fechado'}; path=/; max-age=${UM_ANO_SEGUNDOS}; samesite=lax`;
	};

	return (
		<Card className='mb-4 gap-0 px-4 py-3 sm:px-5'>
			<div className='flex flex-wrap items-center gap-x-4 gap-y-2'>
				<button type='button' onClick={alternar} aria-expanded={aberto} aria-controls='resumo-categorias'
					className='flex items-center gap-2 rounded-md text-left font-semibold focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none'>
					<LayoutGrid className='size-4 text-muted-foreground' />
					Chamados por categoria agora
					<ChevronDown className={cn('size-4 text-muted-foreground transition-transform', aberto && 'rotate-180')} />
				</button>
				<div className='flex flex-wrap items-center gap-2 text-sm'>
					<Link href={href({ status: '1' })} className='rounded-md px-1.5 py-0.5 hover:bg-muted'><strong className='tabular-nums'>{total.abertos}</strong> abertos</Link>
					<span className='text-muted-foreground'>·</span>
					<Link href={href({ status: '2' })} className='rounded-md px-1.5 py-0.5 hover:bg-muted'><strong className='tabular-nums'>{total.em}</strong> em atendimento</Link>
					<Link href={href({ situacao: 'atencao' })}
						className={cn('flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-medium',
							total.atencao ? 'border-red-500/50 bg-red-500/10 text-red-700 hover:bg-red-500/15 dark:text-red-300' : 'text-muted-foreground hover:bg-muted')}>
						<TriangleAlert className='size-3.5' />
						{total.atencao ? `${plural(total.atencao, 'precisa', 'precisam')} de atenção` : 'Nada precisando de atenção'}
					</Link>
					<Ajuda titulo='Precisam de atenção' texto={EXPLICA_ATENCAO} />
				</div>
			</div>

			{aberto && (
				<div id='resumo-categorias' className='mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4'>
					{itens.length === 0 && <p className='text-sm text-muted-foreground'>Nenhum chamado aberto ou em atendimento.</p>}
					{itens.map((c) => {
						const chave = c.id ?? 'nenhuma';
						return (
							<div key={chave}
								className={cn('rounded-lg border p-3',
									c.atencao > 0 && 'border-red-500/50 bg-red-500/5',
									categoriaAtual === chave && 'ring-2 ring-primary/40')}>
								<Link href={href({ categoria: chave })} className='flex items-center gap-2 text-sm font-medium hover:underline'>
									<span className='grid size-7 shrink-0 place-items-center rounded-md bg-muted text-muted-foreground'>
										<IconeCatalogo nome={c.icone} className='size-4' />
									</span>
									<span className='line-clamp-1' title={c.nome}>{c.nome}</span>
								</Link>
								<div className='mt-2 grid grid-cols-3 gap-1 text-center'>
									<Numero href={href({ categoria: chave, status: '1' })} valor={c.abertos} rotulo='Abertos' />
									<Numero href={href({ categoria: chave, status: '2' })} valor={c.emAtendimento} rotulo='Em atendimento' />
									<Numero href={href({ categoria: chave, situacao: 'atencao' })} valor={c.atencao} rotulo='Atenção' destaque />
								</div>
							</div>
						);
					})}
				</div>
			)}
		</Card>
	);
}

function Numero({ href, valor, rotulo, destaque }: { href: string; valor: number; rotulo: string; destaque?: boolean }) {
	const alerta = destaque && valor > 0;
	return (
		<Link href={href} aria-label={`${valor} ${rotulo.toLowerCase()}`}
			className={cn('rounded-md px-1 py-1.5 transition-colors hover:bg-muted', alerta && 'bg-red-500/10 text-red-700 hover:bg-red-500/20 dark:text-red-300', !valor && 'text-muted-foreground')}>
			<span className={cn('flex items-center justify-center gap-1 text-lg font-semibold tabular-nums leading-tight', alerta && 'text-xl font-bold')}>
				{alerta && <TriangleAlert className='size-4' />}{valor}
			</span>
			<span className='block text-[11px] leading-tight'>{rotulo}</span>
		</Link>
	);
}
