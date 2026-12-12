'use client';

import { useMemo, useState, useTransition, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { EllipsisVertical, Eye, EyeOff, History, Pencil, Plus, Search } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { SectionCard } from '@/components/page-shell';
import { Ajuda } from '@/components/ajuda';
import { AJUDA } from '@/lib/ajuda';
import { rotuloAndar } from '@/lib/andar';
import { cn } from '@/lib/utils';
import * as salasServices from '@/shared/services/sala.services';
import type { ISala, ISugestaoSala } from '@/shared/services/sala.services';
import type { Resultado } from '@/shared/lib/resultado';

const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;
const SUGESTOES_INICIAIS = 15;

export function GerenciadorSalas({ salas, sugestoes }: { salas: ISala[]; sugestoes: ISugestaoSala[] }) {
	const router = useRouter();
	const [pendente, iniciar] = useTransition();
	const [busca, setBusca] = useState('');
	const [mostrarInativas, setMostrarInativas] = useState(false);
	const [editando, setEditando] = useState<ISala | null>(null);
	const [verTodas, setVerTodas] = useState(false);

	const porAndar = useMemo(() => {
		const termo = busca.trim().toLocaleLowerCase('pt-BR');
		const grupos = new Map<number, ISala[]>();
		for (const s of salas) {
			if (!mostrarInativas && !s.status) continue;
			if (termo && !s.nome.toLocaleLowerCase('pt-BR').includes(termo) && !rotuloAndar(s.andar).toLowerCase().includes(termo)) continue;
			grupos.set(s.andar, [...(grupos.get(s.andar) ?? []), s]);
		}
		return [...grupos.entries()].sort(([a], [b]) => a - b);
	}, [salas, busca, mostrarInativas]);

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

	const ativas = salas.filter((s) => s.status).length;

	return (
		<div className='grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_380px]'>
			<div className='flex min-w-0 flex-col gap-4'>
				<CadastroEmLote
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
						<div className='flex items-center gap-2'>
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
							<Input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder='Buscar sala ou andar' className='pl-8' aria-label='Buscar sala ou andar' />
						</div>
						<p className='text-sm text-muted-foreground'>
							{plural(ativas, 'sala ativa', 'salas ativas')} em {plural(new Set(salas.filter((s) => s.status).map((s) => s.andar)).size, 'andar', 'andares')}
						</p>
					</div>

					{porAndar.length === 0 ? (
						<p className='rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground'>
							{salas.length === 0
								? 'Nenhuma sala cadastrada ainda. Use o formulário acima ou as sugestões dos chamados antigos.'
								: 'Nenhuma sala encontrada com esse filtro.'}
						</p>
					) : (
						<div className='flex flex-col gap-4'>
							{porAndar.map(([andar, lista]) => (
								<div key={andar}>
									<h3 className='mb-2 text-sm font-semibold text-muted-foreground'>
										{rotuloAndar(andar)} <span className='font-normal'>· {plural(lista.length, 'sala', 'salas')}</span>
									</h3>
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

			<EditarSala sala={editando} onFechar={() => setEditando(null)} />
		</div>
	);
}

function CadastroEmLote({
	pendente,
	onCadastrar,
}: {
	pendente: boolean;
	onCadastrar: (andar: number, nomes: string[], limpar: () => void) => void;
}) {
	const [andar, setAndar] = useState('');
	const [nomes, setNomes] = useState('');

	function enviar(e: FormEvent) {
		e.preventDefault();
		const lista = nomes.split(/[,;\n]/).map((n) => n.trim()).filter(Boolean);
		onCadastrar(Number(andar), lista, () => setNomes(''));
	}

	return (
		<SectionCard
			title={
				<span className='flex items-center gap-1'>
					Cadastrar salas <Ajuda {...AJUDA.salas.lote} />
				</span>
			}>
			<form onSubmit={enviar} className='grid gap-3 sm:grid-cols-[140px_minmax(0,1fr)_auto] sm:items-end'>
				<div className='grid gap-2'>
					<Label htmlFor='lote-andar'>Andar</Label>
					<Input id='lote-andar' type='number' inputMode='numeric' min={-5} max={60} value={andar} onChange={(e) => setAndar(e.target.value)} placeholder='Ex.: 8' required />
				</div>
				<div className='grid gap-2'>
					<Label htmlFor='lote-nomes'>Salas</Label>
					<Textarea id='lote-nomes' rows={1} value={nomes} onChange={(e) => setNomes(e.target.value)} placeholder='801, 802, Copa, Sala de reunião' required className='min-h-9' />
				</div>
				<Button type='submit' disabled={pendente}>
					<Plus /> Cadastrar
				</Button>
			</form>
			<p className='mt-2 text-xs text-muted-foreground'>Use 0 para o térreo e números negativos para subsolos.</p>
		</SectionCard>
	);
}

function EditarSala({ sala, onFechar }: { sala: ISala | null; onFechar: () => void }) {
	return (
		<Dialog open={!!sala} onOpenChange={(aberto) => !aberto && onFechar()}>
			<DialogContent className='sm:max-w-sm'>{sala && <FormEditarSala key={sala.id} sala={sala} onFechar={onFechar} />}</DialogContent>
		</Dialog>
	);
}

function FormEditarSala({ sala, onFechar }: { sala: ISala; onFechar: () => void }) {
	const router = useRouter();
	const [salvando, iniciar] = useTransition();
	const [andar, setAndar] = useState(String(sala.andar));
	const [nome, setNome] = useState(sala.nome);
	const [erro, setErro] = useState<string | null>(null);

	function salvar(e: FormEvent) {
		e.preventDefault();
		iniciar(async () => {
			const r = await salasServices.atualizar(sala.id, { andar: Number(andar), nome });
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
			<div className='grid grid-cols-[100px_1fr] gap-3'>
				<div className='grid gap-2'>
					<Label htmlFor='sala-andar'>Andar</Label>
					<Input id='sala-andar' type='number' value={andar} onChange={(e) => setAndar(e.target.value)} required />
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

