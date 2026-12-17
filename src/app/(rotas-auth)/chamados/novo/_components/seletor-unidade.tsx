'use client';

import { useState } from 'react';
import { Check, ChevronsUpDown } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Command, CommandEmpty, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { TextoCortado } from '@/components/texto-cortado';
import { cn } from '@/lib/utils';

export interface UnidadeOpcao { id: string; nome: string; sigla: string }

/** Combobox de unidade com busca por sigla ou nome. */
export function SeletorUnidade({ unidades, valor, onChange, id }: {
	unidades: UnidadeOpcao[]; valor: string; onChange: (id: string) => void; id?: string;
}) {
	const [aberto, setAberto] = useState(false);
	const atual = unidades.find((u) => u.id === valor);
	return (
		<Popover open={aberto} onOpenChange={setAberto}>
			<PopoverTrigger asChild>
				<Button id={id} type='button' variant='outline' role='combobox' aria-expanded={aberto} className='h-10 w-full justify-between font-normal'>
					<TextoCortado lado='bottom' texto={atual ? `${atual.sigla} · ${atual.nome}` : undefined} className={cn(!atual && 'text-muted-foreground')}>
						{atual ? <><strong className='font-semibold'>{atual.sigla}</strong> · {atual.nome}</> : 'Escolha a unidade'}
					</TextoCortado>
					<ChevronsUpDown className='size-4 shrink-0 opacity-50' />
				</Button>
			</PopoverTrigger>
			<PopoverContent className='w-(--radix-popover-trigger-width) min-w-72 p-0' align='start'>
				<Command filter={(value, busca) => (value.toLowerCase().includes(busca.toLowerCase()) ? 1 : 0)}>
					<CommandInput placeholder='Buscar por sigla ou nome…' />
					<CommandList>
						<CommandEmpty>Nenhuma unidade encontrada.</CommandEmpty>
						{unidades.map((u) => (
							<CommandItem key={u.id} value={`${u.sigla} ${u.nome}`} onSelect={() => { onChange(u.id); setAberto(false); }}>
								<Check className={cn('size-4', u.id === valor ? 'opacity-100' : 'opacity-0')} />
								<span className='font-semibold'>{u.sigla}</span>
								<TextoCortado texto={`${u.sigla} · ${u.nome}`} className='text-muted-foreground'>{u.nome}</TextoCortado>
							</CommandItem>
						))}
					</CommandList>
				</Command>
			</PopoverContent>
		</Popover>
	);
}
