'use client';

import { useMemo, useState, useTransition, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { Combine, EllipsisVertical, Eye, EyeOff, History, Layers, Pencil, Plus, Search, WandSparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { SectionCard } from '@/components/page-shell';
import { Combobox } from '@/components/combobox';
import { Ajuda } from '@/components/ajuda';
import { AJUDA } from '@/lib/ajuda';
import { rotuloAndar } from '@/lib/andar';
import { cn } from '@/lib/utils';
import * as salasServices from '@/shared/services/sala.services';
import type { IAndar, ISala, ISugestaoSala } from '@/shared/services/sala.services';
import type { Resultado } from '@/shared/lib/resultado';

const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;
const SUGESTOES_INICIAIS = 15;

export function GerenciadorSalas({ andares, salas, sugestoes, totalPropostas }: { andares: IAndar[]; salas: ISala[]; sugestoes: ISugestaoSala[]; totalPropostas: number }) {
	const router = useRouter();
	const [pendente, iniciar] = useTransition();
	const [busca, setBusca] = useState('');
	const [mostrarInativas, setMostrarInativas] = useState(false);
	const [editando, setEditando] = useState<ISala | null>(null);
	const [unindo, setUnindo] = useState<ISala | null>(null);
	const [verTodas, setVerTodas] = useState(false);

	const porAndar = useMemo(() => {
		const termo = busca.trim().toLocaleLowerCase('pt-BR');
		const resultado: { andar: IAndar; salas: ISala[] }[] = [];
		for (const andar of andares) {
			if (!mostrarInativas && !andar.status) continue;
			const andarCasa = !!termo && rotuloAndar(andar.numero).toLowerCase().includes(termo);
			const lista = salas.filter(
				(s) => s.andar === andar.numero && (mostrarInativas || s.status) && (!termo || andarCasa || s.nome.toLocaleLowerCase('pt-BR').includes(termo)),
			);
			// Sem busca, andar sem sala também aparece: lembra que falta cadastrar.
			if (termo && !andarCasa && lista.length === 0) continue;
			resultado.push({ andar, salas: lista });
		}
		return resultado;
	}, [andares, salas, busca, mostrarInativas]);

	const andaresAtivos = andares.filter((a) => a.status);

	function executar<T>(acao: () => Promise<Resultado<T>>, aoSucesso: (dados: T) => string) {
		iniciar(async () => {
			const r = await acao();
			if (!r.ok) toast.error(r.error);
			else {
				toast.success(aoSucesso(r.data));
				router.refresh();
			}
		});
	}

	const ativasEmAndarAtivo = salas.filter((s) => s.status && andaresAtivos.some((a) => a.numero === s.andar));

	return (
		<div className='grid grid-cols-1 items-start gap-4 xl:grid-cols-[minmax(0,1fr)_380px]'>
			<div className='flex min-w-0 flex-col gap-4'>
				<CadastroEmLote
					andares={andaresAtivos}
					pendente={pendente}
					onCadastrar={(andar, nomes, limpar) =>
						executar(
							() => salasServices.criarVarias(andar, nomes),
							(d) => {
								limpar();
								return d.ignoradas
									? `${plural(d.criadas, 'sala cadastrada', 'salas cadastradas')} (${plural(d.ignoradas, 'já existia', 'já existiam')})`
									: plural(d.criadas, 'sala cadastrada', 'salas cadastradas');
							},
						)
					}
				/>

				<SectionCard
					title='Salas cadastradas'
					actions={
						<div className='flex flex-wrap items-center gap-2'>
							<Button asChild size='sm' variant={totalPropostas ? 'default' : 'outline'}>
								<Link href='/salas/padronizar'>
									<WandSparkles /> Padronizar salas{totalPropostas ? ` (${totalPropostas})` : ''}
								</Link>
							</Button>
							<Switch id='salas-inativas' checked={mostrarInativas} onCheckedChange={setMostrarInativas} />
							<Label htmlFor='salas-inativas' className='font-normal'>
								Mostrar inativas
							</Label>
							<Ajuda {...AJUDA.salas.inativa} />
						</div>
					}>
					<div className='mb-4 flex flex-wrap items-center gap-3'>
						<div className='relative min-w-60 flex-1'>
							<Search className='pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground' />
							<Input
								value={busca}
								onChange={(e) => setBusca(e.target.value)}
								placeholder='Buscar sala ou andar'
								className='pl-8'
								aria-label='Buscar sala ou andar'
							/>
						</div>
						<p className='text-sm text-muted-foreground'>
							{plural(ativasEmAndarAtivo.length, 'sala disponível', 'salas disponíveis')} em{' '}
							{plural(new Set(ativasEmAndarAtivo.map((s) => s.andar)).size, 'andar', 'andares')}
						</p>
					</div>

					{porAndar.length === 0 ? (
						<p className='rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground'>
							{andares.length === 0
								? 'Nenhum andar cadastrado ainda. Cadastre os andares ao lado e depois as salas de cada um.'
								: 'Nenhuma sala encontrada com esse filtro.'}
						</p>
					) : (
						<div className='flex flex-col gap-4'>
							{porAndar.map(({ andar, salas: lista }) => (
								<div key={andar.id} className={cn(!andar.status && 'opacity-70')}>
									<h3 className='mb-2 text-sm font-semibold text-muted-foreground'>
										{rotuloAndar(andar.numero)} <span className='font-normal'>· {plural(lista.length, 'sala', 'salas')}</span>
										{!andar.status && <span className='ml-2 rounded border border-dashed px-1.5 text-xs font-normal'>andar inativo</span>}
									</h3>
									{lista.length === 0 && <p className='text-sm text-muted-foreground'>Nenhuma sala neste andar ainda.</p>}
									<ul className='flex flex-wrap gap-2'>
										{lista.map((s) => (
											<li
												key={s.id}
												className={cn(
													'flex items-center gap-1 rounded-lg border border-border bg-background py-1 pl-3 pr-1 text-sm',
													!s.status && 'border-dashed opacity-60',
												)}>
												<span className={cn('font-medium', !s.status && 'line-through')}>{s.nome}</span>
												{s.totalChamados > 0 && (
													<span className='text-xs text-muted-foreground' title='Chamados neste local'>
														· {s.totalChamados}
													</span>
												)}
												<DropdownMenu>
													<DropdownMenuTrigger asChild>
														<Button size='icon' variant='ghost' className='size-7 text-muted-foreground' aria-label={`Ações da sala ${s.nome}`}>
															<EllipsisVertical />
														</Button>
													</DropdownMenuTrigger>
													<DropdownMenuContent align='end'>
														<DropdownMenuItem onClick={() => setEditando(s)}>
															<Pencil /> Editar
														</DropdownMenuItem>
														<DropdownMenuItem onClick={() => setUnindo(s)}>
															<Combine /> Unir com…
														</DropdownMenuItem>
														<DropdownMenuItem
															onClick={() =>
																executar(
																	() => salasServices.alterarStatus(s.id, !s.status),
																	() => (s.status ? 'Sala desativada' : 'Sala reativada'),
																)
															}>
															{s.status ? (
																<>
																	<EyeOff /> Desativar
																</>
															) : (
																<>
																	<Eye /> Reativar
																</>
															)}
														</DropdownMenuItem>
													</DropdownMenuContent>
												</DropdownMenu>
											</li>
										))}
									</ul>
								</div>
							))}
						</div>
					)}
				</SectionCard>
			</div>

			<div className='flex min-w-0 flex-col gap-4'>
				<GerenciadorAndares andares={andares} pendente={pendente} executar={executar} />

				<SectionCard
					icon={History}
					title={
						<span className='flex items-center gap-1'>
							Sugestões dos chamados antigos <Ajuda {...AJUDA.salas.sugestoes} />
						</span>
					}
					bodyClassName='flex flex-col gap-1'>
					{sugestoes.length === 0 ? (
						<p className='text-sm text-muted-foreground'>Nenhuma sugestão: todos os locais dos chamados antigos já estão cadastrados.</p>
					) : (
						<>
							<p className='mb-2 text-xs text-muted-foreground'>{plural(sugestoes.length, 'local ainda não cadastrado', 'locais ainda não cadastrados')}</p>
							<ul className='flex flex-col divide-y divide-border'>
								{(verTodas ? sugestoes : sugestoes.slice(0, SUGESTOES_INICIAIS)).map((s) => (
									<li key={`${s.andar}|${s.nome}`} className='flex items-center justify-between gap-3 py-2'>
										<div className='min-w-0'>
											<p className='truncate text-sm font-medium' title={s.nome}>
												{s.nome}
											</p>
											<p className='text-xs text-muted-foreground'>
												{rotuloAndar(s.andar)} · {plural(s.totalChamados, 'chamado', 'chamados')}
											</p>
										</div>
										<Button
											size='sm'
											variant='outline'
											disabled={pendente}
											onClick={() =>
												executar(
													() => salasServices.cadastrarSugestao(s.andar, s.nome),
													(d) => `Sala cadastrada · ${plural(d.chamadosVinculados, 'chamado antigo vinculado', 'chamados antigos vinculados')}`,
												)
											}>
											<Plus /> Cadastrar
										</Button>
									</li>
								))}
							</ul>
							{sugestoes.length > SUGESTOES_INICIAIS && (
								<Button variant='ghost' size='sm' className='mt-1 self-start' onClick={() => setVerTodas((v) => !v)}>
									{verTodas ? 'Mostrar menos' : `Ver todas (${sugestoes.length})`}
								</Button>
							)}
						</>
					)}
				</SectionCard>
			</div>

			<EditarSala sala={editando} andares={andaresAtivos} onFechar={() => setEditando(null)} />
			<UnirSala sala={unindo} salas={salas} andares={andaresAtivos} onFechar={() => setUnindo(null)} />
		</div>
	);
}

function GerenciadorAndares({
	andares,
	pendente,
	executar,
}: {
	andares: IAndar[];
	pendente: boolean;
	executar: <T>(acao: () => Promise<Resultado<T>>, aoSucesso: (dados: T) => string) => void;
}) {
	const [numero, setNumero] = useState('');

	function enviar(e: FormEvent) {
		e.preventDefault();
		const n = Number(numero);
		executar(
			() => salasServices.criarAndar(n),
			(d) => {
				setNumero('');
				return `${rotuloAndar(d.numero)} cadastrado`;
			},
		);
	}

	return (
		<SectionCard
			icon={Layers}
			title={
				<span className='flex items-center gap-1'>
					Andares <Ajuda {...AJUDA.salas.andares} />
				</span>
			}
			bodyClassName='flex flex-col gap-3'>
			<form onSubmit={enviar} className='flex items-end gap-2'>
				<div className='grid flex-1 gap-2'>
					<Label htmlFor='novo-andar'>Novo andar</Label>
					<Input
						id='novo-andar'
						type='number'
						inputMode='numeric'
						min={-5}
						max={60}
						value={numero}
						onChange={(e) => setNumero(e.target.value)}
						placeholder='Ex.: 23'
						required
					/>
				</div>
				<Button type='submit' disabled={pendente}>
					<Plus /> Adicionar
				</Button>
			</form>
			{andares.length === 0 ? (
				<p className='text-sm text-muted-foreground'>Nenhum andar cadastrado.</p>
			) : (
				<ul className='flex flex-col divide-y divide-border'>
					{andares.map((a) => (
						<li key={a.id} className='flex items-center justify-between gap-3 py-1.5'>
							<div className={cn('min-w-0', !a.status && 'opacity-60')}>
								<p className={cn('text-sm font-medium', !a.status && 'line-through')}>{rotuloAndar(a.numero)}</p>
								<p className='text-xs text-muted-foreground'>
									{a.totalSalas === 0
										? 'sem salas'
										: a.salasAtivas === a.totalSalas
											? plural(a.totalSalas, 'sala', 'salas')
											: `${plural(a.salasAtivas, 'sala ativa', 'salas ativas')} de ${a.totalSalas}`}
								</p>
							</div>
							<Button
								size='sm'
								variant='ghost'
								disabled={pendente}
								onClick={() =>
									executar(
										() => salasServices.alterarStatusAndar(a.id, !a.status),
										() => (a.status ? `${rotuloAndar(a.numero)} desativado` : `${rotuloAndar(a.numero)} reativado`),
									)
								}>
								{a.status ? (
									<>
										<EyeOff /> Desativar
									</>
								) : (
									<>
										<Eye /> Reativar
									</>
								)}
							</Button>
						</li>
					))}
				</ul>
			)}
		</SectionCard>
	);
}

function SeletorAndar({ id, andares, value, onChange }: { id: string; andares: { numero: number }[]; value: string; onChange: (v: string) => void }) {
	return (
		<Select value={value} onValueChange={onChange}>
			<SelectTrigger id={id} className='w-full'>
				<SelectValue placeholder='Escolha' />
			</SelectTrigger>
			<SelectContent>
				{andares.map((a) => (
					<SelectItem key={a.numero} value={String(a.numero)}>
						{rotuloAndar(a.numero)}
					</SelectItem>
				))}
			</SelectContent>
		</Select>
	);
}

function CadastroEmLote({
	andares,
	pendente,
	onCadastrar,
}: {
	andares: IAndar[];
	pendente: boolean;
	onCadastrar: (andar: number, nomes: string[], limpar: () => void) => void;
}) {
	const [andar, setAndar] = useState('');
	const [nomes, setNomes] = useState('');

	function enviar(e: FormEvent) {
		e.preventDefault();
		if (!andar) return toast.error('Escolha o andar.');
		const lista = nomes
			.split(/[,;\n]/)
			.map((n) => n.trim())
			.filter(Boolean);
		onCadastrar(Number(andar), lista, () => setNomes(''));
	}

	return (
		<SectionCard
			title={
				<span className='flex items-center gap-1'>
					Cadastrar salas <Ajuda {...AJUDA.salas.lote} />
				</span>
			}>
			<form onSubmit={enviar} className='grid grid-cols-1 gap-3 sm:grid-cols-[160px_minmax(0,1fr)_auto] sm:items-end'>
				<div className='grid gap-2'>
					<Label htmlFor='lote-andar'>Andar</Label>
					<SeletorAndar id='lote-andar' andares={andares} value={andar} onChange={setAndar} />
				</div>
				<div className='grid gap-2'>
					<Label htmlFor='lote-nomes'>Salas</Label>
					<Textarea
						id='lote-nomes'
						rows={1}
						value={nomes}
						onChange={(e) => setNomes(e.target.value)}
						placeholder='801, 802, Copa, Sala de reunião'
						required
						className='min-h-9'
					/>
				</div>
				<Button type='submit' disabled={pendente || andares.length === 0}>
					<Plus /> Cadastrar
				</Button>
			</form>
			<p className='mt-2 text-xs text-muted-foreground'>
				{andares.length === 0 ? 'Cadastre um andar primeiro (ao lado).' : 'O andar não está na lista? Adicione em "Andares".'}
			</p>
		</SectionCard>
	);
}

function EditarSala({ sala, andares, onFechar }: { sala: ISala | null; andares: IAndar[]; onFechar: () => void }) {
	return (
		<Dialog open={!!sala} onOpenChange={(aberto) => !aberto && onFechar()}>
			<DialogContent className='sm:max-w-sm'>{sala && <FormEditarSala key={sala.id} sala={sala} andares={andares} onFechar={onFechar} />}</DialogContent>
		</Dialog>
	);
}

function FormEditarSala({ sala, andares, onFechar }: { sala: ISala; andares: IAndar[]; onFechar: () => void }) {
	const router = useRouter();
	const [salvando, iniciar] = useTransition();
	const [andar, setAndar] = useState(String(sala.andar));
	const [nome, setNome] = useState(sala.nome);
	const [erro, setErro] = useState<string | null>(null);
	// O andar atual fica na lista mesmo se estiver desativado.
	const opcoes = andares.some((a) => a.numero === sala.andar) ? andares : [{ numero: sala.andar }, ...andares].sort((a, b) => a.numero - b.numero);

	function salvar(e: FormEvent) {
		e.preventDefault();
		iniciar(async () => {
			const r = await salasServices.atualizar(sala.id, {
				andar: Number(andar),
				nome,
			});
			if (!r.ok) return setErro(r.error);
			toast.success('Sala atualizada');
			onFechar();
			router.refresh();
		});
	}

	return (
		<form onSubmit={salvar} className='grid gap-4'>
			<DialogHeader>
				<DialogTitle>Editar sala</DialogTitle>
				<DialogDescription>
					{sala.totalChamados > 0
						? `${plural(sala.totalChamados, 'chamado aponta', 'chamados apontam')} para esta sala e passarão a mostrar o novo nome.`
						: 'Nenhum chamado aponta para esta sala ainda.'}
				</DialogDescription>
			</DialogHeader>
			<div className='grid grid-cols-[140px_1fr] gap-3'>
				<div className='grid gap-2'>
					<Label htmlFor='sala-andar'>Andar</Label>
					<SeletorAndar id='sala-andar' andares={opcoes} value={andar} onChange={setAndar} />
				</div>
				<div className='grid gap-2'>
					<Label htmlFor='sala-nome'>Nome</Label>
					<Input id='sala-nome' value={nome} onChange={(e) => setNome(e.target.value)} required autoFocus />
				</div>
			</div>
			{erro && (
				<p role='alert' className='rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive'>
					{erro}
				</p>
			)}
			<DialogFooter>
				<Button type='button' variant='ghost' onClick={onFechar}>
					Cancelar
				</Button>
				<Button type='submit' disabled={salvando}>
					{salvando ? 'Salvando...' : 'Salvar'}
				</Button>
			</DialogFooter>
		</form>
	);
}

/** "Unir com…": junta esta sala a outra (de qualquer andar); fica o nome e o andar da escolhida. */
function UnirSala({ sala, salas, andares, onFechar }: { sala: ISala | null; salas: ISala[]; andares: IAndar[]; onFechar: () => void }) {
	return (
		<Dialog open={!!sala} onOpenChange={(a) => !a && onFechar()}>
			<DialogContent className='sm:max-w-md'>{sala && <FormUnirSala key={sala.id} sala={sala} salas={salas} andares={andares} onFechar={onFechar} />}</DialogContent>
		</Dialog>
	);
}

function FormUnirSala({ sala, salas, andares, onFechar }: { sala: ISala; salas: ISala[]; andares: IAndar[]; onFechar: () => void }) {
	const router = useRouter();
	const [pendente, iniciar] = useTransition();
	const [alvoId, setAlvoId] = useState('');
	const ativos = new Set(andares.map((a) => a.numero));
	const opcoes = salas
		.filter((s) => s.id !== sala.id && ativos.has(s.andar))
		.map((s) => ({ valor: s.id, rotulo: s.nome, detalhe: `${rotuloAndar(s.andar)} · ${plural(s.totalChamados, 'chamado', 'chamados')}` }));
	const alvo = salas.find((s) => s.id === alvoId);

	function unir(e: FormEvent) {
		e.preventDefault();
		if (!alvo) return;
		iniciar(async () => {
			const r = await salasServices.unificar({ salaIds: [sala.id, alvo.id], andar: alvo.andar, nome: alvo.nome });
			if (!r.ok) return void toast.error(r.error);
			toast.success(`Salas unidas · ${plural(r.data.chamadosAtualizados, 'chamado atualizado', 'chamados atualizados')}`);
			onFechar();
			router.refresh();
		});
	}

	return (
		<form onSubmit={unir} className='flex flex-col gap-4'>
			<DialogHeader>
				<DialogTitle>Unir {sala.nome} ({rotuloAndar(sala.andar)})</DialogTitle>
				<DialogDescription>
					Escolha a sala que fica.{' '}
					{sala.totalChamados === 0
						? `${sala.nome} não tem chamados e`
						: sala.totalChamados === 1
							? `O chamado de ${sala.nome} passa para ela, com o andar e a sala atualizados, e ${sala.nome}`
							: `Os ${sala.totalChamados} chamados de ${sala.nome} passam para ela, com o andar e a sala atualizados, e ${sala.nome}`}{' '}
					é apagada.
				</DialogDescription>
			</DialogHeader>
			<div className='grid gap-2'>
				<Label htmlFor='unir-alvo'>Unir com</Label>
				<Combobox id='unir-alvo' opcoes={opcoes} valor={alvoId} onChange={setAlvoId} placeholder='Escolha a sala' busca='Buscar sala…' vazio='Nenhuma sala encontrada.' />
			</div>
			{alvo && (
				<p className='rounded-md bg-muted px-3 py-2 text-sm'>
					Fica: <strong>{alvo.nome}</strong> · {rotuloAndar(alvo.andar)}, com {plural(alvo.totalChamados + sala.totalChamados, 'chamado', 'chamados')}.
				</p>
			)}
			<DialogFooter>
				<Button type='button' variant='ghost' onClick={onFechar}>Cancelar</Button>
				<Button type='submit' disabled={!alvo || pendente}>
					<Combine /> Unir
				</Button>
			</DialogFooter>
		</form>
	);
}
