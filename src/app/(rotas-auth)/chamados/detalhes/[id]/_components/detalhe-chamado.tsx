'use client';

import { useState, useTransition, type ReactNode } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { Building2, CalendarClock, Phone, Tag, User, UserPlus, UserRound } from 'lucide-react';
import { Ajuda } from '@/components/ajuda';
import { AnexosChamado } from '@/components/chamado/anexos-chamado';
import { ConversaChamado } from '@/components/chamado/conversa-chamado';
import { DialogoAtribuir, type TecnicoOpcao } from '@/components/chamado/dialogo-atribuir';
import { IconeCatalogo } from '@/components/icone-catalogo';
import { Selo } from '@/components/selo';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { AJUDA } from '@/lib/ajuda';
import { rotuloAndar } from '@/lib/andar';
import { PRIORIDADES, dataHora, tomDoTipo } from '@/lib/chamado';
import { FRENTES } from '@/lib/frente';
import * as ordemServices from '@/shared/services/ordem.services';
import type { IOrdem } from '@/shared/services/ordem.services';
import { Atendimento, Avaliacao } from './atendimento';
import { Historico } from './historico';

export interface UsuarioDetalhe { id: string; permissao: string; tecnico: boolean }

export function DetalheChamado({ ordem, usuario, tecnicos, tipos }: {
	ordem: IOrdem;
	usuario: UsuarioDetalhe;
	tecnicos: TecnicoOpcao[];
	tipos: { id: string; nome: string }[];
}) {
	const [atribuindo, setAtribuindo] = useState(false);
	const equipe = usuario.permissao !== 'USR';
	const admin = usuario.permissao === 'ADM' || usuario.permissao === 'DEV';
	const atual = ordem.servicos[0];
	const emAtendimento = atual && (atual.status === 1 || atual.status === 5);
	const aguardandoAvaliacao = atual?.status === 2;

	return (
		<div className='grid grid-cols-1 items-start gap-4 xl:grid-cols-[minmax(0,1fr)_25rem]'>
			<div className='flex min-w-0 flex-col gap-4'>
				<Pedido ordem={ordem} equipe={equipe} tipos={tipos} />

				{ordem.status === 1 && (admin || usuario.tecnico) && (
					<Card className='flex-row flex-wrap items-center justify-between gap-3 border-dashed px-5 py-4'>
						<div>
							<p className='font-medium'>Aguardando atendimento</p>
							<p className='text-sm text-muted-foreground'>{admin ? 'Escolha o técnico responsável e a prioridade.' : 'Assuma o chamado para iniciar o atendimento.'}</p>
						</div>
						<Button onClick={() => setAtribuindo(true)}>
							<UserPlus /> {admin ? 'Atribuir técnico' : 'Assumir chamado'}
						</Button>
					</Card>
				)}

				{emAtendimento && <Atendimento key={atual.id} ordem={ordem} servico={atual} usuario={usuario} tecnicos={tecnicos} />}
				{aguardandoAvaliacao && <Avaliacao key={atual.id} ordem={ordem} servico={atual} usuario={usuario} />}

				<Historico ordem={ordem} mostrarTrocas={equipe} />
			</div>

			<aside className='grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,1fr)_20rem] xl:sticky xl:top-4 xl:grid-cols-1'>
				<ConversaChamado ordemId={ordem.id} usuarioId={usuario.id} />
				<AnexosChamado ordemId={ordem.id} podeEnviar={ordem.status !== 4} podeRemover={admin} />
			</aside>

			<DialogoAtribuir
				ordem={atribuindo ? { id: ordem.id, prioridade: ordem.prioridade } : null}
				tecnicos={tecnicos}
				atribui={admin}
				onFechar={() => setAtribuindo(false)}
				aposIniciar='atualizar'
			/>
		</div>
	);
}

function Info({ icone, rotulo, children }: { icone: ReactNode; rotulo: string; children: ReactNode }) {
	return (
		<div className='flex gap-2.5'>
			<span className='mt-0.5 text-muted-foreground'>{icone}</span>
			<div className='min-w-0'>
				<dt className='text-xs text-muted-foreground'>{rotulo}</dt>
				<dd className='text-sm'>{children}</dd>
			</div>
		</div>
	);
}

function Pedido({ ordem, equipe, tipos }: { ordem: IOrdem; equipe: boolean; tipos: { id: string; nome: string }[] }) {
	const caminho = [ordem.categoria?.nome, ordem.subcategoria?.nome, ordem.solicitacao?.nome].filter(Boolean).join(' › ');
	return (
		<Card className='gap-4 px-5 py-5'>
			<div className='flex flex-wrap items-start gap-3'>
				<div className='grid size-10 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary'>
					<IconeCatalogo nome={ordem.categoria?.icone} className='size-5' />
				</div>
				<div className='min-w-0 flex-1'>
					<div className='flex items-center gap-1 text-xs text-muted-foreground'>
						Pedido <Ajuda {...AJUDA.chamado.classificacao} />
					</div>
					{caminho ? (
						<p className='font-semibold'>{caminho}</p>
					) : ordem.tipoChamado ? (
						<Selo tom={tomDoTipo(ordem.tipoChamado.cor)} className='mt-0.5'>{ordem.tipoChamado.nome}</Selo>
					) : (
						<p className='font-semibold text-muted-foreground'>Sem classificação</p>
					)}
					<div className='mt-1 flex flex-wrap items-center gap-1.5 text-xs'>
						{caminho && ordem.tipoChamado && <span className='text-muted-foreground'>Tipo antigo: {ordem.tipoChamado.nome}</span>}
						{ordem.fora_catalogo && equipe && <Selo tom='neutro'>Fora do catálogo</Selo>}
						{ordem.classificacaoPendente &&
							(equipe ? (
								<Link href={`/reclassificacao?busca=${ordem.id}`}><Selo tom='ambar' className='hover:underline'>Classificar no catálogo</Selo></Link>
							) : (
								<Selo tom='ambar'>Aguardando classificação</Selo>
							))}
					</div>
				</div>
			</div>

			<p className='whitespace-pre-wrap rounded-lg bg-muted/50 px-4 py-3 text-sm leading-relaxed'>{ordem.observacoes || 'Sem descrição.'}</p>

			<dl className='grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-2 lg:grid-cols-3'>
				<Info icone={<Building2 className='size-4' />} rotulo='Local'>
					<span className='font-medium' title={ordem.unidade?.nome}>{ordem.unidade?.sigla}</span> · {rotuloAndar(ordem.andar)} · {ordem.sala || 'sala não informada'}
				</Info>
				<Info icone={<User className='size-4' />} rotulo='Solicitante'>
					{ordem.solicitante?.nome ?? '—'}
					{ordem.abertoPor && <span className='block text-xs text-muted-foreground'>aberto por {ordem.abertoPor.nome}</span>}
				</Info>
				<Info icone={<CalendarClock className='size-4' />} rotulo='Aberto em'>{dataHora(ordem.data_solicitacao)}</Info>
				{ordem.tratar_com && <Info icone={<UserRound className='size-4' />} rotulo='Tratar com'>{ordem.tratar_com}</Info>}
				{ordem.telefone && <Info icone={<Phone className='size-4' />} rotulo='Telefone'>{ordem.telefone}</Info>}
				{ordem.frente && <Info icone={<Tag className='size-4' />} rotulo='Frente'>{FRENTES[ordem.frente].nome}</Info>}
			</dl>

			{equipe && ordem.status < 3 && <Gestao ordem={ordem} tipos={tipos} />}
		</Card>
	);
}

/** Prioridade (e o tipo, nos chamados antigos) — só a equipe, enquanto o chamado está aberto. */
function Gestao({ ordem, tipos }: { ordem: IOrdem; tipos: { id: string; nome: string }[] }) {
	const router = useRouter();
	const [salvando, iniciar] = useTransition();
	const [prioridade, setPrioridade] = useState(String(ordem.prioridade));
	const [tipo, setTipo] = useState(ordem.tipo_id ?? '');
	const mudou = prioridade !== String(ordem.prioridade) || tipo !== (ordem.tipo_id ?? '');

	const salvar = () =>
		iniciar(async () => {
			const r = await ordemServices.atualizar(ordem.id, { prioridade: Number(prioridade), ...(ordem.tipo_id ? { tipo_id: tipo } : {}) });
			if (!r.ok) return void toast.error(r.error);
			toast.success('Chamado atualizado');
			router.refresh();
		});

	return (
		<div className='flex flex-wrap items-end gap-3 border-t pt-4'>
			<div className='grid gap-1.5'>
				<Label htmlFor='ch-prioridade' className='text-xs text-muted-foreground'>Prioridade</Label>
				<Select value={prioridade} onValueChange={setPrioridade}>
					<SelectTrigger id='ch-prioridade' className='w-40'><SelectValue /></SelectTrigger>
					<SelectContent>
						{Object.entries(PRIORIDADES).map(([k, p]) => (
							<SelectItem key={k} value={k}>{p.rotulo}</SelectItem>
						))}
					</SelectContent>
				</Select>
			</div>
			{ordem.tipo_id && tipos.length > 0 && (
				<div className='grid gap-1.5'>
					<Label htmlFor='ch-tipo' className='text-xs text-muted-foreground'>Tipo antigo</Label>
					<Select value={tipo} onValueChange={setTipo}>
						<SelectTrigger id='ch-tipo' className='w-48'><SelectValue /></SelectTrigger>
						<SelectContent>
							{tipos.map((t) => (
								<SelectItem key={t.id} value={t.id}>{t.nome}</SelectItem>
							))}
						</SelectContent>
					</Select>
				</div>
			)}
			<Button variant='outline' onClick={salvar} disabled={!mudou || salvando}>
				{salvando ? 'Salvando...' : 'Salvar'}
			</Button>
		</div>
	);
}
