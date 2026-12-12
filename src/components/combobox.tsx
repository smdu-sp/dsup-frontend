'use client';

import { useState, type ReactNode } from 'react';
import { Check, ChevronsUpDown, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { cn } from '@/lib/utils';

export interface OpcaoCombobox {
	valor: string;
	rotulo: string;
	/** Texto secundário (ex.: nome da unidade ao lado da sigla). Também entra na busca. */
	detalhe?: string;
}

/**
 * Seleção com busca (Popover + Command). Com `textoTodos`, ganha a opção de
 * limpar o filtro.
 */
export function Combobox({ opcoes, valor, onChange, placeholder, textoTodos, vazio = 'Nada encontrado.', busca = 'Buscar…', id, className, icone, desabilitado }: {
	opcoes: OpcaoCombobox[];
	valor: string;
	onChange: (valor: string) => void;
	placeholder: string;
	textoTodos?: string;
	vazio?: string;
	busca?: string;
	id?: string;
	className?: string;
	icone?: ReactNode;
	desabilitado?: boolean;
}) {
	const [aberto, setAberto] = useState(false);
	const atual = opcoes.find((o) => o.valor === valor);
	const escolher = (v: string) => {
		onChange(v);
		setAberto(false);
	};
	return (
		<Popover open={aberto} onOpenChange={setAberto}>
			<PopoverTrigger asChild>
				<Button
					id={id}
					type='button'
					variant='outline'
					role='combobox'
					aria-expanded={aberto}
					disabled={desabilitado}
					className={cn('w-full min-w-0 justify-between font-normal', className)}>
					<span className={cn('flex min-w-0 items-center gap-2 truncate', !atual && 'text-muted-foreground')}>
						{icone}
						{atual ? (
							<span className='truncate'>
								<span className='font-medium'>{atual.rotulo}</span>
								{atual.detalhe && <span className='text-muted-foreground'> · {atual.detalhe}</span>}
							</span>
						) : (
							(textoTodos ?? placeholder)
						)}
					</span>
					<ChevronsUpDown className='size-4 shrink-0 opacity-50' />
				</Button>
			</PopoverTrigger>
			<PopoverContent className='w-(--radix-popover-trigger-width) min-w-72 p-0' align='start'>
				<Command filter={(v, termo) => (v.toLowerCase().includes(termo.toLowerCase()) ? 1 : 0)}>
					<CommandInput placeholder={busca} />
					<CommandList>
						<CommandEmpty>{vazio}</CommandEmpty>
						{textoTodos && (
							<CommandGroup>
								<CommandItem value={`__todos__ ${textoTodos}`} onSelect={() => escolher('')}>
									<X className={cn('size-4', valor ? 'opacity-60' : 'opacity-0')} />
									{textoTodos}
								</CommandItem>
							</CommandGroup>
						)}
						<CommandGroup>
							{opcoes.map((o) => (
								<CommandItem key={o.valor} value={`${o.rotulo} ${o.detalhe ?? ''} ${o.valor}`} onSelect={() => escolher(o.valor)}>
									<Check className={cn('size-4', o.valor === valor ? 'opacity-100' : 'opacity-0')} />
									<span className='font-medium'>{o.rotulo}</span>
									{o.detalhe && <span className='truncate text-muted-foreground'>{o.detalhe}</span>}
								</CommandItem>
							))}
						</CommandGroup>
					</CommandList>
				</Command>
			</PopoverContent>
		</Popover>
	);
}
