'use client';

import { useRef, useState, type ReactNode } from 'react';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';

/** O elemento está cortado (reticências ou line-clamp)? */
export function estaCortado(el: Element | null): boolean {
	if (!el) return false;
	return el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1;
}

/**
 * Texto de uma linha que termina em reticências quando não cabe. Ao passar o
 * mouse, mostra o texto completo num tooltip — só se ele foi mesmo cortado.
 * Use em opções de listas e seletores com nomes longos.
 */
export function TextoCortado({ children, texto, className, lado = 'right' }: {
	children: ReactNode;
	/** Texto completo do tooltip; padrão: o próprio children, se for texto. */
	texto?: string;
	className?: string;
	lado?: 'top' | 'right' | 'bottom' | 'left';
}) {
	const ref = useRef<HTMLSpanElement>(null);
	const [aberto, setAberto] = useState(false);
	const completo = texto ?? (typeof children === 'string' ? children : '');
	return (
		<Tooltip delayDuration={300} open={aberto} onOpenChange={(a) => setAberto(a && !!completo && estaCortado(ref.current))}>
			<TooltipTrigger asChild>
				<span ref={ref} className={cn('min-w-0 truncate', className)}>{children}</span>
			</TooltipTrigger>
			<TooltipContent side={lado} align='start' className='max-w-sm text-sm leading-snug'>
				{completo}
			</TooltipContent>
		</Tooltip>
	);
}
