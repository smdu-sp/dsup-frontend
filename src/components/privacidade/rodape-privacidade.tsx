import Link from 'next/link';
import { BotaoPreferenciasCookies } from './botao-preferencias-cookies';

/** Links de privacidade para rodapés (login, páginas públicas). */
export function RodapePrivacidade({ className = '' }: { className?: string }) {
	return (
		<nav
			aria-label='Privacidade'
			className={`flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-xs text-muted-foreground ${className}`}>
			<Link href='/privacidade' className='hover:underline'>
				Aviso de Privacidade
			</Link>
			<Link href='/cookies' className='hover:underline'>
				Política de Cookies
			</Link>
			<BotaoPreferenciasCookies variant='link' size='sm' className='h-auto p-0 text-xs text-muted-foreground'>
				Configurações de cookies
			</BotaoPreferenciasCookies>
		</nav>
	);
}
