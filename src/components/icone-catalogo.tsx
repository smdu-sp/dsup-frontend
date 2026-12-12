import { createElement, type ComponentProps } from 'react';
import type { LucideIcon } from 'lucide-react';
import { iconeCatalogo } from '@/lib/icones-catalogo';

/** Ícone de categoria/subcategoria pelo nome salvo no banco (ver lib/icones-catalogo.ts). */
export function IconeCatalogo({ nome, ...props }: { nome?: string | null } & ComponentProps<LucideIcon>) {
	return createElement(iconeCatalogo(nome), props);
}
