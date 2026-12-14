'use client';

import { useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { GRUPOS_ICONES } from '@/lib/icones-catalogo';
import { IconeCatalogo } from '@/components/icone-catalogo';
import { cn } from '@/lib/utils';

/** Minúsculas e sem acento, para a busca achar "agua" em "Água". */
const normaliza = (t: string) => t.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();

export function SeletorIcone({ valor, onChange, id }: { valor: string | null; onChange: (nome: string) => void; id?: string }) {
	const [aberto, setAberto] = useState(false);
	const [busca, setBusca] = useState('');
	const rotuloAtual = useMemo(
		() => GRUPOS_ICONES.flatMap((g) => g.icones).find((i) => i.nome === valor)?.rotulo,
		[valor],
	);
	const grupos = useMemo(() => {
		const termo = normaliza(busca.trim());
		if (!termo) return GRUPOS_ICONES;
		return GRUPOS_ICONES.map((g) => ({
			...g,
			icones: normaliza(g.titulo).includes(termo)
				? g.icones
				: g.icones.filter((i) => normaliza(`${i.rotulo} ${i.nome}`).includes(termo)),
		})).filter((g) => g.icones.length > 0);
	}, [busca]);

	return (
		<Popover
			open={aberto}
			onOpenChange={(a) => {
				setAberto(a);
				if (!a) setBusca('');
			}}>
			<PopoverTrigger asChild>
				<Button id={id} type='button' variant='outline' className='justify-start gap-2 text-foreground'>
					<IconeCatalogo nome={valor} className='size-4 text-primary' />
					{valor ? 'Trocar ícone' : 'Escolher ícone'}
				</Button>
			</PopoverTrigger>
			<PopoverContent className='w-[22rem] p-0' align='start'>
				<div className='border-b p-2'>
					<div className='relative'>
						<Search className='pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground' aria-hidden />
						<Input
							autoFocus
							value={busca}
							onChange={(e) => setBusca(e.target.value)}
							placeholder='Buscar: água, porta, limpeza…'
							aria-label='Buscar ícone'
							className='h-9 pl-8'
						/>
					</div>
				</div>
				<div className='max-h-80 overflow-y-auto p-2' role='listbox' aria-label='Ícones'>
					{grupos.map((g) => (
						<div key={g.titulo} className='mb-2 last:mb-0'>
							<p className='px-1 pb-1 text-[11px] font-medium uppercase tracking-wide text-muted-foreground'>{g.titulo}</p>
							<div className='grid grid-cols-8 gap-1'>
								{g.icones.map(({ nome, rotulo, Icone }) => (
									<button
										key={nome}
										type='button'
										role='option'
										aria-selected={valor === nome}
										aria-label={rotulo}
										title={rotulo}
										onClick={() => {
											onChange(nome);
											setAberto(false);
											setBusca('');
										}}
										className={cn(
											'grid size-9 place-items-center rounded-md transition-colors hover:bg-accent',
											valor === nome && 'bg-primary text-primary-foreground hover:bg-primary',
										)}>
										<Icone className='size-4' />
									</button>
								))}
							</div>
						</div>
					))}
					{grupos.length === 0 && (
						<p className='px-1 py-6 text-center text-sm text-muted-foreground'>Nenhum ícone para &quot;{busca}&quot;.</p>
					)}
				</div>
				{rotuloAtual && (
					<p className='border-t px-3 py-2 text-xs text-muted-foreground'>
						Atual: <span className='font-medium text-foreground'>{rotuloAtual}</span>
					</p>
				)}
			</PopoverContent>
		</Popover>
	);
}
