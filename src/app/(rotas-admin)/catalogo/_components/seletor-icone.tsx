'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { ICONES_CATALOGO } from '@/lib/icones-catalogo';
import { IconeCatalogo } from '@/components/icone-catalogo';
import { cn } from '@/lib/utils';

export function SeletorIcone({ valor, onChange, id }: { valor: string | null; onChange: (nome: string) => void; id?: string }) {
	const [aberto, setAberto] = useState(false);
	return (
		<Popover open={aberto} onOpenChange={setAberto}>
			<PopoverTrigger asChild>
				<Button id={id} type='button' variant='outline' className='justify-start gap-2 text-foreground'>
					<IconeCatalogo nome={valor} className='size-4 text-primary' />
					{valor ? 'Trocar ícone' : 'Escolher ícone'}
				</Button>
			</PopoverTrigger>
			<PopoverContent className='w-80' align='start'>
				<div className='grid grid-cols-7 gap-1' role='listbox' aria-label='Ícones'>
					{Object.entries(ICONES_CATALOGO).map(([nome, I]) => (
						<button
							key={nome}
							type='button'
							role='option'
							aria-selected={valor === nome}
							title={nome}
							onClick={() => {
								onChange(nome);
								setAberto(false);
							}}
							className={cn(
								'grid size-9 place-items-center rounded-md transition-colors hover:bg-accent',
								valor === nome && 'bg-primary text-primary-foreground hover:bg-primary',
							)}>
							<I className='size-4' />
						</button>
					))}
				</div>
			</PopoverContent>
		</Popover>
	);
}
