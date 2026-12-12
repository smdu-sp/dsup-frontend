'use client';

import { useState, useTransition, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { Loader2, Search } from 'lucide-react';
import { Combobox } from '@/components/combobox';
import { Ajuda } from '@/components/ajuda';
import { Button } from '@/components/ui/button';
import { DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { AJUDA } from '@/lib/ajuda';
import { PERFIS } from '@/lib/chamado';
import * as servico from '@/shared/services/usuario.services';

export interface UnidadeOpcao { id: string; sigla: string; nome: string; status: boolean }
export interface UsuarioLinha {
	id: string;
	nome: string;
	email: string;
	login: string;
	permissao: string;
	atuaComoTecnico: boolean;
	status: number;
	unidade_id: string;
	unidade: { sigla: string; nome: string } | null;
}

function CamposAcesso({ permissao, setPermissao, atua, setAtua, unidade, setUnidade, unidades, podeDev }: {
	permissao: string; setPermissao: (v: string) => void;
	atua: boolean; setAtua: (v: boolean) => void;
	unidade: string; setUnidade: (v: string) => void;
	unidades: UnidadeOpcao[]; podeDev: boolean;
}) {
	return (
		<>
			<div className='grid gap-2'>
				<Label htmlFor='us-perfil' className='flex items-center gap-1'>Perfil <Ajuda {...AJUDA.usuarios.perfil} /></Label>
				<Select value={permissao} onValueChange={setPermissao}>
					<SelectTrigger id='us-perfil'><SelectValue /></SelectTrigger>
					<SelectContent>
						{Object.entries(PERFIS)
							.filter(([k]) => podeDev || k !== 'DEV' || permissao === 'DEV')
							.map(([k, p]) => (
								<SelectItem key={k} value={k}>
									{p.rotulo}
								</SelectItem>
							))}
					</SelectContent>
				</Select>
				<p className='text-xs text-muted-foreground'>{PERFIS[permissao]?.descricao}</p>
			</div>
			{permissao === 'ADM' && (
				<div className='flex items-start gap-3 rounded-lg border p-3'>
					<Switch id='us-atua' checked={atua} onCheckedChange={setAtua} />
					<div className='grid gap-0.5'>
						<Label htmlFor='us-atua'>Também atua como técnico</Label>
						<p className='text-xs text-muted-foreground'>Permite atribuir chamados a este administrador, como a um técnico.</p>
					</div>
				</div>
			)}
			<div className='grid min-w-0 gap-2'>
				<Label htmlFor='us-unidade'>Unidade</Label>
				<Combobox
					id='us-unidade'
					opcoes={unidades.filter((u) => u.status || u.id === unidade).map((u) => ({ valor: u.id, rotulo: u.sigla, detalhe: u.nome }))}
					valor={unidade}
					onChange={setUnidade}
					placeholder='Escolha a unidade'
					busca='Buscar por sigla ou nome…'
					vazio='Nenhuma unidade encontrada.'
				/>
			</div>
		</>
	);
}

const Erro = ({ texto }: { texto: string | null }) =>
	texto ? <p role='alert' className='rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive'>{texto}</p> : null;

export function FormUsuario({ usuario, unidades, onFechar, podeDev = false }: { usuario: UsuarioLinha; unidades: UnidadeOpcao[]; onFechar: () => void; podeDev?: boolean }) {
	const router = useRouter();
	const [salvando, iniciar] = useTransition();
	const [permissao, setPermissao] = useState(usuario.permissao);
	const [atua, setAtua] = useState(usuario.atuaComoTecnico);
	const [unidade, setUnidade] = useState(usuario.unidade_id);
	const [erro, setErro] = useState<string | null>(null);

	function salvar(e: FormEvent) {
		e.preventDefault();
		iniciar(async () => {
			const r = await servico.atualizar(usuario.id, { permissao, atuaComoTecnico: permissao === 'ADM' && atua, ...(unidade ? { unidade_id: unidade } : {}) });
			if (!r?.id) return setErro('Não foi possível salvar. Tente novamente.');
			toast.success('Usuário atualizado');
			onFechar();
			router.refresh();
		});
	}

	return (
		<form onSubmit={salvar} className='grid min-w-0 gap-4'>
			<DialogHeader>
				<DialogTitle>{usuario.nome}</DialogTitle>
				<DialogDescription>{usuario.login} · {usuario.email}</DialogDescription>
			</DialogHeader>
			<CamposAcesso {...{ permissao, setPermissao, atua, setAtua, unidade, setUnidade, unidades, podeDev }} />
			<Erro texto={erro} />
			<DialogFooter>
				<Button type='button' variant='ghost' onClick={onFechar}>Cancelar</Button>
				<Button type='submit' disabled={salvando}>{salvando ? 'Salvando...' : 'Salvar'}</Button>
			</DialogFooter>
		</form>
	);
}

/** Cadastro: busca o login na rede (LDAP) e no SGU, que já trazem nome, e-mail e unidade. */
export function NovoUsuario({ unidades, onFechar, podeDev = false }: { unidades: UnidadeOpcao[]; onFechar: () => void; podeDev?: boolean }) {
	const router = useRouter();
	const [ocupado, iniciar] = useTransition();
	const [login, setLogin] = useState('');
	const [achado, setAchado] = useState<{ nome: string; email: string } | null>(null);
	const [permissao, setPermissao] = useState('USR');
	const [atua, setAtua] = useState(false);
	const [unidade, setUnidade] = useState('');
	const [erro, setErro] = useState<string | null>(null);

	function buscar(e: FormEvent) {
		e.preventDefault();
		const l = login.trim().toLowerCase();
		if (!l) return;
		setErro(null);
		iniciar(async () => {
			const r = await servico.buscarNovo(l);
			if (r.message) return setErro(r.message);
			if (r.id) {
				toast.success('Esse usuário já existia e foi reativado.');
				onFechar();
				router.refresh();
				return;
			}
			if (!r.email) return setErro('Login não encontrado na rede da SMUL. Confira se foi digitado certo (ex.: d123456).');
			setAchado({ nome: r.nome ?? '', email: r.email });
			setUnidade(r.unidade_id ?? '');
		});
	}

	function criar(e: FormEvent) {
		e.preventDefault();
		if (!achado) return;
		iniciar(async () => {
			const r = await servico.criar({ login: login.trim().toLowerCase(), nome: achado.nome, email: achado.email, permissao, atuaComoTecnico: permissao === 'ADM' && atua, unidade_id: unidade || undefined });
			if (!r?.id) return setErro('Não foi possível cadastrar. Confira se o login ou o e-mail já não estão em uso.');
			toast.success('Usuário cadastrado');
			onFechar();
			router.refresh();
		});
	}

	return (
		<div className='grid min-w-0 gap-4'>
			<DialogHeader>
				<DialogTitle>Novo usuário</DialogTitle>
				<DialogDescription>Digite o login de rede. Nome, e-mail e unidade vêm da rede e do SGU.</DialogDescription>
			</DialogHeader>
			<form onSubmit={buscar} className='grid gap-2'>
				<Label htmlFor='us-login'>Login de rede</Label>
				<div className='flex gap-2'>
					<Input id='us-login' value={login} onChange={(e) => { setLogin(e.target.value); setAchado(null); setErro(null); }} placeholder='d123456' autoFocus autoComplete='off' />
					<Button type='submit' variant='secondary' disabled={ocupado || !login.trim()}>
						{ocupado && !achado ? <Loader2 className='animate-spin' /> : <Search />} Buscar
					</Button>
				</div>
			</form>
			{achado && (
				<form onSubmit={criar} className='grid min-w-0 gap-4'>
					<div className='rounded-lg bg-muted/60 px-3 py-2 text-sm'>
						<p className='font-medium'>{achado.nome}</p>
						<p className='text-muted-foreground'>{achado.email}</p>
					</div>
					<CamposAcesso {...{ permissao, setPermissao, atua, setAtua, unidade, setUnidade, unidades, podeDev }} />
					<Erro texto={erro} />
					<DialogFooter>
						<Button type='button' variant='ghost' onClick={onFechar}>Cancelar</Button>
						<Button type='submit' disabled={ocupado}>{ocupado ? 'Cadastrando...' : 'Cadastrar'}</Button>
					</DialogFooter>
				</form>
			)}
			{!achado && <Erro texto={erro} />}
		</div>
	);
}
