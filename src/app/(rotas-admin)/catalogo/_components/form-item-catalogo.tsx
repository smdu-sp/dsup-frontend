'use client';

import { useState, useTransition, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import type { FrenteAtendimento } from '@prisma/client';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { Ajuda } from '@/components/ajuda';
import { AJUDA } from '@/lib/ajuda';
import { FRENTES, LISTA_FRENTES } from '@/lib/frente';
import * as catalogo from '@/shared/services/catalogo.services';
import type { NivelCatalogo } from '@/shared/services/catalogo.services';
import { SeletorIcone } from './seletor-icone';

/** Item em edição (vazio = novo). `paiId` é a categoria (subcategoria nova) ou a subcategoria (solicitação nova). */
export interface EdicaoCatalogo {
	nivel: NivelCatalogo;
	paiId?: string;
	paiNome?: string;
	item?: {
		id: string;
		nome: string;
		descricao: string | null;
		icone?: string | null;
		palavras_chave?: string | null;
		frente_padrao?: FrenteAtendimento;
	};
}

const NOMES: Record<NivelCatalogo, string> = { categoria: 'categoria', subcategoria: 'subcategoria', solicitacao: 'solicitação' };

export function FormItemCatalogo({ edicao, onFechar }: { edicao: EdicaoCatalogo | null; onFechar: () => void }) {
	return (
		<Dialog open={!!edicao} onOpenChange={(aberto) => !aberto && onFechar()}>
			<DialogContent className='sm:max-w-lg'>
				{/* key: remonta o formulário (estado limpo) a cada item aberto. */}
				{edicao && <Formulario key={`${edicao.nivel}-${edicao.item?.id ?? 'novo'}`} edicao={edicao} onFechar={onFechar} />}
			</DialogContent>
		</Dialog>
	);
}

function Formulario({ edicao, onFechar }: { edicao: EdicaoCatalogo; onFechar: () => void }) {
	const router = useRouter();
	const [salvando, iniciar] = useTransition();
	const { nivel, item } = edicao;
	const [nome, setNome] = useState(item?.nome ?? '');
	const [descricao, setDescricao] = useState(item?.descricao ?? '');
	const [icone, setIcone] = useState<string | null>(item?.icone ?? null);
	const [palavras, setPalavras] = useState(item?.palavras_chave ?? '');
	const [frente, setFrente] = useState<FrenteAtendimento>(item?.frente_padrao ?? 'PROPRIA');
	const [erro, setErro] = useState<string | null>(null);

	function salvar(e: FormEvent) {
		e.preventDefault();
		setErro(null);
		iniciar(async () => {
			const r =
				nivel === 'categoria'
					? await catalogo.salvarCategoria({ id: item?.id, nome, descricao, icone })
					: nivel === 'subcategoria'
						? await catalogo.salvarSubcategoria({ id: item?.id, categoria_id: edicao.paiId!, nome, descricao, icone })
						: await catalogo.salvarSolicitacao({ id: item?.id, subcategoria_id: edicao.paiId!, nome, descricao, palavras_chave: palavras, frente_padrao: frente });
			if (!r.ok) {
				setErro(r.error);
				return;
			}
			toast.success(item ? 'Alterações salvas' : `${NOMES[nivel][0].toUpperCase()}${NOMES[nivel].slice(1)} criada`);
			onFechar();
			router.refresh();
		});
	}

	return (
		<form onSubmit={salvar} className='grid gap-4'>
			<DialogHeader>
				<DialogTitle>{item ? `Editar ${NOMES[nivel]}` : `Nova ${NOMES[nivel]}`}</DialogTitle>
				<DialogDescription>{edicao.paiNome ? `Em: ${edicao.paiNome}` : 'Primeiro nível do catálogo.'}</DialogDescription>
			</DialogHeader>

			<div className='grid gap-2'>
				<Label htmlFor='cat-nome'>Nome</Label>
				<Input id='cat-nome' value={nome} onChange={(e) => setNome(e.target.value)} maxLength={191} autoFocus required />
			</div>

			<div className='grid gap-2'>
				<Label htmlFor='cat-descricao'>Descrição <span className='font-normal text-muted-foreground'>(opcional)</span></Label>
				<Textarea
					id='cat-descricao'
					value={descricao}
					onChange={(e) => setDescricao(e.target.value)}
					maxLength={1000}
					rows={2}
					placeholder='Uma frase curta que ajude o usuário a escolher'
				/>
			</div>

			{nivel !== 'solicitacao' && (
				<div className='grid gap-2'>
					<div className='flex items-center gap-1'>
						<Label htmlFor='cat-icone'>Ícone</Label>
						<Ajuda {...AJUDA.catalogo.icone} />
					</div>
					<SeletorIcone id='cat-icone' valor={icone} onChange={setIcone} />
				</div>
			)}

			{nivel === 'solicitacao' && (
				<>
					<div className='grid gap-2'>
						<div className='flex items-center gap-1'>
							<Label htmlFor='cat-frente'>Frente de atendimento padrão</Label>
							<Ajuda {...AJUDA.catalogo.frente} />
						</div>
						<Select value={frente} onValueChange={(v) => setFrente(v as FrenteAtendimento)}>
							<SelectTrigger id='cat-frente' className='w-full'>
								<SelectValue />
							</SelectTrigger>
							<SelectContent>
								{LISTA_FRENTES.map((f) => (
									<SelectItem key={f} value={f}>
										{FRENTES[f].nome}
									</SelectItem>
								))}
							</SelectContent>
						</Select>
						<p className='text-xs text-muted-foreground'>{FRENTES[frente].descricao}</p>
					</div>
					<div className='grid gap-2'>
						<div className='flex items-center gap-1'>
							<Label htmlFor='cat-palavras'>Palavras-chave</Label>
							<Ajuda {...AJUDA.catalogo.palavrasChave} />
						</div>
						<Textarea id='cat-palavras' value={palavras} onChange={(e) => setPalavras(e.target.value)} rows={2} placeholder='luz, apagada, piscando' />
					</div>
				</>
			)}

			{erro && (
				<p role='alert' className='rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive'>
					{erro}
				</p>
			)}

			<DialogFooter>
				<Button type='button' variant='ghost' onClick={onFechar}>
					Cancelar
				</Button>
				<Button type='submit' disabled={salvando}>
					{salvando ? 'Salvando...' : 'Salvar'}
				</Button>
			</DialogFooter>
		</form>
	);
}
