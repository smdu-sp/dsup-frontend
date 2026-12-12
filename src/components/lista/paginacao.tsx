'use client';

import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

const TAMANHOS = [10, 25, 50, 100];

/** Rodapé de listagem paginada: "1–10 de 95", itens por página e anterior/próxima. */
export function Paginacao({ total, pagina, limite, onPagina, onLimite, desabilitado }: {
	total: number;
	pagina: number;
	limite: number;
	onPagina: (pagina: number) => void;
	onLimite: (limite: number) => void;
	desabilitado?: boolean;
}) {
	if (!total) return null;
	const paginas = Math.max(1, Math.ceil(total / limite));
	const de = (pagina - 1) * limite + 1;
	const ate = Math.min(total, pagina * limite);
	return (
		<div className='flex flex-wrap items-center justify-end gap-x-6 gap-y-2 pt-3 text-sm text-muted-foreground'>
			<div className='flex items-center gap-2'>
				<span>Por página</span>
				<Select value={String(limite)} onValueChange={(v) => onLimite(Number(v))} disabled={desabilitado}>
					<SelectTrigger className='h-8 w-20' aria-label='Itens por página'>
						<SelectValue />
					</SelectTrigger>
					<SelectContent>
						{TAMANHOS.map((t) => (
							<SelectItem key={t} value={String(t)}>{t}</SelectItem>
						))}
					</SelectContent>
				</Select>
			</div>
			<span className='tabular-nums'>
				{de}–{ate} de {total}
			</span>
			<div className='flex items-center gap-1'>
				<Button variant='outline' size='icon' className='size-8' disabled={desabilitado || pagina <= 1} onClick={() => onPagina(pagina - 1)} aria-label='Página anterior'>
					<ChevronLeft />
				</Button>
				<Button variant='outline' size='icon' className='size-8' disabled={desabilitado || pagina >= paginas} onClick={() => onPagina(pagina + 1)} aria-label='Próxima página'>
					<ChevronRight />
				</Button>
			</div>
		</div>
	);
}
