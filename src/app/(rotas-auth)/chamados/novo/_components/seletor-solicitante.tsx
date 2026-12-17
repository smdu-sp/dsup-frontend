'use client';

import { useEffect, useState } from 'react';
import { Check, ChevronsUpDown, Loader2, UserRound } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { TextoCortado } from '@/components/texto-cortado';
import { cn } from '@/lib/utils';
import { buscarSolicitantes, type SolicitanteOpcao } from '@/shared/services/usuario.services';

/**
 * Para técnicos e administradores: escolhe em nome de quem o chamado é aberto.
 * Busca no servidor por nome ou login; `null` = o próprio usuário.
 */
export function SeletorSolicitante({ eu, valor, onChange, id }: {
	eu: { id: string; nome: string };
	valor: SolicitanteOpcao | null;
	onChange: (s: SolicitanteOpcao | null) => void;
	id?: string;
}) {
	const [aberto, setAberto] = useState(false);
	const [busca, setBusca] = useState('');
	const [resultado, setResultado] = useState<{ termo: string; lista: SolicitanteOpcao[]; erro?: string } | null>(null);
	const termo = busca.trim();
	const carregando = termo.length >= 2 && resultado?.termo !== termo;

	useEffect(() => {
		if (termo.length < 2) return;
		let cancelado = false;
		const t = setTimeout(async () => {
			const r = await buscarSolicitantes(termo);
			if (cancelado) return;
			setResultado(r.ok ? { termo, lista: r.data } : { termo, lista: [], erro: r.error });
		}, 250);
		return () => { cancelado = true; clearTimeout(t); };
	}, [termo]);

	const lista = termo.length >= 2 && resultado?.termo === termo ? resultado.lista : [];
	const escolher = (s: SolicitanteOpcao | null) => { onChange(s); setAberto(false); setBusca(''); };

	return (
		<Popover open={aberto} onOpenChange={setAberto}>
			<PopoverTrigger asChild>
				<Button id={id} type='button' variant='outline' role='combobox' aria-expanded={aberto} className='h-10 w-full justify-between font-normal'>
					<span className='flex min-w-0 items-center gap-2'>
						<UserRound className='size-4 shrink-0 text-muted-foreground' />
						<TextoCortado lado='bottom' texto={valor ? `${valor.nome} (${valor.login})` : undefined}>
							{valor ? <><strong className='font-semibold'>{valor.nome}</strong> <span className='text-muted-foreground'>· {valor.login}</span></> : <>Eu mesmo <span className='text-muted-foreground'>· {eu.nome}</span></>}
						</TextoCortado>
					</span>
					<ChevronsUpDown className='size-4 shrink-0 opacity-50' />
				</Button>
			</PopoverTrigger>
			<PopoverContent className='w-(--radix-popover-trigger-width) min-w-80 p-0' align='start'>
				<Command shouldFilter={false}>
					<CommandInput placeholder='Nome ou login de rede…' value={busca} onValueChange={setBusca} />
					<CommandList>
						{termo.length < 2 ? (
							<CommandGroup>
								<CommandItem value='__eu' onSelect={() => escolher(null)}>
									<Check className={cn('size-4', !valor ? 'opacity-100' : 'opacity-0')} />
									Eu mesmo <span className='text-muted-foreground'>· {eu.nome}</span>
								</CommandItem>
								<p className='px-2 py-1.5 text-xs text-muted-foreground'>Digite ao menos 2 letras do nome ou do login para abrir em nome de outra pessoa.</p>
							</CommandGroup>
						) : carregando ? (
							<div className='flex items-center justify-center gap-2 py-6 text-sm text-muted-foreground'><Loader2 className='size-4 animate-spin' /> Buscando…</div>
						) : (
							<>
								<CommandEmpty>{resultado?.erro ?? 'Ninguém encontrado. A pessoa precisa estar cadastrada e ativa em Usuários.'}</CommandEmpty>
								{lista.map((u) => (
									<CommandItem key={u.id} value={u.id} onSelect={() => escolher(u.id === eu.id ? null : u)}>
										<Check className={cn('size-4', (valor?.id ?? eu.id) === u.id ? 'opacity-100' : 'opacity-0')} />
										<span className='min-w-0 flex-1'>
											<TextoCortado texto={u.nome} className='block font-medium'>{u.nome}</TextoCortado>
											<span className='block text-xs text-muted-foreground'>{u.login}{u.unidade_sigla && ` · ${u.unidade_sigla}`}</span>
										</span>
									</CommandItem>
								))}
							</>
						)}
					</CommandList>
				</Command>
			</PopoverContent>
		</Popover>
	);
}
