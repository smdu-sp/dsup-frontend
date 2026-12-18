import type { ReactNode } from 'react';
import { ArrowRightLeft, CheckCheck, CirclePlus, Hourglass, Pause, Play, ThumbsDown, ThumbsUp, Wrench } from 'lucide-react';
import { Ajuda } from '@/components/ajuda';
import { Card } from '@/components/ui/card';
import { AJUDA } from '@/lib/ajuda';
import { CLASSE_TOM, dataHora, encerradoSemAvaliacao, MESES_SEM_AVALIACAO, type Tom } from '@/lib/chamado';
import { cn } from '@/lib/utils';
import type { IOrdem } from '@/shared/services/ordem.services';

interface Evento {
	chave: string;
	quando: Date;
	icone: ReactNode;
	tom: Tom;
	titulo: ReactNode;
	detalhe?: ReactNode;
}

/** Linha do tempo do chamado, montada a partir dos serviços, pausas, trocas e avaliações. */
function eventos(ordem: IOrdem, mostrarTrocas: boolean): Evento[] {
	const lista: Evento[] = [
		{
			chave: 'abertura',
			quando: new Date(ordem.data_solicitacao),
			icone: <CirclePlus />,
			tom: 'neutro',
			titulo: ordem.abertoPor
				? <>Chamado aberto por <strong>{ordem.abertoPor.nome}</strong> em nome de <strong>{ordem.solicitante?.nome ?? 'solicitante'}</strong></>
				: <>Chamado aberto por <strong>{ordem.solicitante?.nome ?? 'solicitante'}</strong></>,
		},
	];
	const servicos = [...ordem.servicos].reverse();
	servicos.forEach((s, i) => {
		const tecnico = <strong>{s.tecnico?.nome ?? 'técnico'}</strong>;
		lista.push({
			chave: `${s.id}-inicio`,
			quando: new Date(s.data_inicio),
			icone: <Wrench />,
			tom: 'azul',
			titulo: i === 0 ? <>Atendimento iniciado por {tecnico}</> : <>Novo atendimento iniciado por {tecnico}</>,
		});
		if (mostrarTrocas)
			for (const h of s.historicoTecnicos ?? [])
				lista.push({
					chave: h.id,
					quando: new Date(h.alterado_em),
					icone: <ArrowRightLeft />,
					tom: 'neutro',
					titulo: <>Técnico trocado: {h.tecnicoAnterior?.nome} → <strong>{h.tecnicoNovo?.nome}</strong></>,
					detalhe: h.alteradoPor ? `por ${h.alteradoPor.nome}` : undefined,
				});
		for (const p of s.suspensoes ?? []) {
			lista.push({ chave: `${p.id}-i`, quando: new Date(p.inicio), icone: <Pause />, tom: 'ambar', titulo: 'Serviço pausado', detalhe: p.motivo });
			// Pausa encerrada pela própria finalização (ADM em nome do técnico) não é "retomada".
			const encerradaAoFinalizar = !!s.data_fim && !!p.termino && new Date(p.termino).getTime() === new Date(s.data_fim).getTime();
			if (!p.status && p.termino && !encerradaAoFinalizar) lista.push({ chave: `${p.id}-f`, quando: new Date(p.termino), icone: <Play />, tom: 'azul', titulo: 'Serviço retomado' });
		}
		if (s.data_fim && s.status !== 1 && s.status !== 5)
			lista.push({
				chave: `${s.id}-fim`,
				quando: new Date(s.data_fim),
				icone: <CheckCheck />,
				tom: 'verde',
				titulo: s.finalizadoPor
					? <>Serviço finalizado por <strong>{s.finalizadoPor.nome}</strong> em nome de {tecnico}</>
					: <>Serviço finalizado por {tecnico}</>,
				detalhe: (
					<>
						{s.descricao && <span className='block whitespace-pre-wrap'>{s.descricao}</span>}
						{!!s.materiais?.length && (
							<span className='block'>Materiais: {s.materiais.map((m) => `${m.nome} (${m.quantidade} ${m.medida})`).join(', ')}</span>
						)}
					</>
				),
			});
		if (s.avaliado_em && encerradoSemAvaliacao(s))
			lista.push({
				chave: `${s.id}-aval`,
				quando: new Date(s.avaliado_em),
				icone: <Hourglass />,
				tom: 'neutro',
				titulo: `Encerrado pelo sistema: ${MESES_SEM_AVALIACAO} meses sem avaliação`,
				detalhe: s.observacao,
			});
		else if (s.avaliado_em && (s.status === 3 || s.status === 4))
			lista.push({
				chave: `${s.id}-aval`,
				quando: new Date(s.avaliado_em),
				icone: s.status === 3 ? <ThumbsUp /> : <ThumbsDown />,
				tom: s.status === 3 ? 'verde' : 'vermelho',
				titulo: s.status === 3 ? 'Solicitante aprovou: problema resolvido' : 'Solicitante rejeitou: o problema continua',
				detalhe: s.observacao || undefined,
			});
	});
	return lista.sort((a, b) => b.quando.getTime() - a.quando.getTime());
}

export function Historico({ ordem, mostrarTrocas }: { ordem: IOrdem; mostrarTrocas: boolean }) {
	const lista = eventos(ordem, mostrarTrocas);
	return (
		<Card className='gap-4 px-5 py-5'>
			<div className='flex items-center gap-1'>
				<h2 className='font-semibold'>Histórico</h2>
				<Ajuda {...AJUDA.chamados.historico} />
			</div>
			<ol className='relative'>
				{lista.map((e, i) => (
					<li key={e.chave} className='relative flex gap-3 pb-5 last:pb-0'>
						{i < lista.length - 1 && <span className='absolute left-[13px] top-7 bottom-0 w-px bg-border' aria-hidden />}
						<span className={cn('relative grid size-7 shrink-0 place-items-center rounded-full [&>svg]:size-3.5', CLASSE_TOM[e.tom])}>{e.icone}</span>
						<div className='min-w-0 flex-1 pt-0.5'>
							<p className='text-sm'>{e.titulo}</p>
							{e.detalhe && <div className='mt-1 text-sm text-muted-foreground'>{e.detalhe}</div>}
							<p className='mt-0.5 text-xs text-muted-foreground tabular-nums'>{dataHora(e.quando)}</p>
						</div>
					</li>
				))}
			</ol>
		</Card>
	);
}
