import { PENDENTE } from '@/lib/privacidade/config';

/** Mostra o valor, ou um aviso visível enquanto o campo não foi preenchido. */
export function Valor({ children }: { children: string }) {
	if (children === PENDENTE)
		return (
			<span className='rounded bg-amber-100 px-1.5 py-0.5 text-amber-900 dark:bg-amber-900/40 dark:text-amber-100'>
				[a definir pelo Encarregado de Dados]
			</span>
		);
	return <>{children}</>;
}

export function Secao({ titulo, children }: { titulo: string; children: React.ReactNode }) {
	return (
		<section className='flex flex-col gap-2'>
			<h2 className='text-lg font-semibold'>{titulo}</h2>
			<div className='flex flex-col gap-2 text-sm leading-relaxed'>{children}</div>
		</section>
	);
}

export function dataBr(iso: string) {
	const [a, m, d] = iso.split('-');
	return `${d}/${m}/${a}`;
}
