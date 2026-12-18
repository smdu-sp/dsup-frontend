'use client';

import { useState, useTransition, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { CheckCheck, Package, Pause, Pencil, Play, Plus, ThumbsDown, ThumbsUp, Trash2, X } from 'lucide-react';
import { Ajuda } from '@/components/ajuda';
import type { TecnicoOpcao } from '@/components/chamado/dialogo-atribuir';
import { Confirmar, type PedidoConfirmacao } from '@/components/confirmar';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { AJUDA } from '@/lib/ajuda';
import { dataHora, MESES_SEM_AVALIACAO } from '@/lib/chamado';
import { cn } from '@/lib/utils';
import type { IOrdem } from '@/shared/services/ordem.services';
import * as servicoServices from '@/shared/services/servico.services';
import type { IServico } from '@/shared/services/servico.services';
import type { Resultado } from '@/shared/lib/resultado';
import type { UsuarioDetalhe } from './detalhe-chamado';

const MEDIDAS: Record<string, string> = { un: 'unidade(s)', m: 'metro(s)', kg: 'kg' };

/** Executa uma action, mostra a mensagem de erro do servidor ou a de sucesso e recarrega. */
function useAcao() {
	const router = useRouter();
	const [ocupado, iniciar] = useTransition();
	const executar = (acao: () => Promise<Resultado<unknown>>, sucesso: string, depois?: () => void) =>
		iniciar(async () => {
			const r = await acao();
			if (!r.ok) return void toast.error(r.error);
			toast.success(sucesso);
			depois?.();
			router.refresh();
		});
	return { ocupado, executar };
}

export function Atendimento({ ordem, servico, usuario, tecnicos }: { ordem: IOrdem; servico: IServico; usuario: UsuarioDetalhe; tecnicos: TecnicoOpcao[] }) {
	const { ocupado, executar } = useAcao();
	const admin = usuario.permissao === 'ADM' || usuario.permissao === 'DEV';
	const dono = servico.tecnico_id === usuario.id;
	const pausado = servico.status === 5 || !!ordem.suspensaoAtiva;
	const pausaAtiva = servico.suspensoes?.find((s) => s.status);
	const emAndamento = servico.status === 1 || servico.status === 5;
	// ADM/DEV pode finalizar (e registrar o que foi feito) em nome do técnico, mesmo pausado.
	const emNome = admin && !dono && emAndamento;
	const podeEditar = (dono && servico.status === 1) || emNome;
	const podeMateriais = usuario.tecnico || admin;
	const [descricao, setDescricao] = useState(servico.descricao ?? '');
	const [trocando, setTrocando] = useState(false);
	const [novoTecnico, setNovoTecnico] = useState('');
	const [dialogo, setDialogo] = useState<'material' | 'pausa' | null>(null);
	const [confirmacao, setConfirmacao] = useState<PedidoConfirmacao | null>(null);

	const salvarDescricao = () =>
		executar(() => servicoServices.atualizar(servico.id, { descricao }), 'Descrição salva');

	const tecnicoNome = servico.tecnico?.nome ?? 'o técnico';
	const finalizar = () =>
		setConfirmacao({
			titulo: emNome ? `Finalizar em nome de ${tecnicoNome}` : 'Finalizar serviço',
			descricao: emNome
				? `O serviço fica registrado como finalizado por você em nome de ${tecnicoNome}.${pausado ? ' A pausa em andamento será encerrada agora.' : ''} O solicitante será avisado para avaliar se o problema foi resolvido. Depois disso não dá mais para mudar a descrição nem os materiais.`
				: 'O solicitante será avisado para avaliar se o problema foi resolvido. Depois disso não dá mais para mudar a descrição nem os materiais.',
			acao: 'Finalizar',
			confirmar: () =>
				executar(
					async () => {
						// Salva a descrição pendente antes de finalizar.
						if (descricao !== (servico.descricao ?? '')) {
							const salvo = await servicoServices.atualizar(servico.id, { descricao });
							if (!salvo.ok) return { ok: false, error: `A descrição não foi salva: ${salvo.error}` };
						}
						return servicoServices.finalizarServico(servico.id);
					},
					'Serviço finalizado',
				),
		});

	const trocarTecnico = () =>
		executar(
			() => servicoServices.alterarTecnico(servico.id, { tecnico_id: novoTecnico }),
			'Técnico alterado',
			() => setTrocando(false),
		);

	return (
		<Card className='gap-4 px-5 py-5'>
			<div className='flex flex-wrap items-center gap-2'>
				<h2 className='font-semibold'>Atendimento</h2>
				<Ajuda {...AJUDA.chamados.atendimento} />
				<span className='text-sm text-muted-foreground'>desde {dataHora(servico.data_inicio)}</span>
			</div>

			{/* Técnico responsável */}
			<div className='flex flex-wrap items-center gap-2 text-sm'>
				<span className='text-muted-foreground'>Técnico:</span>
				{trocando ? (
					<>
						<Select value={novoTecnico} onValueChange={setNovoTecnico}>
							<SelectTrigger className='w-full sm:w-64' aria-label='Novo técnico'><SelectValue placeholder='Escolha o técnico' /></SelectTrigger>
							<SelectContent>
								{tecnicos.filter((t) => t.id !== servico.tecnico_id).map((t) => (
									<SelectItem key={t.id} value={t.id}>{t.nome}</SelectItem>
								))}
							</SelectContent>
						</Select>
						<Button size='sm' onClick={trocarTecnico} disabled={!novoTecnico || ocupado}>Trocar</Button>
						<Button size='sm' variant='ghost' onClick={() => setTrocando(false)}><X /> Cancelar</Button>
					</>
				) : (
					<>
						<span className='font-medium'>{servico.tecnico?.nome ?? '—'}</span>
						{admin && (
							<Button size='sm' variant='ghost' className='h-7' onClick={() => { setNovoTecnico(''); setTrocando(true); }}>
								<Pencil /> Trocar
							</Button>
						)}
					</>
				)}
			</div>

			{pausado && (
				<div className='flex flex-wrap items-center gap-3 rounded-lg border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm'>
					<Pause className='size-4 text-amber-700 dark:text-amber-300' />
					<div className='min-w-0 flex-1'>
						<p className='font-medium'>Serviço pausado{pausaAtiva ? ` desde ${dataHora(pausaAtiva.inicio)}` : ''}</p>
						{pausaAtiva?.motivo && <p className='text-muted-foreground'>{pausaAtiva.motivo}</p>}
					</div>
					{usuario.tecnico && (
						<Button
							size='sm'
							onClick={() => executar(() => servicoServices.retomarServico(servico.id), 'Serviço retomado')}
							disabled={ocupado}>
							<Play /> Retomar
						</Button>
					)}
				</div>
			)}

			{/* O que foi feito */}
			<div className='grid gap-2'>
				<Label htmlFor='at-descricao'>O que foi feito</Label>
				{podeEditar ? (
					<>
						<Textarea
							id='at-descricao'
							rows={4}
							value={descricao}
							onChange={(e) => setDescricao(e.target.value)}
							placeholder='Descreva o serviço realizado: o diagnóstico, o que foi trocado ou ajustado…'
						/>
						{descricao !== (servico.descricao ?? '') && (
							<div>
								<Button size='sm' variant='outline' onClick={salvarDescricao} disabled={ocupado}>Salvar descrição</Button>
							</div>
						)}
					</>
				) : (
					<p className={cn('whitespace-pre-wrap rounded-lg bg-muted/50 px-3 py-2 text-sm', !servico.descricao && 'text-muted-foreground')}>
						{servico.descricao || 'Nada registrado ainda.'}
					</p>
				)}
			</div>

			{/* Materiais */}
			<div className='grid gap-2'>
				<div className='flex items-center justify-between gap-2'>
					<span className='text-sm font-medium'>Materiais usados</span>
					{podeMateriais && !pausado && (
						<Button size='sm' variant='ghost' onClick={() => setDialogo('material')}>
							<Plus /> Adicionar
						</Button>
					)}
				</div>
				{servico.materiais?.length ? (
					<ul className='divide-y rounded-lg border'>
						{servico.materiais.map((m) => (
							<li key={m.id} className='flex items-center gap-2 px-3 py-2 text-sm'>
								<Package className='size-4 text-muted-foreground' />
								<span className='flex-1'>{m.nome}</span>
								<span className='tabular-nums text-muted-foreground'>{m.quantidade} {m.medida}</span>
								{podeMateriais && (
									<Button
										size='icon'
										variant='ghost'
										className='size-7 hover:text-destructive'
										aria-label={`Remover ${m.nome}`}
										onClick={() => executar(() => servicoServices.removerMaterial(m.id), 'Material removido')}>
										<Trash2 />
									</Button>
								)}
							</li>
						))}
					</ul>
				) : (
					<p className='text-sm text-muted-foreground'>Nenhum material registrado.</p>
				)}
			</div>

			{(usuario.tecnico || dono || emNome) && (
				<div className='flex flex-wrap justify-end gap-2 border-t pt-4'>
					{usuario.tecnico && !pausado && (
						<Button variant='outline' onClick={() => setDialogo('pausa')}>
							<Pause /> Pausar
						</Button>
					)}
					{dono && servico.status === 1 && (
						<Button onClick={finalizar} disabled={ocupado}>
							<CheckCheck /> Finalizar serviço
						</Button>
					)}
					{emNome && (
						<Button onClick={finalizar} disabled={ocupado}>
							<CheckCheck /> Finalizar em nome do técnico
						</Button>
					)}
				</div>
			)}

			<Dialog open={!!dialogo} onOpenChange={(a) => !a && setDialogo(null)}>
				<DialogContent className='sm:max-w-md'>
					{dialogo === 'material' && <FormMaterial servicoId={servico.id} onFechar={() => setDialogo(null)} />}
					{dialogo === 'pausa' && <FormPausa servicoId={servico.id} onFechar={() => setDialogo(null)} />}
				</DialogContent>
			</Dialog>
			<Confirmar pedido={confirmacao} onFechar={() => setConfirmacao(null)} />
		</Card>
	);
}

function FormMaterial({ servicoId, onFechar }: { servicoId: string; onFechar: () => void }) {
	const { ocupado, executar } = useAcao();
	const [nome, setNome] = useState('');
	const [quantidade, setQuantidade] = useState('1');
	const [medida, setMedida] = useState('un');
	const enviar = (e: FormEvent) => {
		e.preventDefault();
		const q = Number(quantidade.replace(',', '.'));
		if (!nome.trim() || !(q > 0)) return void toast.error('Informe o material e uma quantidade maior que zero.');
		executar(() => servicoServices.adicionarMaterial(servicoId, { nome: nome.trim(), quantidade: q, medida }), 'Material adicionado', onFechar);
	};
	return (
		<form onSubmit={enviar} className='grid gap-4'>
			<DialogHeader>
				<DialogTitle>Adicionar material</DialogTitle>
				<DialogDescription>O que foi usado neste serviço. Entra no relatório de materiais.</DialogDescription>
			</DialogHeader>
			<div className='grid gap-2'>
				<Label htmlFor='mat-nome'>Material</Label>
				<Input id='mat-nome' value={nome} onChange={(e) => setNome(e.target.value)} placeholder='Ex.: lâmpada LED tubular 18W' autoFocus required />
			</div>
			<div className='grid grid-cols-[1fr_10rem] gap-3'>
				<div className='grid gap-2'>
					<Label htmlFor='mat-qtd'>Quantidade</Label>
					<Input id='mat-qtd' inputMode='decimal' value={quantidade} onChange={(e) => setQuantidade(e.target.value)} required />
				</div>
				<div className='grid gap-2'>
					<Label htmlFor='mat-medida'>Medida</Label>
					<Select value={medida} onValueChange={setMedida}>
						<SelectTrigger id='mat-medida'><SelectValue /></SelectTrigger>
						<SelectContent>
							{Object.entries(MEDIDAS).map(([k, r]) => (
								<SelectItem key={k} value={k}>{r}</SelectItem>
							))}
						</SelectContent>
					</Select>
				</div>
			</div>
			<DialogFooter>
				<Button type='button' variant='ghost' onClick={onFechar}>Cancelar</Button>
				<Button type='submit' disabled={ocupado}>Adicionar</Button>
			</DialogFooter>
		</form>
	);
}

function FormPausa({ servicoId, onFechar }: { servicoId: string; onFechar: () => void }) {
	const { ocupado, executar } = useAcao();
	const [motivo, setMotivo] = useState('');
	const enviar = (e: FormEvent) => {
		e.preventDefault();
		const m = motivo.trim();
		if (!m) return;
		executar(() => servicoServices.adicionarSuspensao(servicoId, { motivo: m }), 'Serviço pausado', onFechar);
	};
	return (
		<form onSubmit={enviar} className='grid gap-4'>
			<DialogHeader>
				<DialogTitle>Pausar serviço</DialogTitle>
				<DialogDescription>O tempo pausado aparece separado nos indicadores. Diga o motivo: falta de material, depende de terceiros, aguardando o local liberar…</DialogDescription>
			</DialogHeader>
			<div className='grid gap-2'>
				<Label htmlFor='pausa-motivo'>Motivo</Label>
				<Textarea id='pausa-motivo' rows={3} value={motivo} onChange={(e) => setMotivo(e.target.value)} autoFocus required />
			</div>
			<DialogFooter>
				<Button type='button' variant='ghost' onClick={onFechar}>Cancelar</Button>
				<Button type='submit' disabled={ocupado || !motivo.trim()}>Pausar</Button>
			</DialogFooter>
		</form>
	);
}

export function Avaliacao({ ordem, servico, usuario }: { ordem: IOrdem; servico: IServico; usuario: UsuarioDetalhe }) {
	const { ocupado, executar } = useAcao();
	const [resolvido, setResolvido] = useState<boolean | null>(null);
	const [observacao, setObservacao] = useState('');
	// Mesma regra de antes: avalia o solicitante (ou qualquer usuário comum da unidade).
	const podeAvaliar = usuario.permissao === 'USR' || usuario.id === ordem.solicitante_id;

	if (!podeAvaliar)
		return (
			<Card className='flex-row items-center gap-3 px-5 py-4 text-sm'>
				<CheckCheck className='size-5 text-muted-foreground' />
				<p>
					<span className='font-medium'>Serviço finalizado por {servico.finalizadoPor ? <>{servico.finalizadoPor.nome} em nome de {servico.tecnico?.nome ?? 'o técnico'}</> : servico.tecnico?.nome ?? 'o técnico'}</span>
					<span className='text-muted-foreground'> em {dataHora(servico.data_fim)}. Aguardando o solicitante avaliar.</span>
				</p>
			</Card>
		);

	const avaliar = () =>
		executar(
			() => servicoServices.avaliarServico(servico.id, { status: resolvido ? 3 : 4, observacao: observacao.trim() }),
			resolvido ? 'Obrigado! Chamado concluído.' : 'Avaliação enviada. O chamado voltou para a equipe.',
		);

	return (
		<Card className='gap-4 border-amber-500/40 px-5 py-5'>
			<div>
				<div className='flex items-center gap-1'>
					<h2 className='font-semibold'>O problema foi resolvido?</h2>
					<Ajuda {...AJUDA.chamados.avaliacao} />
				</div>
				<p className='text-sm text-muted-foreground'>
					{servico.finalizadoPor ? `${servico.finalizadoPor.nome}, em nome de ${servico.tecnico?.nome ?? 'o técnico'},` : servico.tecnico?.nome ?? 'O técnico'} finalizou o serviço em {dataHora(servico.data_fim)}. Sem avaliação em {MESES_SEM_AVALIACAO} meses, o chamado é concluído automaticamente.
				</p>
			</div>
			{servico.descricao && <p className='whitespace-pre-wrap rounded-lg bg-muted/50 px-3 py-2 text-sm'>{servico.descricao}</p>}
			<div className='grid grid-cols-2 gap-3'>
				<Button type='button' variant={resolvido === true ? 'default' : 'outline'} onClick={() => setResolvido(true)} aria-pressed={resolvido === true}>
					<ThumbsUp /> Sim, resolvido
				</Button>
				<Button type='button' variant={resolvido === false ? 'destructive' : 'outline'} onClick={() => setResolvido(false)} aria-pressed={resolvido === false}>
					<ThumbsDown /> Não foi resolvido
				</Button>
			</div>
			{resolvido !== null && (
				<div className='grid gap-2'>
					<Label htmlFor='av-obs'>{resolvido ? 'Comentário (opcional)' : 'O que ainda não está certo?'}</Label>
					<Textarea
						id='av-obs'
						rows={3}
						value={observacao}
						onChange={(e) => setObservacao(e.target.value)}
						placeholder={resolvido ? 'Elogios, sugestões…' : 'Descreva o que continua com problema.'}
					/>
					<div className='flex justify-end'>
						<Button onClick={avaliar} disabled={ocupado || (resolvido === false && !observacao.trim())}>Enviar avaliação</Button>
					</div>
				</div>
			)}
		</Card>
	);
}
