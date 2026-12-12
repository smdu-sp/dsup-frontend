'use client';

import { CircleHelp } from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { cn } from '@/lib/utils';
import type { TextoAjuda } from '@/lib/ajuda';

/**
 * Botão "?" com uma explicação curta do que o campo/tela faz. Os textos ficam
 * em lib/ajuda.ts. Ex.: <Ajuda {...AJUDA.catalogo.frente} />
 */
export function Ajuda({ titulo, texto, className }: TextoAjuda & { className?: string }) {
	return (
		<Popover>
			<PopoverTrigger asChild>
				<button
					type='button'
					aria-label={`Ajuda: ${titulo}`}
					className={cn(
						'inline-grid size-5 shrink-0 place-items-center rounded-full text-muted-foreground transition-colors hover:bg-accent hover:text-primary focus-visible:outline-2 focus-visible:outline-ring',
						className,
					)}>
					<CircleHelp className='size-4' />
				</button>
			</PopoverTrigger>
			<PopoverContent className='w-80 text-sm' align='start'>
				<p className='mb-1 font-semibold'>{titulo}</p>
				<p className='leading-relaxed text-muted-foreground'>{texto}</p>
			</PopoverContent>
		</Popover>
	);
}
