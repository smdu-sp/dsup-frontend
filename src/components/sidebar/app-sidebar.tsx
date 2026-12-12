'use client';

import { NavMain } from './nav-main';
import { NavUser } from './nav-user';
import {
	Sidebar,
	SidebarFooter,
	SidebarHeader,
	SidebarMenu,
	SidebarMenuItem,
	SidebarRail,
} from '@/components/ui/sidebar';
import MiniLogo from './mini-logo';
import type { IMenu } from '@/lib/menu';
import type { UsuarioShell } from '@/components/main';

export function AppSidebar({
	data,
	usuario,
}: {
	data: { menuUsuario: IMenu[]; menuAdmin: IMenu[]; menuDev?: IMenu[] };
	usuario: UsuarioShell;
}) {
	return (
		<Sidebar className='border-r border-sidebar-border bg-sidebar'>
			<SidebarHeader className='border-b border-sidebar-border p-0'>
				<SidebarMenu>
					<SidebarMenuItem>
						<div className='flex items-center gap-2.5 px-3.5 py-3.5'>
							<MiniLogo />
							<div className='flex min-w-0 flex-col leading-[1.15]'>
								<span className='truncate text-[13px] font-semibold text-foreground'>DSUP Chamados</span>
								<span className='truncate text-[11px] text-muted-foreground'>SMUL/CAF/DSUP</span>
							</div>
						</div>
					</SidebarMenuItem>
				</SidebarMenu>
			</SidebarHeader>
			<NavMain data={data} />
			<SidebarFooter className='border-t border-sidebar-border p-3'>
				<NavUser usuario={usuario} />
			</SidebarFooter>
			<SidebarRail />
		</Sidebar>
	);
}
