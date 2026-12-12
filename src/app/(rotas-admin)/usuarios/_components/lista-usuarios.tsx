'use client';

import { useEffect, useEffectEvent, useState, useTransition } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { Building2, Loader2, Pencil, Plus, Search, UserCheck, UserX, Wrench, X } from 'lucide-react';
import { Combobox } from '@/components/combobox';
import { Confirmar, type PedidoConfirmacao } from '@/components/confirmar';
import { Paginacao } from '@/components/lista/paginacao';
import { SectionCard } from '@/components/page-shell';
import { Selo } from '@/components/selo';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { PERFIS, STATUS_USUARIO } from '@/lib/chamado';
import { cn } from '@/lib/utils';
import * as servico from '@/shared/services/usuario.services';
import { FormUsuario, NovoUsuario, type UnidadeOpcao, type UsuarioLinha } from './form-usuario';

export interface FiltroUsuarios {
	busca: string;
	permissao: string;
	unidade_id: string;
	status: number;
	pagina: number;
	limite: number;
}

const TODOS = '__todos__';

export function ListaUsuarios({ usuarios, total, filtro, ehDev, unidades }: {
	usuarios: UsuarioLinha[];
	total: number;
	filtro: FiltroUsuarios;
	ehDev: boolean;
	unidades: UnidadeOpcao[];
}) {
	const router = useRouter();
	const pathname = usePathname();
	const [carregando, iniciar] = useTransition();
	const [termo, setTermo] = useState(filtro.busca);
	const [editando, setEditando] = useState<UsuarioLinha | 'novo' | null>(null);
	const [confirmacao, setConfirmacao] = useState<PedidoConfirmacao | null>(null);

	const aplicar = (mudanca: Partial<FiltroUsuarios>) => {
		const f = { ...filtro, pagina: 1, ...mudanca };
		const q = new URLSearchParams();
		if (f.busca) q.set('busca', f.busca);
		if (f.permissao) q.set('permissao', f.permissao);
		if (f.unidade_id) q.set('unidade_id', f.unidade_id);
		if (f.status !== 1) q.set('status', String(f.status));
		if (f.pagina > 1) q.set('pagina', String(f.pagina));
		if (f.limite !== 25) q.set('limite', String(f.limite));
		iniciar(() => router.replace(q.size ? `${pathname}?${q}` : pathname, { scroll: false }));
	};

	// Busca com atraso, para não consultar a cada tecla.
	const buscarTermo = useEffectEvent((b: string) => aplicar({ busca: b }));
	useEffect(() => {
		if (termo.trim() === filtro.busca) return;
		const t = setTimeout(() => buscarTermo(termo.trim()), 400);
		return () => clearTimeout(t);
	}, [termo, filtro.busca]);

	const filtrado = !!(filtro.busca || filtro.permissao || filtro.unidade_id || filtro.status !== 1);
	const atualizar = () => router.refresh();

	const alternar = (u: UsuarioLinha) =>
		setConfirmacao(
			u.status === 1
				? {
						titulo: 'Desativar usuário',
						descricao: `${u.nome} não poderá mais entrar no sistema. Os chamados abertos por ele continuam.`,
						acao: 'Desativar',
						perigosa: true,
						confirmar: () =>
							iniciar(async () => {
								const r = await servico.desativar(u.id);
								if (!r?.desativado) return void toast.error('Não foi possível desativar o usuário.');
								toast.success('Usuário desativado');
								atualizar();
							}),
					}
				: {
						titulo: 'Reativar usuário',
						descricao: `${u.nome} volta a poder entrar no sistema.`,
						acao: 'Reativar',
						confirmar: () =>
							iniciar(async () => {
								const r = await servico.autorizar(u.id);
								if (!r?.autorizado) return void toast.error('Não foi possível reativar o usuário.');
								toast.success('Usuário reativado');
								atualizar();
							}),
					},
		);

	return (
		<SectionCard
			title='Usuários cadastrados'
			actions={
				<Button size='sm' onClick={() => setEditando('novo')}>
					<Plus /> Novo usuário
				</Button>
			}>
			<div className='mb-4 flex flex-wrap items-center gap-2'>
				<div className='relative w-full flex-1 sm:w-auto sm:min-w-60'>
					<Search className='pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground' />
					<Input value={termo} onChange={(e) => setTermo(e.target.value)} placeholder='Buscar por nome, login ou e-mail' className='pl-8' aria-label='Buscar usuário' />
				</div>
				<Select value={filtro.permissao || TODOS} onValueChange={(v) => aplicar({ permissao: v === TODOS ? '' : v })}>
					<SelectTrigger className='w-full sm:w-44' aria-label='Perfil'><SelectValue /></SelectTrigger>
					<SelectContent>
						<SelectItem value={TODOS}>Todos os perfis</SelectItem>
						{Object.entries(PERFIS).map(([k, p]) => (
							<SelectItem key={k} value={k}>{p.rotulo}</SelectItem>
						))}
					</SelectContent>
				</Select>
				<div className='w-full sm:w-60'>
					<Combobox
						opcoes={unidades.map((u) => ({ valor: u.id, rotulo: u.sigla, detalhe: u.nome }))}
						valor={filtro.unidade_id}
						onChange={(v) => aplicar({ unidade_id: v })}
						placeholder='Unidade'
						textoTodos='Todas as unidades'
						busca='Buscar por sigla ou nome…'
						vazio='Nenhuma unidade encontrada.'
						icone={<Building2 className='size-4 shrink-0 text-muted-foreground' />}
					/>
				</div>
				{ehDev && (
					<Select value={String(filtro.status)} onValueChange={(v) => aplicar({ status: Number(v) })}>
						<SelectTrigger className='w-36' aria-label='Situação'><SelectValue /></SelectTrigger>
						<SelectContent>
							<SelectItem value='1'>Ativos</SelectItem>
							<SelectItem value='2'>Inativos</SelectItem>
							<SelectItem value='4'>Todos</SelectItem>
						</SelectContent>
					</Select>
				)}
				{filtrado && (
					<Button variant='ghost' size='sm' onClick={() => { setTermo(''); aplicar({ busca: '', permissao: '', unidade_id: '', status: 1 }); }}>
						<X /> Limpar
					</Button>
				)}
				{carregando && <Loader2 className='size-4 animate-spin text-muted-foreground' />}
			</div>

			<div className={cn('transition-opacity', carregando && 'opacity-60')}>
				<Table>
					<TableHeader>
						<TableRow>
							<TableHead>Nome</TableHead>
							<TableHead>Login</TableHead>
							<TableHead>Unidade</TableHead>
							<TableHead>Perfil</TableHead>
							<TableHead className='w-0' />
						</TableRow>
					</TableHeader>
					<TableBody>
						{usuarios.length === 0 ? (
							<TableRow>
								<TableCell colSpan={5} className='py-8 text-center text-muted-foreground'>Nenhum usuário encontrado.</TableCell>
							</TableRow>
						) : (
							usuarios.map((u) => (
								<TableRow key={u.id} className={u.status === 1 ? undefined : 'bg-muted/40'}>
									<TableCell className='whitespace-normal'>
										<p className='font-medium'>{u.nome}</p>
										<p className='text-xs text-muted-foreground'>{u.email}</p>
									</TableCell>
									<TableCell className='tabular-nums'>{u.login}</TableCell>
									<TableCell>
										{u.unidade ? (
											<button type='button' className='font-medium hover:underline' title={`${u.unidade.nome} — filtrar`} onClick={() => aplicar({ unidade_id: u.unidade_id })}>
												{u.unidade.sigla}
											</button>
										) : (
											<span className='text-muted-foreground'>—</span>
										)}
									</TableCell>
									<TableCell>
										<div className='flex flex-wrap items-center gap-1'>
											<Selo tom={PERFIS[u.permissao]?.tom}>{PERFIS[u.permissao]?.rotulo ?? u.permissao}</Selo>
											{u.permissao === 'ADM' && u.atuaComoTecnico && (
												<Selo tom='azul' title='Também pode ser atribuído a chamados'><Wrench /> atua como técnico</Selo>
											)}
											{u.status !== 1 && <Selo tom={STATUS_USUARIO[u.status]?.tom}>{STATUS_USUARIO[u.status]?.rotulo ?? 'Inativo'}</Selo>}
										</div>
									</TableCell>
									<TableCell>
										<div className='flex justify-end gap-1'>
											<Button variant='ghost' size='icon' className='size-8' onClick={() => setEditando(u)} aria-label={`Editar ${u.nome}`} title='Editar'>
												<Pencil />
											</Button>
											<Button
												variant='ghost'
												size='icon'
												className={cn('size-8', u.status === 1 && 'hover:text-destructive')}
												onClick={() => alternar(u)}
												aria-label={u.status === 1 ? `Desativar ${u.nome}` : `Reativar ${u.nome}`}
												title={u.status === 1 ? 'Desativar' : 'Reativar'}>
												{u.status === 1 ? <UserX /> : <UserCheck />}
											</Button>
										</div>
									</TableCell>
								</TableRow>
							))
						)}
					</TableBody>
				</Table>
				<Paginacao
					total={total}
					pagina={filtro.pagina}
					limite={filtro.limite}
					onPagina={(p) => aplicar({ pagina: p })}
					onLimite={(l) => aplicar({ limite: l })}
					desabilitado={carregando}
				/>
			</div>

			<Dialog open={!!editando} onOpenChange={(a) => !a && setEditando(null)}>
				<DialogContent className='sm:max-w-lg'>
					{editando === 'novo' && <NovoUsuario unidades={unidades} podeDev={ehDev} onFechar={() => setEditando(null)} />}
					{editando && editando !== 'novo' && <FormUsuario key={editando.id} usuario={editando} unidades={unidades} podeDev={ehDev} onFechar={() => setEditando(null)} />}
				</DialogContent>
			</Dialog>
			<Confirmar pedido={confirmacao} onFechar={() => setConfirmacao(null)} />
		</SectionCard>
	);
}
