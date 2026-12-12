'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Cookie } from 'lucide-react';
import { useTheme } from 'next-themes';

import { Button } from '@/components/ui/button';
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { useConsentimento } from '@/hooks/use-consentimento';
import { ARMAZENAMENTO, CATEGORIAS, type CategoriaCookie } from '@/lib/privacidade/cookies';
import {
	aceitarTodos,
	assinarAberturaPreferencias,
	lerConsentimento,
	rejeitarNaoNecessarios,
	salvarConsentimento,
	temConsentimento,
	type CategoriasOpcionais,
} from '@/lib/privacidade/consentimento';

const ORDEM: CategoriaCookie[] = ['necessario', 'funcional', 'analitico'];
const SEM_ESCOLHA: Record<CategoriasOpcionais, boolean> = { funcional: false, analitico: false };

/**
 * Banner de cookies em dois níveis + botão permanente de configuração.
 * Nível 1: barra com Aceitar todos / Rejeitar não necessários / Configurar.
 * Nível 2: painel por categoria (necessários travados) com a lista do que é gravado.
 * Montado uma única vez em app/layout.tsx.
 */
export function GerenciadorCookies() {
	const consentimento = useConsentimento();
	const [aberto, setAberto] = useState(false);
	const [rascunho, setRascunho] = useState(SEM_ESCOLHA);

	function abrirPreferencias() {
		setRascunho(lerConsentimento()?.categorias ?? SEM_ESCOLHA);
		setAberto(true);
	}

	useEffect(() => assinarAberturaPreferencias(abrirPreferencias), []);

	function concluir(acao: () => void) {
		acao();
		setAberto(false);
	}

	// undefined = SSR/hidratação: não renderiza nada para não piscar o banner.
	if (consentimento === undefined) return null;

	return (
		<>
			<SincronizarTema />

			{consentimento === null && !aberto && (
				<section
					role='region'
					aria-label='Aviso de cookies'
					className='fixed inset-x-0 bottom-0 z-50 border-t bg-background/95 p-4 shadow-lg backdrop-blur supports-[backdrop-filter]:bg-background/80'>
					<div className='mx-auto flex max-w-5xl flex-col gap-3 md:flex-row md:items-center md:justify-between'>
						<p className='text-sm text-muted-foreground'>
							Usamos cookies estritamente necessários para o sistema funcionar e, com a sua
							permissão, cookies funcionais para lembrar preferências. Saiba mais no{' '}
							<Link href='/privacidade' className='underline underline-offset-2'>
								Aviso de Privacidade
							</Link>{' '}
							e na{' '}
							<Link href='/cookies' className='underline underline-offset-2'>
								Política de Cookies
							</Link>
							.
						</p>
						<div className='flex shrink-0 flex-wrap gap-2'>
							<Button variant='outline' size='sm' onClick={abrirPreferencias}>
								Configurar
							</Button>
							<Button variant='outline' size='sm' onClick={() => rejeitarNaoNecessarios()}>
								Rejeitar não necessários
							</Button>
							<Button size='sm' onClick={() => aceitarTodos()}>
								Aceitar todos
							</Button>
						</div>
					</div>
				</section>
			)}

			{consentimento !== null && (
				<Button
					variant='outline'
					size='icon'
					aria-label='Configurações de cookies'
					title='Configurações de cookies'
					onClick={abrirPreferencias}
					className='fixed bottom-4 right-4 z-40 rounded-full shadow-md'>
					<Cookie />
				</Button>
			)}

			<Dialog open={aberto} onOpenChange={setAberto}>
				<DialogContent className='max-h-[90svh] overflow-y-auto sm:max-w-2xl'>
					<DialogHeader>
						<DialogTitle>Configurações de cookies</DialogTitle>
						<DialogDescription>
							Escolha quais categorias o sistema pode usar. Você pode mudar isso a qualquer momento
							pelo botão de cookies no canto da tela. Detalhes na{' '}
							<Link href='/cookies' className='underline underline-offset-2' onClick={() => setAberto(false)}>
								Política de Cookies
							</Link>
							.
						</DialogDescription>
					</DialogHeader>

					<div className='flex flex-col gap-4'>
						{ORDEM.map((categoria) => {
							const info = CATEGORIAS[categoria];
							const itens = ARMAZENAMENTO.filter((i) => i.categoria === categoria);
							const id = `cookies-${categoria}`;
							const ligado = categoria === 'necessario' ? true : rascunho[categoria];
							return (
								<div key={categoria} className='rounded-lg border p-3'>
									<div className='flex items-start justify-between gap-4'>
										<div>
											<Label htmlFor={id} className='font-semibold'>
												{info.titulo}
											</Label>
											<p className='mt-1 text-sm text-muted-foreground'>{info.descricao}</p>
										</div>
										<Switch
											id={id}
											checked={ligado}
											disabled={info.obrigatoria}
											onCheckedChange={(v) =>
												categoria !== 'necessario' &&
												setRascunho((r) => ({ ...r, [categoria]: v }))
											}
										/>
									</div>
									{itens.length > 0 && (
										<ul className='mt-2 list-disc pl-5 text-xs text-muted-foreground'>
											{itens.map((i) => (
												<li key={i.nome}>
													<code>{i.nome}</code> — {i.finalidade}
												</li>
											))}
										</ul>
									)}
								</div>
							);
						})}
					</div>

					<DialogFooter className='gap-2 sm:justify-between'>
						<Button variant='outline' onClick={() => concluir(rejeitarNaoNecessarios)}>
							Rejeitar não necessários
						</Button>
						<div className='flex gap-2'>
							<Button variant='outline' onClick={() => concluir(() => salvarConsentimento(rascunho))}>
								Salvar preferências
							</Button>
							<Button onClick={() => concluir(aceitarTodos)}>Aceitar todos</Button>
						</div>
					</DialogFooter>
				</DialogContent>
			</Dialog>
		</>
	);
}

/** next-themes grava `theme` no localStorage: sem consentimento funcional, apagamos. */
function SincronizarTema() {
	const { theme } = useTheme();
	const consentimento = useConsentimento();
	useEffect(() => {
		if (!temConsentimento('funcional')) {
			try {
				localStorage.removeItem('theme');
			} catch {}
		}
	}, [theme, consentimento]);
	return null;
}
