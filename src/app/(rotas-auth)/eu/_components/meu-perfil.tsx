'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { Combobox, type OpcaoCombobox } from '@/components/combobox';
import { SectionCard } from '@/components/page-shell';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { PERFIS } from '@/lib/chamado';
import * as servico from '@/shared/services/usuario.services';

export function MeuPerfil({ usuario, unidades }: {
	usuario: { id: string; login: string; email: string; permissao: string; unidade_id: string };
	unidades: OpcaoCombobox[];
}) {
	const router = useRouter();
	const [salvando, iniciar] = useTransition();
	const [unidade, setUnidade] = useState(usuario.unidade_id);

	const salvar = () =>
		iniciar(async () => {
			const r = await servico.atualizar(usuario.id, { unidade_id: unidade });
			if (!r?.id) return void toast.error('Não foi possível salvar. Tente novamente.');
			toast.success('Unidade atualizada');
			router.refresh();
		});

	return (
		<SectionCard title='Meus dados'>
			<dl className='mb-6 grid gap-4 sm:grid-cols-3'>
				<div><dt className='text-xs text-muted-foreground'>Login de rede</dt><dd className='text-sm font-medium'>{usuario.login}</dd></div>
				<div className='sm:col-span-2'><dt className='text-xs text-muted-foreground'>E-mail</dt><dd className='text-sm font-medium'>{usuario.email}</dd></div>
				<div className='sm:col-span-3'>
					<dt className='text-xs text-muted-foreground'>Perfil</dt>
					<dd className='text-sm'>{PERFIS[usuario.permissao]?.rotulo} — {PERFIS[usuario.permissao]?.descricao}</dd>
				</div>
			</dl>
			<div className='grid min-w-0 gap-2'>
				<Label htmlFor='eu-unidade'>Unidade</Label>
				<Combobox id='eu-unidade' opcoes={unidades} valor={unidade} onChange={setUnidade} placeholder='Escolha a sua unidade' busca='Buscar por sigla ou nome…' vazio='Nenhuma unidade encontrada.' />
				<p className='text-xs text-muted-foreground'>Você vê os chamados da sua unidade, e ela vem preenchida quando você abre um chamado. Nome, e-mail e perfil são mantidos pela administração.</p>
			</div>
			<div className='mt-4 flex justify-end'>
				<Button onClick={salvar} disabled={salvando || !unidade || unidade === usuario.unidade_id}>{salvando ? 'Salvando...' : 'Salvar'}</Button>
			</div>
		</SectionCard>
	);
}
