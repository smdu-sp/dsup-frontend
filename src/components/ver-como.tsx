'use client';

import { useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Eye, Loader2, Undo2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import {
	DropdownMenuRadioGroup,
	DropdownMenuRadioItem,
	DropdownMenuSub,
	DropdownMenuSubContent,
	DropdownMenuSubTrigger,
} from '@/components/ui/dropdown-menu';
import type { Perfil } from '@/lib/menu';
import { definirVerComo } from '@/shared/services/verComo.services';

export const NOMES_PERFIL: Record<Perfil, string> = {
	DEV: 'Desenvolvedor',
	ADM: 'Administrador',
	TEC: 'Técnico',
	USR: 'Usuário',
};

const REAL = 'real';

function useTrocarPerfil() {
	const router = useRouter();
	const [pendente, iniciar] = useTransition();
	const trocar = (perfil: Perfil | null) =>
		iniciar(async () => {
			const r = await definirVerComo(perfil);
			if (!r.ok) return void toast.error(r.error);
			toast.success(perfil ? `Vendo como ${NOMES_PERFIL[perfil]}` : 'De volta ao seu perfil');
			router.refresh();
		});
	return { pendente, trocar };
}

/** Faixa no topo enquanto "Ver como" estiver ligado, com o botão para voltar. */
export function AvisoVerComo({ perfil }: { perfil: Perfil }) {
	const { pendente, trocar } = useTrocarPerfil();
	return (
		<div
			role='status'
			className='sticky top-0 z-30 flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-amber-300 bg-amber-50 px-4 py-2 text-xs text-amber-950 sm:text-sm dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-100'>
			<Eye className='size-4 shrink-0' aria-hidden />
			<p className='min-w-48 flex-1'>
				Você está vendo o sistema como <strong>{NOMES_PERFIL[perfil]}</strong>.{' '}
				<span className='hidden text-amber-900/80 sm:inline dark:text-amber-100/80'>O que você fizer aqui vale de verdade e fica no seu nome.</span>
			</p>
			<Button size='sm' variant='outline' disabled={pendente} onClick={() => trocar(null)} className='border-amber-400 bg-transparent hover:bg-amber-100 dark:hover:bg-amber-900'>
				{pendente ? <Loader2 className='animate-spin' /> : <Undo2 />}
				Voltar ao meu perfil
			</Button>
		</div>
	);
}

/** Submenu "Ver como" do menu do usuário (só para quem pode simular). */
export function SubmenuVerComo({ perfilReal, perfil, simulando, opcoes }: {
	perfilReal: Perfil; perfil: Perfil; simulando: boolean; opcoes: Perfil[];
}) {
	const { pendente, trocar } = useTrocarPerfil();
	return (
		<DropdownMenuSub>
			<DropdownMenuSubTrigger disabled={pendente}>
				{pendente ? <Loader2 className='animate-spin' /> : <Eye />}
				Ver como
			</DropdownMenuSubTrigger>
			<DropdownMenuSubContent className='min-w-52'>
				<DropdownMenuRadioGroup
					value={simulando ? perfil : REAL}
					onValueChange={(v) => trocar(v === REAL ? null : (v as Perfil))}>
					<DropdownMenuRadioItem value={REAL}>
						Meu perfil ({NOMES_PERFIL[perfilReal]})
					</DropdownMenuRadioItem>
					{opcoes.map((p) => (
						<DropdownMenuRadioItem key={p} value={p}>{NOMES_PERFIL[p]}</DropdownMenuRadioItem>
					))}
				</DropdownMenuRadioGroup>
			</DropdownMenuSubContent>
		</DropdownMenuSub>
	);
}
