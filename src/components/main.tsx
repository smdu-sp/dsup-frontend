'use client';

import { type CSSProperties, type ReactNode } from 'react';
import { AppSidebar } from '@/components/sidebar/app-sidebar';
import { SidebarInset, SidebarProvider, SidebarTrigger } from '@/components/ui/sidebar';
import { MENU_ADMIN, MENU_DEV, MENU_USUARIO, filtrarMenu, type Perfil } from '@/lib/menu';
import { NavigationGuardProvider } from '@/providers/NavigationGuardProvider';

/** Dados do usuário logado que o shell exibe (vêm do banco, no layout do servidor). */
export interface UsuarioShell {
	nome: string;
	email: string;
	permissao: Perfil;
	/** Sigla da unidade do usuário, se houver. */
	unidade?: string;
}

/** Shell padrão SMUL: sidebar + área de conteúdo. Montado pelos layouts dos grupos de rota. */
export default function Main({ children, usuario }: { children?: ReactNode; usuario: UsuarioShell }) {
	return (
		<NavigationGuardProvider>
			<SidebarProvider style={{ '--sidebar-width': '244px' } as CSSProperties} className='min-h-svh bg-app-background'>
				<AppSidebar
					usuario={usuario}
					data={{
						menuUsuario: filtrarMenu(MENU_USUARIO, usuario.permissao),
						menuAdmin: filtrarMenu(MENU_ADMIN, usuario.permissao),
						menuDev: usuario.permissao === 'DEV' ? MENU_DEV : [],
					}}
				/>
				<SidebarInset className='min-w-0 bg-app-background'>
					<div className='flex min-h-svh flex-col'>
						<div className='flex items-center border-b border-border bg-app-background px-4 py-3 md:hidden'>
							<SidebarTrigger className='-ml-1' />
							<span className='ml-2 text-sm font-semibold'>DSUP Chamados</span>
						</div>
						<div className='flex flex-1 flex-col'>{children}</div>
					</div>
				</SidebarInset>
			</SidebarProvider>
		</NavigationGuardProvider>
	);
}
