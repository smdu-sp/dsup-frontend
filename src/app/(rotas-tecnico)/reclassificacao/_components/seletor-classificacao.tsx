'use client';

import { useState } from 'react';
import { ChevronsUpDown } from 'lucide-react';
import { IconeCatalogo } from '@/components/icone-catalogo';
import { TextoCortado } from '@/components/texto-cortado';
import { Button } from '@/components/ui/button';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { normaliza, type FolhaCatalogo } from '@/lib/sugestao-classificacao';

/** Busca entre todas as classificações completas possíveis do catálogo. */
export function SeletorClassificacao({ folhas, onEscolher, desabilitado }: {
	folhas: FolhaCatalogo[];
	onEscolher: (folha: FolhaCatalogo) => void;
	desabilitado?: boolean;
}) {
	const [aberto, setAberto] = useState(false);
	const grupos = folhas.reduce<Map<string, FolhaCatalogo[]>>((m, f) => {
		m.set(f.categoria.id, [...(m.get(f.categoria.id) ?? []), f]);
		return m;
	}, new Map());

	return (
		<Popover open={aberto} onOpenChange={setAberto}>
			<PopoverTrigger asChild>
				<Button type='button' variant='outline' className='h-10 w-full justify-between font-normal text-muted-foreground' disabled={desabilitado}>
					Escolher no catálogo…
					<ChevronsUpDown className='size-4 opacity-50' />
				</Button>
			</PopoverTrigger>
			<PopoverContent className='w-(--radix-popover-trigger-width) min-w-80 p-0' align='start'>
				<Command filter={(valor, busca) => (normaliza(busca).split(' ').every((p) => valor.includes(p)) ? 1 : 0)}>
					<CommandInput placeholder='Buscar serviço, subcategoria ou palavra-chave…' />
					<CommandList className='max-h-80'>
						<CommandEmpty>Nada encontrado.</CommandEmpty>
						{[...grupos.values()].map((lista) => (
							<CommandGroup key={lista[0].categoria.id} heading={lista[0].categoria.nome}>
								{lista.map((f) => (
									<CommandItem
										key={f.chave}
										value={normaliza(`${f.categoria.nome} ${f.rotulo} ${f.termos.map((t) => t.termo).join(' ')}`)}
										onSelect={() => { setAberto(false); onEscolher(f); }}>
										<IconeCatalogo nome={f.categoria.icone} className='size-4 text-primary' />
										<TextoCortado>{f.solicitacao ? f.rotulo : `${f.rotulo} (sem serviços abaixo)`}</TextoCortado>
									</CommandItem>
								))}
							</CommandGroup>
						))}
					</CommandList>
				</Command>
			</PopoverContent>
		</Popover>
	);
}
