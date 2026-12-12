'use client';

import { useMemo, useState, useTransition, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { Eye, EyeOff, Pencil, Plus, Search } from 'lucide-react';
import { Confirmar, type PedidoConfirmacao } from '@/components/confirmar';
import { Selo } from '@/components/selo';
import { SectionCard } from '@/components/page-shell';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { CORES_TIPO, ROTULO_COR, tomDoTipo } from '@/lib/chamado';
import * as servico from '@/shared/services/tipoChamado.services';

interface Tipo { id: string; nome: string; cor: string; status: boolean; chamados: number }
type Filtro = 'ativos' | 'inativos' | 'todos';

export function GerenciadorTipos({ tipos }: { tipos: Tipo[] }) {
	const router = useRouter();
	const [, iniciar] = useTransition();
	const [filtro, setFiltro] = useState<Filtro>('ativos');
	const [busca, setBusca] = useState('');
	const [editando, setEditando] = useState<Tipo | 'novo' | null>(null);
	const [confirmacao, setConfirmacao] = useState<PedidoConfirmacao | null>(null);

	const visiveis = useMemo(() => {
		const termo = busca.trim().toLocaleLowerCase('pt-BR');
		return tipos.filter((t) => (filtro === 'todos' || t.status === (filtro === 'ativos')) && (!termo || t.nome.toLocaleLowerCase('pt-BR').includes(termo)));
	}, [tipos, filtro, busca]);

	const alternar = (t: Tipo) =>
		setConfirmacao({
			titulo: t.status ? 'Desativar tipo' : 'Reativar tipo',
			descricao: t.status
				? `"${t.nome}" deixa de aparecer nas listas de escolha. Os ${t.chamados} chamados com esse tipo continuam como estão.`
				: `"${t.nome}" volta a aparecer nas listas de escolha.`,
			acao: t.status ? 'Desativar' : 'Reativar',
			perigosa: t.status,
			confirmar: () =>
				iniciar(async () => {
					const r = t.status ? await servico.desativar(t.id) : await servico.ativar(t.id);
					if (!r) return void toast.error('Não foi possível alterar o tipo. Tente novamente.');
					toast.success(t.status ? 'Tipo desativado' : 'Tipo reativado');
					router.refresh();
				}),
		});

	return (
		<SectionCard
			title='Tipos cadastrados'
			actions={
				<Button size='sm' onClick={() => setEditando('novo')}>
					<Plus /> Novo tipo
				</Button>
			}>
			<div className='mb-4 flex flex-wrap items-center gap-3'>
				<Tabs value={filtro} onValueChange={(v) => setFiltro(v as Filtro)}>
					<TabsList>
						<TabsTrigger value='ativos'>Ativos</TabsTrigger>
						<TabsTrigger value='inativos'>Inativos</TabsTrigger>
						<TabsTrigger value='todos'>Todos</TabsTrigger>
					</TabsList>
				</Tabs>
				<div className='relative w-full flex-1 sm:w-auto sm:min-w-52'>
					<Search className='pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground' />
					<Input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder='Buscar tipo' className='pl-8' aria-label='Buscar tipo' />
				</div>
			</div>
			<Table>
				<TableHeader>
					<TableRow>
						<TableHead>Tipo</TableHead>
						<TableHead className='text-right'>Chamados</TableHead>
						<TableHead>Situação</TableHead>
						<TableHead className='w-0' />
					</TableRow>
				</TableHeader>
				<TableBody>
					{visiveis.length === 0 ? (
						<TableRow>
							<TableCell colSpan={4} className='py-8 text-center text-muted-foreground'>Nenhum tipo encontrado.</TableCell>
						</TableRow>
					) : (
						visiveis.map((t) => (
							<TableRow key={t.id} className={t.status ? undefined : 'opacity-60'}>
								<TableCell><Selo tom={tomDoTipo(t.cor)}>{t.nome}</Selo></TableCell>
								<TableCell className='text-right tabular-nums'>{t.chamados}</TableCell>
								<TableCell>{t.status ? 'Ativo' : 'Inativo'}</TableCell>
								<TableCell>
									<div className='flex justify-end gap-1'>
										<Button variant='ghost' size='icon' className='size-8' onClick={() => setEditando(t)} aria-label={`Editar ${t.nome}`} title='Editar'>
											<Pencil />
										</Button>
										<Button variant='ghost' size='icon' className='size-8' onClick={() => alternar(t)} aria-label={t.status ? `Desativar ${t.nome}` : `Reativar ${t.nome}`} title={t.status ? 'Desativar' : 'Reativar'}>
											{t.status ? <EyeOff /> : <Eye />}
										</Button>
									</div>
								</TableCell>
							</TableRow>
						))
					)}
				</TableBody>
			</Table>
			<Dialog open={!!editando} onOpenChange={(a) => !a && setEditando(null)}>
				<DialogContent className='sm:max-w-md'>
					{editando && <FormTipo key={editando === 'novo' ? 'novo' : editando.id} tipo={editando === 'novo' ? null : editando} onFechar={() => setEditando(null)} />}
				</DialogContent>
			</Dialog>
			<Confirmar pedido={confirmacao} onFechar={() => setConfirmacao(null)} />
		</SectionCard>
	);
}

function FormTipo({ tipo, onFechar }: { tipo: Tipo | null; onFechar: () => void }) {
	const router = useRouter();
	const [salvando, iniciar] = useTransition();
	const [nome, setNome] = useState(tipo?.nome ?? '');
	const [cor, setCor] = useState(tipo?.cor ?? 'neutral');
	const [ativo, setAtivo] = useState(tipo?.status ?? true);
	const [erro, setErro] = useState<string | null>(null);

	function salvar(e: FormEvent) {
		e.preventDefault();
		const dados = { nome: nome.trim(), cor, status: String(ativo) };
		if (!dados.nome) return setErro('Informe o nome.');
		iniciar(async () => {
			const r = tipo ? await servico.atualizar({ id: tipo.id, ...dados }) : await servico.criar(dados);
			if (!r) return setErro('Não foi possível salvar. Confira se já não existe um tipo com esse nome.');
			toast.success(tipo ? 'Tipo atualizado' : 'Tipo criado');
			onFechar();
			router.refresh();
		});
	}

	return (
		<form onSubmit={salvar} className='grid gap-4'>
			<DialogHeader>
				<DialogTitle>{tipo ? 'Editar tipo' : 'Novo tipo'}</DialogTitle>
				<DialogDescription>Classificação antiga, anterior ao catálogo de serviços. Mantida para consulta e relatórios.</DialogDescription>
			</DialogHeader>
			<div className='grid gap-2'>
				<Label htmlFor='tipo-nome'>Nome</Label>
				<Input id='tipo-nome' value={nome} onChange={(e) => setNome(e.target.value)} required autoFocus />
			</div>
			<div className='grid grid-cols-[1fr_auto] items-end gap-3'>
				<div className='grid gap-2'>
					<Label htmlFor='tipo-cor'>Cor da etiqueta</Label>
					<Select value={cor} onValueChange={setCor}>
						<SelectTrigger id='tipo-cor'><SelectValue /></SelectTrigger>
						<SelectContent>
							{CORES_TIPO.map((c) => (
								<SelectItem key={c} value={c}>{ROTULO_COR[c]}</SelectItem>
							))}
						</SelectContent>
					</Select>
				</div>
				<Selo tom={tomDoTipo(cor)} className='mb-2'>{nome || 'Prévia'}</Selo>
			</div>
			<div className='flex items-center gap-2'>
				<Switch id='tipo-ativo' checked={ativo} onCheckedChange={setAtivo} />
				<Label htmlFor='tipo-ativo' className='font-normal'>Ativo</Label>
			</div>
			{erro && <p role='alert' className='rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive'>{erro}</p>}
			<DialogFooter>
				<Button type='button' variant='ghost' onClick={onFechar}>Cancelar</Button>
				<Button type='submit' disabled={salvando}>{salvando ? 'Salvando...' : 'Salvar'}</Button>
			</DialogFooter>
		</form>
	);
}
