'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { PRIORIDADES } from '@/lib/chamado';
import * as servicoServices from '@/shared/services/servico.services';

export interface TecnicoOpcao { id: string; nome: string }

/**
 * Inicia o atendimento: o administrador escolhe o técnico; o técnico assume
 * o chamado para si. Em ambos os casos define a prioridade.
 */
export function DialogoAtribuir({ ordem, tecnicos, atribui, onFechar, aposIniciar = 'detalhe' }: {
	ordem: { id: string; prioridade: number } | null;
	tecnicos: TecnicoOpcao[];
	/** true = escolhe o técnico (ADM/DEV); false = assume para si. */
	atribui: boolean;
	onFechar: () => void;
	aposIniciar?: 'detalhe' | 'atualizar';
}) {
	return (
		<Dialog open={!!ordem} onOpenChange={(a) => !a && onFechar()}>
			<DialogContent className='sm:max-w-md'>
				{ordem && <Conteudo key={ordem.id} ordem={ordem} tecnicos={tecnicos} atribui={atribui} onFechar={onFechar} aposIniciar={aposIniciar} />}
			</DialogContent>
		</Dialog>
	);
}

function Conteudo({ ordem, tecnicos, atribui, onFechar, aposIniciar }: {
	ordem: { id: string; prioridade: number };
	tecnicos: TecnicoOpcao[];
	atribui: boolean;
	onFechar: () => void;
	aposIniciar: 'detalhe' | 'atualizar';
}) {
	const router = useRouter();
	const [enviando, iniciar] = useTransition();
	const [tecnico, setTecnico] = useState('');
	const [prioridade, setPrioridade] = useState(String(ordem.prioridade || 1));

	const confirmar = () =>
		iniciar(async () => {
			const r = await servicoServices.criar({ ordem_id: ordem.id, prioridade: Number(prioridade), ...(atribui ? { tecnico_id: tecnico } : {}) });
			if (!r?.id) return void toast.error('Não foi possível iniciar o atendimento. Atualize a página e tente de novo.');
			toast.success(atribui ? 'Chamado atribuído' : 'Chamado assumido');
			onFechar();
			if (aposIniciar === 'detalhe') router.push(`/chamados/detalhes/${ordem.id}`);
			else router.refresh();
		});

	return (
		<>
			<DialogHeader>
				<DialogTitle>{atribui ? 'Atribuir chamado' : 'Assumir chamado'} {ordem.id}</DialogTitle>
				<DialogDescription>
					{atribui ? 'O técnico escolhido passa a ser o responsável pelo atendimento.' : 'Você passa a ser o responsável pelo atendimento.'}
				</DialogDescription>
			</DialogHeader>
			<div className='grid gap-4'>
				{atribui && (
					<div className='grid gap-2'>
						<Label htmlFor='atr-tecnico'>Técnico</Label>
						<Select value={tecnico} onValueChange={setTecnico}>
							<SelectTrigger id='atr-tecnico'><SelectValue placeholder='Escolha o técnico' /></SelectTrigger>
							<SelectContent>
								{tecnicos.map((t) => (
									<SelectItem key={t.id} value={t.id}>{t.nome}</SelectItem>
								))}
							</SelectContent>
						</Select>
					</div>
				)}
				<div className='grid gap-2'>
					<Label htmlFor='atr-prioridade'>Prioridade</Label>
					<Select value={prioridade} onValueChange={setPrioridade}>
						<SelectTrigger id='atr-prioridade'><SelectValue /></SelectTrigger>
						<SelectContent>
							{Object.entries(PRIORIDADES).map(([k, p]) => (
								<SelectItem key={k} value={k}>{p.rotulo}</SelectItem>
							))}
						</SelectContent>
					</Select>
				</div>
			</div>
			<DialogFooter>
				<Button variant='ghost' onClick={onFechar}>Cancelar</Button>
				<Button onClick={confirmar} disabled={enviando || (atribui && !tecnico)}>
					{enviando ? 'Iniciando...' : atribui ? 'Atribuir' : 'Assumir'}
				</Button>
			</DialogFooter>
		</>
	);
}
