'use client';

import { useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { CalendarClock, ChevronDown, CircleAlert, CircleCheck, CirclePause, History, Loader2, Play } from 'lucide-react';
import { toast } from 'sonner';
import {
	AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
	AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { SectionCard } from '@/components/page-shell';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { dataHora, nomeCurto } from '@/lib/chamado';
import * as rotinaServices from '@/shared/services/rotina.services';
import type { IRotina } from '@/shared/services/rotina.services';

const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;
const duracao = (ms: number) => (ms < 1000 ? `${ms} ms` : `${(ms / 1000).toFixed(1).replace('.', ',')} s`);

export function ListaRotinas({ rotinas }: { rotinas: IRotina[] }) {
	return (
		<div className='grid gap-6'>
			<p className='max-w-3xl text-sm text-muted-foreground'>
				Rotinas que o servidor roda sozinho todo dia. Aqui dá para ver o que cada uma faria agora e rodá-la fora do horário.
				Toda execução, agendada ou manual, fica registrada.
			</p>
			{rotinas.map((r) => <CartaoRotina key={r.id} rotina={r} />)}
		</div>
	);
}

function CartaoRotina({ rotina }: { rotina: IRotina }) {
	const router = useRouter();
	const [rodando, startTransition] = useTransition();
	const [verPrevia, setVerPrevia] = useState(false);
	const { previa } = rotina;

	const rodar = () =>
		startTransition(async () => {
			const r = await rotinaServices.executar(rotina.id);
			if (!r.ok) {
				toast.error(r.error);
				return;
			}
			toast.success(r.data.total ? `${plural(r.data.total, 'chamado encerrado', 'chamados encerrados')} em ${duracao(r.data.duracaoMs)}.` : 'Rotina executada: nada para encerrar.');
			router.refresh();
		});

	return (
		<SectionCard
			icon={CalendarClock}
			title={rotina.nome}
			actions={
				<AlertDialog>
					<AlertDialogTrigger asChild>
						<Button disabled={rodando}>
							{rodando ? <Loader2 className='animate-spin' /> : <Play />} {rodando ? 'Rodando…' : 'Rodar agora'}
						</Button>
					</AlertDialogTrigger>
					<AlertDialogContent>
						<AlertDialogHeader>
							<AlertDialogTitle>Rodar “{rotina.nome}” agora?</AlertDialogTitle>
							<AlertDialogDescription>
								{previa.total
									? `${plural(previa.total, 'chamado será concluído', 'chamados serão concluídos')} sem avaliação. Não dá para desfazer pela tela.`
									: 'Neste momento não há chamados para encerrar; a execução só fica registrada.'}
							</AlertDialogDescription>
						</AlertDialogHeader>
						<AlertDialogFooter>
							<AlertDialogCancel>Cancelar</AlertDialogCancel>
							<AlertDialogAction onClick={rodar}>Rodar agora</AlertDialogAction>
						</AlertDialogFooter>
					</AlertDialogContent>
				</AlertDialog>
			}
		>
			<div className='grid gap-5'>
				<p className='text-sm'>{rotina.descricao}</p>

				<div className='flex flex-wrap items-center gap-2 text-sm'>
					{rotina.agendada ? (
						<Badge variant='outline' className='gap-1 border-emerald-500/40 text-emerald-700 dark:text-emerald-300'>
							<CircleCheck className='size-3.5' /> Agendada · {rotina.horario}
						</Badge>
					) : (
						<Badge variant='outline' className='gap-1 text-muted-foreground'>
							<CirclePause className='size-3.5' /> Agendamento desligado neste servidor
						</Badge>
					)}
					{rotina.proxima && <span className='text-muted-foreground'>Próxima: {dataHora(rotina.proxima)}</span>}
					{!rotina.agendada && (
						<span className='text-muted-foreground'>
							Para ligar: <code className='rounded bg-muted px-1 py-0.5 text-xs'>{rotina.variavel}=on</code> no .env e reiniciar.
						</span>
					)}
				</div>

				<Collapsible open={verPrevia && previa.total > 0} onOpenChange={setVerPrevia} className='rounded-lg border'>
					<CollapsibleTrigger asChild>
						<button type='button' className='flex w-full items-center justify-between gap-3 px-4 py-3 text-left text-sm' disabled={!previa.total}>
							<span>
								<span className='font-medium'>Se rodar agora:</span>{' '}
								{previa.total ? plural(previa.total, 'chamado seria encerrado', 'chamados seriam encerrados') : 'nenhum chamado para encerrar.'}
							</span>
							{previa.total > 0 && <ChevronDown className={`size-4 shrink-0 transition-transform ${verPrevia ? 'rotate-180' : ''}`} />}
						</button>
					</CollapsibleTrigger>
					<CollapsibleContent>
						<div className='max-h-96 overflow-auto border-t'>
							<Table>
								<TableHeader>
									<TableRow>
										<TableHead>Chamado</TableHead>
										<TableHead>Solicitante</TableHead>
										<TableHead>Unidade</TableHead>
										<TableHead>Aberto em</TableHead>
										<TableHead>Serviço finalizado em</TableHead>
									</TableRow>
								</TableHeader>
								<TableBody>
									{previa.itens.map((o) => (
										<TableRow key={o.id}>
											<TableCell><Link className='font-medium text-primary hover:underline' href={`/chamados/detalhes/${o.id}`}>{o.id}</Link></TableCell>
											<TableCell>{nomeCurto(o.solicitante)}</TableCell>
											<TableCell>{o.unidade ?? '—'}</TableCell>
											<TableCell>{dataHora(o.aberto)}</TableCell>
											<TableCell>{dataHora(o.finalizado)}</TableCell>
										</TableRow>
									))}
								</TableBody>
							</Table>
							{previa.total > previa.itens.length && (
								<p className='border-t px-4 py-2 text-xs text-muted-foreground'>Mostrando os {previa.itens.length} mais antigos de {previa.total}.</p>
							)}
						</div>
					</CollapsibleContent>
				</Collapsible>

				<div>
					<h3 className='mb-2 flex items-center gap-1.5 text-sm font-semibold'><History className='size-4' /> Últimas execuções</h3>
					{rotina.execucoes.length === 0 ? (
						<p className='text-sm text-muted-foreground'>Nenhuma execução registrada ainda.</p>
					) : (
						<div className='overflow-x-auto rounded-lg border'>
							<Table>
								<TableHeader>
									<TableRow>
										<TableHead>Quando</TableHead>
										<TableHead>Origem</TableHead>
										<TableHead>Resultado</TableHead>
										<TableHead className='text-right'>Duração</TableHead>
									</TableRow>
								</TableHeader>
								<TableBody>
									{rotina.execucoes.map((e, i) => (
										<TableRow key={i}>
											<TableCell className='whitespace-nowrap'>{dataHora(e.quando)}</TableCell>
											<TableCell>{e.origem === 'manual' ? `Manual · ${nomeCurto(e.usuario)}` : 'Agendada'}</TableCell>
											<TableCell>
												{e.erro ? (
													<span className='flex items-center gap-1 text-destructive'><CircleAlert className='size-4' /> {e.erro}</span>
												) : e.total ? (
													<span title={e.ids.join(', ')}>{plural(e.total, 'chamado encerrado', 'chamados encerrados')}</span>
												) : (
													<span className='text-muted-foreground'>Nada para encerrar</span>
												)}
											</TableCell>
											<TableCell className='text-right tabular-nums'>{duracao(e.duracaoMs)}</TableCell>
										</TableRow>
									))}
								</TableBody>
							</Table>
						</div>
					)}
				</div>
			</div>
		</SectionCard>
	);
}
