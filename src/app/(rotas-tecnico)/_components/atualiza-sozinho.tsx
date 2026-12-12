'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { RefreshCw } from 'lucide-react';

/** Recarrega os números a cada minuto (a página pode ficar aberta numa TV). */
export function AtualizaSozinho({ segundos = 60 }: { segundos?: number }) {
	const router = useRouter();
	const [hora, setHora] = useState(() => new Date());
	useEffect(() => {
		const t = setInterval(() => {
			router.refresh();
			setHora(new Date());
		}, segundos * 1000);
		return () => clearInterval(t);
	}, [router, segundos]);
	return (
		<span className='flex items-center gap-1 text-xs text-muted-foreground' title={`Atualiza sozinho a cada ${segundos} segundos`}>
			<RefreshCw className='size-3.5' /> {hora.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}
		</span>
	);
}
