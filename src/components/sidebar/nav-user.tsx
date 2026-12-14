'use client';

import { BadgeCheck, Cookie, LogOut, Moon, ShieldCheck, Sun } from 'lucide-react';
import { useTheme } from 'next-themes';
import { signOut } from 'next-auth/react';
import Link from 'next/link';

import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuGroup,
	DropdownMenuItem,
	DropdownMenuLabel,
	DropdownMenuSeparator,
	DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { SidebarMenu, SidebarMenuButton, SidebarMenuItem } from '@/components/ui/sidebar';
import { abreviaNome, reduzNome } from '@/lib/nomes';
import { abrirPreferenciasCookies } from '@/lib/privacidade/consentimento';
import type { UsuarioShell } from '@/components/main';
import { NOMES_PERFIL, SubmenuVerComo } from '@/components/ver-como';

export function NavUser({ usuario }: { usuario: UsuarioShell }) {
	const { setTheme, resolvedTheme } = useTheme();

	return (
		<SidebarMenu>
			<SidebarMenuItem>
				<DropdownMenu>
					<DropdownMenuTrigger asChild>
						<SidebarMenuButton
							size='lg'
							className='h-auto rounded-lg px-0 py-0 hover:bg-transparent data-[state=open]:bg-accent'>
							<div className='grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-primary text-xs font-semibold text-primary-foreground'>
								{abreviaNome(usuario.nome)}
							</div>
							<div className='flex min-w-0 flex-1 flex-col justify-center leading-[1.2]'>
								<span className='truncate text-[13px] font-semibold'>{reduzNome(usuario.nome)}</span>
								<span className='truncate text-[11px] text-muted-foreground'>
									{NOMES_PERFIL[usuario.permissao]}
									{usuario.simulando && ' (simulado)'}
									{usuario.unidade ? ` · ${usuario.unidade}` : ''}
								</span>
							</div>
						</SidebarMenuButton>
					</DropdownMenuTrigger>
					<DropdownMenuContent
						className='min-w-56 w-(--radix-dropdown-menu-trigger-width) rounded-lg'
						side='top'
						align='center'
						sideOffset={8}>
						<DropdownMenuLabel className='p-0 font-normal'>
							<div className='flex items-center gap-2 px-1 py-1.5 text-left text-sm'>
								<div className='grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-primary text-xs font-semibold text-primary-foreground'>
									{abreviaNome(usuario.nome)}
								</div>
								<div className='grid min-w-0 flex-1 text-left text-sm leading-tight'>
									<span className='truncate font-semibold'>{reduzNome(usuario.nome)}</span>
									<span className='truncate text-xs text-muted-foreground'>{usuario.email}</span>
								</div>
							</div>
						</DropdownMenuLabel>
						<DropdownMenuSeparator />
						<DropdownMenuGroup>
							<DropdownMenuItem asChild>
								<Link href='/eu'>
									<BadgeCheck />
									Minha conta
								</Link>
							</DropdownMenuItem>
							<DropdownMenuItem onClick={() => setTheme(resolvedTheme === 'dark' ? 'light' : 'dark')}>
								{resolvedTheme === 'dark' ? <Sun /> : <Moon />}
								Alternar tema
							</DropdownMenuItem>
							{usuario.perfisSimulaveis.length > 0 && (
								<SubmenuVerComo
									perfilReal={usuario.perfilReal}
									perfil={usuario.permissao}
									simulando={usuario.simulando}
									opcoes={usuario.perfisSimulaveis}
								/>
							)}
						</DropdownMenuGroup>
						<DropdownMenuSeparator />
						<DropdownMenuGroup>
							<DropdownMenuItem asChild>
								<Link href='/privacidade'>
									<ShieldCheck />
									Aviso de Privacidade
								</Link>
							</DropdownMenuItem>
							<DropdownMenuItem onClick={abrirPreferenciasCookies}>
								<Cookie />
								Configurações de cookies
							</DropdownMenuItem>
						</DropdownMenuGroup>
						<DropdownMenuSeparator />
						<DropdownMenuItem variant='destructive' onClick={() => signOut({ callbackUrl: '/login' })}>
							<LogOut className='text-destructive' />
							Sair
						</DropdownMenuItem>
					</DropdownMenuContent>
				</DropdownMenu>
			</SidebarMenuItem>
		</SidebarMenu>
	);
}
