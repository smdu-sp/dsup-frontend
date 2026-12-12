import type { ReactNode } from 'react';
import { Badge } from '@/components/ui/badge';
import { CLASSE_TOM, type Tom } from '@/lib/chamado';
import { cn } from '@/lib/utils';

/** Etiqueta colorida (status, prioridade, perfil). A cor acompanha o texto, nunca o substitui. */
export function Selo({ tom = 'neutro', children, className, title }: { tom?: Tom; children: ReactNode; className?: string; title?: string }) {
	return (
		<Badge variant='outline' title={title} className={cn(CLASSE_TOM[tom], className)}>
			{children}
		</Badge>
	);
}
