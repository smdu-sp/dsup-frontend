'use client';

import { CirclePlay, CircleHelp } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import type { Guia } from '@/lib/guias';

/**
 * Botão "Como funciona" do cabeçalho da tela: abre um passo a passo curto e,
 * se houver, um vídeo mostrando a tela (sem som; as legendas estão no vídeo).
 * Os textos ficam em lib/guias.ts.
 */
export function ComoFunciona({ guia }: { guia: Guia }) {
	return (
		<Dialog>
			<DialogTrigger asChild>
				<Button variant='outline' size='sm' className='text-primary'>
					{guia.video ? <CirclePlay /> : <CircleHelp />} Como funciona
				</Button>
			</DialogTrigger>
			<DialogContent className='max-h-[92dvh] overflow-y-auto sm:max-w-3xl'>
				<DialogHeader>
					<DialogTitle>{guia.titulo}</DialogTitle>
					<DialogDescription>{guia.resumo}</DialogDescription>
				</DialogHeader>
				{guia.video && (
					<video
						src={guia.video}
						className='aspect-video w-full rounded-lg border bg-muted'
						controls
						autoPlay
						muted
						loop
						playsInline
						preload='metadata'
						aria-label={`Vídeo: ${guia.titulo}. Os passos estão descritos logo abaixo.`}>
						Seu navegador não mostra o vídeo; siga os passos abaixo.
					</video>
				)}
				<ol className='space-y-2.5'>
					{guia.passos.map((passo, i) => (
						<li key={i} className='flex gap-3 text-sm leading-relaxed'>
							<span className='grid size-6 shrink-0 place-items-center rounded-full bg-primary/10 text-xs font-semibold text-primary tabular-nums'>{i + 1}</span>
							<span className='pt-0.5'>{passo}</span>
						</li>
					))}
				</ol>
			</DialogContent>
		</Dialog>
	);
}
