/**
 * Menu da sidebar. Cada item com `perfis` só aparece para esses perfis (DEV vê
 * tudo). Esconder o item é só conforto visual — as páginas (layouts dos grupos
 * de rota) e as actions continuam obrigadas a checar no servidor.
 */
import {
	Building2,
	CalendarClock,
	ChartNoAxesCombined,
	DoorOpen,
	FolderTree,
	FileSpreadsheet,
	House,
	ListChecks,
	Tags,
	Users,
	Wrench,
	type LucideIcon,
} from 'lucide-react';

export type Perfil = 'DEV' | 'ADM' | 'TEC' | 'USR';

export interface IMenu {
	icone: LucideIcon;
	titulo: string;
	url?: string;
	/** Perfis que veem o item. Vazio/omitido = todos os usuários logados. */
	perfis?: Perfil[];
	badge?: number;
	subItens?: ISubMenu[];
}

export interface ISubMenu {
	titulo: string;
	url: string;
	perfis?: Perfil[];
}

/** Seção "Geral". */
export const MENU_USUARIO: IMenu[] = [
	{ icone: House, titulo: 'Página Inicial', url: '/', perfis: ['ADM', 'TEC'] },
	{ icone: Wrench, titulo: 'Chamados', url: '/chamados' },
	{ icone: ListChecks, titulo: 'Reclassificação', url: '/reclassificacao', perfis: ['ADM', 'TEC'] },
];

/** Seção "Administração". */
export const MENU_ADMIN: IMenu[] = [
	{ icone: ChartNoAxesCombined, titulo: 'Painel de Indicadores', url: '/painel', perfis: ['ADM'] },
	{ icone: FolderTree, titulo: 'Catálogo de Serviços', url: '/catalogo', perfis: ['ADM'] },
	{ icone: DoorOpen, titulo: 'Salas', url: '/salas', perfis: ['ADM'] },
	{ icone: Users, titulo: 'Usuários', url: '/usuarios', perfis: ['ADM'] },
	{ icone: Building2, titulo: 'Unidades', url: '/unidades', perfis: ['ADM'] },
	// Classificação antiga: fica só para consulta dos chamados anteriores ao catálogo.
	{ icone: Tags, titulo: 'Tipos (legado)', url: '/tipos-chamado', perfis: ['ADM'] },
	{ icone: FileSpreadsheet, titulo: 'Relatórios', url: '/relatorios', perfis: ['ADM'] },
];

/** Seção "Desenvolvimento" — só para DEV. */
export const MENU_DEV: IMenu[] = [
	{ icone: CalendarClock, titulo: 'Rotinas automáticas', url: '/rotinas', perfis: ['DEV'] },
];

/** Remove itens (e subitens) que o perfil não pode ver; grupos que ficarem vazios somem. */
export function filtrarMenu(itens: IMenu[], perfil: Perfil): IMenu[] {
	if (perfil === 'DEV') return itens;
	const pode = (perfis?: Perfil[]) => !perfis || perfis.length === 0 || perfis.includes(perfil);
	return itens
		.filter((item) => pode(item.perfis))
		.map((item) =>
			item.subItens ? { ...item, subItens: item.subItens.filter((s) => pode(s.perfis)) } : item,
		)
		.filter((item) => !item.subItens || item.subItens.length > 0);
}
