'use client';

import type { ReactNode } from 'react';
import { ChevronRight } from 'lucide-react';
import { cn } from '@/lib/utils';

/** Card clicável de uma etapa do assistente (categoria, subcategoria, serviço). */
export function CartaoOpcao({
	icone, titulo, descricao, rodape, onClick, selecionado = false, tracejado = false, indice = 0,
}: {
	icone?: ReactNode;
	titulo: string;
	descricao?: string | null;
	rodape?: ReactNode;
	onClick: () => void;
	selecionado?: boolean;
	tracejado?: boolean;
	indice?: number;
}) {
	return (
		<button
			type='button'
			onClick={onClick}
			aria-pressed={selecionado}
			style={{ animationDelay: `${Math.min(indice, 12) * 35}ms` }}
			className={cn(
				'group relative flex h-full w-full items-start gap-3 rounded-xl border bg-card p-4 text-left shadow-xs transition',
				'animate-in fade-in slide-in-from-bottom-2 fill-mode-both duration-300',
				'hover:-translate-y-0.5 hover:border-primary/60 hover:shadow-md focus-visible:outline-2 focus-visible:outline-ring',
				selecionado && 'border-primary ring-2 ring-primary/30',
				tracejado && 'border-dashed bg-muted/30 shadow-none',
			)}>
			{icone && (
				<span className={cn(
					'grid size-11 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary transition group-hover:bg-primary group-hover:text-primary-foreground',
					tracejado && 'bg-muted text-muted-foreground',
				)}>
					{icone}
				</span>
			)}
			<span className='min-w-0 flex-1'>
				<span className='block font-semibold leading-snug'>{titulo}</span>
				{descricao && <span className='mt-1 line-clamp-3 block text-sm text-muted-foreground'>{descricao}</span>}
				{rodape && <span className='mt-2 flex flex-wrap gap-1.5 text-xs text-muted-foreground'>{rodape}</span>}
			</span>
			<ChevronRight className='mt-1 size-4 shrink-0 text-muted-foreground opacity-0 transition group-hover:translate-x-0.5 group-hover:opacity-100' aria-hidden />
		</button>
	);
}
