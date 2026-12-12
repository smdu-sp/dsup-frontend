import Link from 'next/link';
import { ArrowLeft, SearchX } from 'lucide-react';
import { Button } from '@/components/ui/button';

export default function NotFound() {
	return (
		<main className='flex min-h-svh flex-col items-center justify-center gap-4 bg-background px-6 text-center'>
			<div className='grid size-14 place-items-center rounded-full bg-muted text-muted-foreground'>
				<SearchX className='size-7' />
			</div>
			<div>
				<p className='text-sm font-medium text-muted-foreground'>Erro 404</p>
				<h1 className='text-2xl font-semibold'>Página não encontrada</h1>
				<p className='mt-1 max-w-sm text-sm text-muted-foreground'>O endereço pode estar errado ou a página foi movida.</p>
			</div>
			<Button asChild variant='outline'>
				<Link href='/'><ArrowLeft /> Voltar ao início</Link>
			</Button>
		</main>
	);
}
