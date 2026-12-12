import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { RodapePrivacidade } from '@/components/privacidade/rodape-privacidade';
import { PRIVACIDADE } from '@/lib/privacidade/config';

/** Páginas públicas (sem login e sem redirecionar quem está logado): privacidade e cookies. */
export default function LayoutPublicas({ children }: { children: React.ReactNode }) {
	return (
		<div className='flex min-h-svh flex-col bg-muted/40'>
			<header className='border-b bg-background'>
				<div className='mx-auto flex max-w-4xl items-center justify-between gap-4 px-6 py-4'>
					<span className='font-semibold'>{PRIVACIDADE.sistema}</span>
					<Link href='/' className='flex items-center gap-1 text-sm text-muted-foreground hover:underline'>
						<ArrowLeft className='size-4' />
						Voltar ao sistema
					</Link>
				</div>
			</header>
			<main className='mx-auto w-full max-w-4xl flex-1 px-6 py-8'>{children}</main>
			<footer className='border-t bg-background py-4 pb-20'>
				<RodapePrivacidade />
			</footer>
		</div>
	);
}
