'use client';

import { useMemo, useState, useTransition, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { Eye, EyeOff, Pencil, Plus, Search } from 'lucide-react';
import { Confirmar, type PedidoConfirmacao } from '@/components/confirmar';
import { SectionCard } from '@/components/page-shell';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import * as servico from '@/shared/services/unidade.services';

interface Unidade { id: string; nome: string; sigla: string; codigo: string; status: boolean; chamados: number; usuarios: number }
type Filtro = 'ativas' | 'inativas' | 'todas';

export function GerenciadorUnidades({ unidades }: { unidades: Unidade[] }) {
	const router = useRouter();
	const [, iniciar] = useTransition();
	const [filtro, setFiltro] = useState<Filtro>('ativas');
	const [busca, setBusca] = useState('');
	const [editando, setEditando] = useState<Unidade | 'nova' | null>(null);
	const [confirmacao, setConfirmacao] = useState<PedidoConfirmacao | null>(null);

	const visiveis = useMemo(() => {
		const termo = busca.trim().toLocaleLowerCase('pt-BR');
		return unidades.filter(
			(u) =>
				(filtro === 'todas' || u.status === (filtro === 'ativas')) &&
				(!termo || [u.nome, u.sigla, u.codigo].some((c) => c.toLocaleLowerCase('pt-BR').includes(termo))),
		);
	}, [unidades, filtro, busca]);

	const alternar = (u: Unidade) =>
		setConfirmacao({
			titulo: u.status ? 'Desativar unidade' : 'Reativar unidade',
			descricao: u.status
				? `${u.sigla} deixa de aparecer na abertura de chamados. Os chamados e usuários já ligados a ela continuam como estão.`
				: `${u.sigla} volta a aparecer na abertura de chamados.`,
			acao: u.status ? 'Desativar' : 'Reativar',
			perigosa: u.status,
			confirmar: () =>
				iniciar(async () => {
					const r = u.status ? await servico.desativar(u.id) : await servico.ativar(u.id);
					if (!r) return void toast.error('Não foi possível alterar a unidade. Tente novamente.');
					toast.success(u.status ? 'Unidade desativada' : 'Unidade reativada');
					router.refresh();
				}),
		});

	return (
		<SectionCard
			title='Unidades cadastradas'
			actions={
				<Button size='sm' onClick={() => setEditando('nova')}>
					<Plus /> Nova unidade
				</Button>
			}>
			<div className='mb-4 flex flex-wrap items-center gap-3'>
				<Tabs value={filtro} onValueChange={(v) => setFiltro(v as Filtro)}>
					<TabsList>
						<TabsTrigger value='ativas'>Ativas</TabsTrigger>
						<TabsTrigger value='inativas'>Inativas</TabsTrigger>
						<TabsTrigger value='todas'>Todas</TabsTrigger>
					</TabsList>
				</Tabs>
				<div className='relative w-full flex-1 sm:w-auto sm:min-w-60'>
					<Search className='pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground' />
					<Input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder='Buscar por sigla, nome ou código' className='pl-8' aria-label='Buscar unidade' />
				</div>
				<p className='text-sm text-muted-foreground'>{visiveis.length} de {unidades.length}</p>
			</div>
			<Table>
				<TableHeader>
					<TableRow>
						<TableHead>Sigla</TableHead>
						<TableHead>Nome</TableHead>
						<TableHead>Código</TableHead>
						<TableHead className='text-right'>Chamados</TableHead>
						<TableHead className='text-right'>Usuários</TableHead>
						<TableHead className='w-0' />
					</TableRow>
				</TableHeader>
				<TableBody>
					{visiveis.length === 0 ? (
						<TableRow>
							<TableCell colSpan={6} className='py-8 text-center text-muted-foreground'>Nenhuma unidade encontrada.</TableCell>
						</TableRow>
					) : (
						visiveis.map((u) => (
							<TableRow key={u.id} className={u.status ? undefined : 'opacity-60'}>
								<TableCell className='font-semibold'>
									{u.sigla}
									{!u.status && <span className='ml-2 text-xs font-normal text-muted-foreground'>(inativa)</span>}
								</TableCell>
								<TableCell className='max-w-md whitespace-normal'>{u.nome}</TableCell>
								<TableCell className='tabular-nums text-muted-foreground'>{u.codigo}</TableCell>
								<TableCell className='text-right tabular-nums'>
									{u.chamados ? <Link className='hover:underline' href={`/chamados?unidade_id=${u.id}`}>{u.chamados}</Link> : 0}
								</TableCell>
								<TableCell className='text-right tabular-nums'>
									{u.usuarios ? <Link className='hover:underline' href={`/usuarios?unidade_id=${u.id}`}>{u.usuarios}</Link> : 0}
								</TableCell>
								<TableCell>
									<div className='flex justify-end gap-1'>
										<Button variant='ghost' size='icon' className='size-8' onClick={() => setEditando(u)} aria-label={`Editar ${u.sigla}`} title='Editar'>
											<Pencil />
										</Button>
										<Button variant='ghost' size='icon' className='size-8' onClick={() => alternar(u)} aria-label={u.status ? `Desativar ${u.sigla}` : `Reativar ${u.sigla}`} title={u.status ? 'Desativar' : 'Reativar'}>
											{u.status ? <EyeOff /> : <Eye />}
										</Button>
									</div>
								</TableCell>
							</TableRow>
						))
					)}
				</TableBody>
			</Table>
			<Dialog open={!!editando} onOpenChange={(a) => !a && setEditando(null)}>
				<DialogContent className='sm:max-w-lg'>
					{editando && <FormUnidade key={editando === 'nova' ? 'nova' : editando.id} unidade={editando === 'nova' ? null : editando} onFechar={() => setEditando(null)} />}
				</DialogContent>
			</Dialog>
			<Confirmar pedido={confirmacao} onFechar={() => setConfirmacao(null)} />
		</SectionCard>
	);
}

function FormUnidade({ unidade, onFechar }: { unidade: Unidade | null; onFechar: () => void }) {
	const router = useRouter();
	const [salvando, iniciar] = useTransition();
	const [nome, setNome] = useState(unidade?.nome ?? '');
	const [sigla, setSigla] = useState(unidade?.sigla ?? '');
	const [codigo, setCodigo] = useState(unidade?.codigo ?? '');
	const [ativa, setAtiva] = useState(unidade?.status ?? true);
	const [erro, setErro] = useState<string | null>(null);

	function salvar(e: FormEvent) {
		e.preventDefault();
		const dados = { nome: nome.trim(), sigla: sigla.trim(), codigo: codigo.trim(), status: String(ativa) };
		if (!dados.nome || !dados.sigla || !dados.codigo) return setErro('Preencha nome, sigla e código.');
		iniciar(async () => {
			const r = unidade ? await servico.atualizar({ id: unidade.id, ...dados }) : await servico.criar(dados);
			if (!r) return setErro('Não foi possível salvar. Confira se nome, sigla e código não repetem os de outra unidade.');
			toast.success(unidade ? 'Unidade atualizada' : 'Unidade criada');
			onFechar();
			router.refresh();
		});
	}

	return (
		<form onSubmit={salvar} className='grid gap-4'>
			<DialogHeader>
				<DialogTitle>{unidade ? `Editar ${unidade.sigla}` : 'Nova unidade'}</DialogTitle>
				<DialogDescription>O código é o mesmo do SGU: é por ele que o usuário novo já vem com a unidade preenchida.</DialogDescription>
			</DialogHeader>
			<div className='grid grid-cols-2 gap-3'>
				<div className='grid gap-2'>
					<Label htmlFor='un-sigla'>Sigla</Label>
					<Input id='un-sigla' value={sigla} onChange={(e) => setSigla(e.target.value)} required autoFocus />
				</div>
				<div className='grid gap-2'>
					<Label htmlFor='un-codigo'>Código</Label>
					<Input id='un-codigo' value={codigo} onChange={(e) => setCodigo(e.target.value)} required />
				</div>
			</div>
			<div className='grid gap-2'>
				<Label htmlFor='un-nome'>Nome</Label>
				<Input id='un-nome' value={nome} onChange={(e) => setNome(e.target.value)} required />
			</div>
			<div className='flex items-center gap-2'>
				<Switch id='un-ativa' checked={ativa} onCheckedChange={setAtiva} />
				<Label htmlFor='un-ativa' className='font-normal'>Ativa</Label>
			</div>
			{erro && <p role='alert' className='rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive'>{erro}</p>}
			<DialogFooter>
				<Button type='button' variant='ghost' onClick={onFechar}>Cancelar</Button>
				<Button type='submit' disabled={salvando}>{salvando ? 'Salvando...' : 'Salvar'}</Button>
			</DialogFooter>
		</form>
	);
}
