'use client';

import { useMemo, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowRight, CircleCheckBig, Loader2, WandSparkles } from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
	AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
	AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { SectionCard } from '@/components/page-shell';
import { rotuloAndar } from '@/lib/andar';
import { padronizaNomeSala, separaSalas } from '@/lib/sala-padrao';
import { cn } from '@/lib/utils';
import * as salasServices from '@/shared/services/sala.services';
import type { IPropostaPadronizacao, MotivoPadronizacao } from '@/shared/services/sala.services';

const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;

const MOTIVOS: Record<MotivoPadronizacao, string> = {
	varias: 'Mais de uma sala no nome',
	repetida: 'Repetida',
	andar: 'Andar pelo número',
	nome: 'Nome fora do padrão',
	texto: 'Local escrito diferente nos chamados',
};

type Filtro = 'todas' | MotivoPadronizacao;

/** Numa proposta "varias", o campo traz as salas separadas por vírgula. */
const partesDe = (nome: string) => separaSalas(nome) ?? nome.split(',').map(padronizaNomeSala).filter(Boolean);

interface Escolha { marcada: boolean; andar: string; nome: string }

const idDe = (p: IPropostaPadronizacao) => p.salas.map((s) => s.id).sort().join('|');

export function Padronizacao({ propostas, andares }: { propostas: IPropostaPadronizacao[]; andares: number[] }) {
	const router = useRouter();
	const [pendente, iniciar] = useTransition();
	const [progresso, setProgresso] = useState<{ feitas: number; total: number } | null>(null);
	const [filtro, setFiltro] = useState<Filtro>('todas');
	const [confirmar, setConfirmar] = useState(false);
	const [escolhas, setEscolhas] = useState<Record<string, Escolha>>(() =>
		Object.fromEntries(propostas.map((p) => [idDe(p), { marcada: true, andar: String(p.andar), nome: p.nome }])),
	);
	const escolha = (p: IPropostaPadronizacao) => escolhas[idDe(p)] ?? { marcada: true, andar: String(p.andar), nome: p.nome };
	const muda = (p: IPropostaPadronizacao, parcial: Partial<Escolha>) => setEscolhas((e) => ({ ...e, [idDe(p)]: { ...escolha(p), ...parcial } }));

	const contagem = useMemo(() => {
		const c: Record<Filtro, number> = { todas: propostas.length, varias: 0, repetida: 0, andar: 0, nome: 0, texto: 0 };
		for (const p of propostas) for (const m of p.motivos) c[m]++;
		return c;
	}, [propostas]);
	const visiveis = propostas.filter((p) => filtro === 'todas' || p.motivos.includes(filtro));
	const marcadas = propostas.filter((p) => escolha(p).marcada && escolha(p).nome.trim());
	const resumo = {
		unidas: marcadas.reduce((t, p) => t + p.salas.length - 1, 0),
		separadas: marcadas.filter((p) => p.motivos.includes('varias')).length,
		chamados: marcadas.reduce((t, p) => t + p.salas.reduce((s, x) => s + x.totalChamados, 0), 0),
	};

	function marcarVisiveis(marcada: boolean) {
		setEscolhas((e) => {
			const novo = { ...e };
			for (const p of visiveis) novo[idDe(p)] = { ...escolha(p), marcada };
			return novo;
		});
	}

	function aplicar() {
		setConfirmar(false);
		iniciar(async () => {
			const fila = [...marcadas];
			const erros: string[] = [];
			let unidas = 0;
			let separadas = 0;
			let chamados = 0;
			setProgresso({ feitas: 0, total: fila.length });
			for (const [i, p] of fila.entries()) {
				const e = escolha(p);
				// Uma transação por proposta: um erro não desfaz as outras.
				const r = p.motivos.includes('varias')
					? await salasServices.separar({ salaId: p.salas[0].id, andar: Number(e.andar), nomes: partesDe(e.nome) })
					: await salasServices.unificar({ salaIds: p.salas.map((s) => s.id), andar: Number(e.andar), nome: e.nome });
				if (r.ok) {
					if ('salasUnidas' in r.data) unidas += r.data.salasUnidas;
					else separadas++;
					chamados += r.data.chamadosAtualizados;
				} else erros.push(`${p.motivos.includes('varias') ? partesDe(e.nome).join(', ') : padronizaNomeSala(e.nome)} (${rotuloAndar(Number(e.andar))}): ${r.error}`);
				setProgresso({ feitas: i + 1, total: fila.length });
			}
			setProgresso(null);
			const feitas = fila.length - erros.length;
			if (feitas) {
				const partes = [
					separadas && plural(separadas, 'sala separada', 'salas separadas'),
					unidas && plural(unidas, 'sala unida', 'salas unidas'),
					plural(chamados, 'chamado atualizado', 'chamados atualizados'),
				].filter(Boolean);
				toast.success(`${plural(feitas, 'proposta aplicada', 'propostas aplicadas')}: ${partes.join(', ')}.`);
			}
			if (erros.length) toast.error(`Não foi possível aplicar ${plural(erros.length, 'proposta', 'propostas')}`, { description: erros.slice(0, 5).join(' · '), duration: 15000 });
			router.refresh();
		});
	}

	if (propostas.length === 0) {
		return (
			<SectionCard>
				<div className='flex flex-col items-center gap-2 py-10 text-center'>
					<CircleCheckBig className='size-10 text-emerald-600 dark:text-emerald-400' aria-hidden />
					<p className='font-medium'>Tudo padronizado.</p>
					<p className='text-sm text-muted-foreground'>Nenhuma sala repetida, fora do padrão ou em andar diferente do número.</p>
				</div>
			</SectionCard>
		);
	}

	return (
		<div className='flex flex-col gap-4'>
			<SectionCard>
				<div className='flex flex-wrap items-center justify-between gap-3'>
					<div className='flex flex-wrap gap-1.5' role='group' aria-label='Filtrar propostas'>
						{(['todas', 'varias', 'repetida', 'andar', 'nome', 'texto'] as Filtro[]).filter((f) => f === 'todas' || contagem[f] > 0).map((f) => (
							<Button key={f} size='sm' variant={filtro === f ? 'default' : 'outline'} aria-pressed={filtro === f} onClick={() => setFiltro(f)}>
								{f === 'todas' ? 'Todas' : MOTIVOS[f]} <span className='tabular-nums opacity-70'>{contagem[f]}</span>
							</Button>
						))}
					</div>
					<div className='flex flex-wrap items-center gap-2'>
						<Button size='sm' variant='ghost' onClick={() => marcarVisiveis(true)}>Marcar todas</Button>
						<Button size='sm' variant='ghost' onClick={() => marcarVisiveis(false)}>Desmarcar</Button>
						<Button disabled={pendente || marcadas.length === 0} onClick={() => setConfirmar(true)}>
							{pendente ? <Loader2 className='animate-spin' /> : <WandSparkles />}
							{progresso ? `Aplicando ${progresso.feitas}/${progresso.total}…` : `Aplicar ${marcadas.length} ${marcadas.length === 1 ? 'proposta' : 'propostas'}`}
						</Button>
					</div>
				</div>
				<p className='mt-3 text-xs text-muted-foreground'>
					Confira cada linha: dá para mudar o andar e o nome antes de aplicar, ou desmarcar. Os chamados das salas unidas passam para a sala que fica, e o andar e a sala escritos neles são atualizados. Quando o nome tem mais de uma sala (ex.: “83B e 84”), ela é separada e os chamados ficam ligados a todas — separe os nomes por vírgula.
				</p>
			</SectionCard>

			<ul className='flex flex-col gap-2'>
				{visiveis.map((p) => {
					const e = escolha(p);
					const varias = p.motivos.includes('varias');
					const previa = varias ? partesDe(e.nome).join(', ') : padronizaNomeSala(e.nome);
					const total = p.salas.reduce((t, s) => t + s.totalChamados, 0);
					return (
						<li key={idDe(p)} className={cn('rounded-xl border bg-card p-3 shadow-xs transition sm:p-4', !e.marcada && 'opacity-60')}>
							<div className='flex flex-col gap-3 lg:flex-row lg:items-center'>
								<label className='flex min-w-0 flex-1 items-start gap-3'>
									<Checkbox checked={e.marcada} onCheckedChange={(v) => muda(p, { marcada: v === true })} className='mt-1' aria-label={`Aplicar proposta ${p.nome}`} />
									<span className='flex min-w-0 flex-1 flex-col gap-2'>
										<span className='flex flex-wrap gap-1.5'>
											{p.salas.map((s) => (
												<span key={s.id} className={cn('rounded-md border bg-background px-2 py-0.5 text-sm', !s.status && 'border-dashed')}>
													<span className='text-muted-foreground'>{rotuloAndar(s.andar)} ·</span> <span className='font-medium'>{s.nome}</span>
													<span className='text-xs text-muted-foreground'> · {plural(s.totalChamados, 'chamado', 'chamados')}</span>
												</span>
											))}
										</span>
										<span className='flex flex-wrap gap-1'>
											{p.motivos.map((m) => (
												<Badge key={m} variant='outline' className={cn('text-[11px]', m === 'andar' && 'border-amber-400 text-amber-800 dark:text-amber-300')}>
													{m === 'repetida' ? `${MOTIVOS[m]} (${p.salas.length})` : m === 'andar' ? `${MOTIVOS[m]}: ${rotuloAndar(p.andar)}` : MOTIVOS[m]}
												</Badge>
											))}
										</span>
									</span>
								</label>
								<ArrowRight className='hidden size-4 shrink-0 text-muted-foreground lg:block' aria-hidden />
								<div className='flex shrink-0 flex-wrap items-center gap-2 pl-7 lg:pl-0'>
									<Select value={e.andar} onValueChange={(v) => muda(p, { andar: v })}>
										<SelectTrigger className='w-32' aria-label='Andar de destino'><SelectValue /></SelectTrigger>
										<SelectContent>
											{andares.map((a) => <SelectItem key={a} value={String(a)}>{rotuloAndar(a)}</SelectItem>)}
										</SelectContent>
									</Select>
									<Input
										value={e.nome}
										onChange={(ev) => muda(p, { nome: ev.target.value })}
										className='w-44 font-medium uppercase'
										aria-label={varias ? 'Salas, separadas por vírgula' : 'Nome final da sala'}
										title={varias ? 'Salas, separadas por vírgula' : undefined}
									/>
									<span className='w-24 text-xs text-muted-foreground'>
										{varias
											? <>vira {plural(partesDe(e.nome).length, 'sala', 'salas')}{previa !== e.nome.trim() && <>: <strong className='text-foreground'>{previa}</strong></>}</>
											: previa !== e.nome.trim() && previa ? <>fica <strong className='text-foreground'>{previa}</strong></> : plural(total, 'chamado', 'chamados')}
									</span>
								</div>
							</div>
						</li>
					);
				})}
			</ul>

			<AlertDialog open={confirmar} onOpenChange={setConfirmar}>
				<AlertDialogContent>
					<AlertDialogHeader>
						<AlertDialogTitle>Aplicar {plural(marcadas.length, 'proposta', 'propostas')}?</AlertDialogTitle>
						<AlertDialogDescription>
							{resumo.separadas > 0 && <>{plural(resumo.separadas, 'sala com mais de uma no nome vai ser separada', 'salas com mais de uma no nome vão ser separadas')}; os chamados ficam ligados a cada uma. </>}
							{resumo.unidas > 0 && <>{plural(resumo.unidas, 'sala repetida vai ser unida', 'salas repetidas vão ser unidas')} (e apagada{resumo.unidas > 1 ? 's' : ''}). </>}
							Até {plural(resumo.chamados, 'chamado pode', 'chamados podem')} ter o andar e a sala atualizados. O que havia antes fica registrado na auditoria.
						</AlertDialogDescription>
					</AlertDialogHeader>
					<AlertDialogFooter>
						<AlertDialogCancel>Cancelar</AlertDialogCancel>
						<AlertDialogAction onClick={aplicar}>Aplicar</AlertDialogAction>
					</AlertDialogFooter>
				</AlertDialogContent>
			</AlertDialog>
		</div>
	);
}
