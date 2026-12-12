import type { Metadata } from 'next';
import Link from 'next/link';
import { PRIVACIDADE } from '@/lib/privacidade/config';
import { ARMAZENAMENTO, CATEGORIAS, type CategoriaCookie } from '@/lib/privacidade/cookies';
import { Secao, dataBr } from '@/components/privacidade/texto';
import { BotaoPreferenciasCookies } from '@/components/privacidade/botao-preferencias-cookies';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';

export const metadata: Metadata = { title: `Política de Cookies — ${PRIVACIDADE.sistema}` };

const ORDEM: CategoriaCookie[] = ['necessario', 'funcional', 'analitico'];

export default function PoliticaCookies() {
	return (
		<article className='flex flex-col gap-6 rounded-xl border bg-background p-6 md:p-8'>
			<header className='flex flex-col gap-1'>
				<h1 className='text-2xl font-bold'>Política de Cookies</h1>
				<p className='text-sm text-muted-foreground'>
					Atualizada em {dataBr(PRIVACIDADE.atualizadoEm)} · versão {PRIVACIDADE.versaoPolitica}
				</p>
			</header>

			<Secao titulo='O que são cookies'>
				<p>
					Cookies e o armazenamento local (localStorage) são pequenos dados gravados no seu
					navegador. Alguns são indispensáveis para o sistema funcionar; outros apenas lembram
					preferências e só são usados com a sua permissão.
				</p>
			</Secao>

			<Secao titulo='Como gerenciar'>
				<p>
					No primeiro acesso você escolhe entre aceitar todos, rejeitar os não necessários ou
					configurar por categoria. Para mudar depois, use o botão de cookies no canto inferior da
					tela ou o botão abaixo. Rejeitar uma categoria apaga o que ela já tinha gravado. Você
					também pode apagar cookies pelas configurações do navegador.
				</p>
				<div>
					<BotaoPreferenciasCookies />
				</div>
			</Secao>

			{ORDEM.map((categoria) => {
				const itens = ARMAZENAMENTO.filter((i) => i.categoria === categoria);
				return (
					<Secao key={categoria} titulo={CATEGORIAS[categoria].titulo}>
						<p>{CATEGORIAS[categoria].descricao}</p>
						{itens.length > 0 ? (
							<Table>
								<TableHeader>
									<TableRow>
										<TableHead>Nome</TableHead>
										<TableHead>Tipo</TableHead>
										<TableHead>Finalidade</TableHead>
										<TableHead>Duração</TableHead>
										<TableHead>Fornecedor</TableHead>
									</TableRow>
								</TableHeader>
								<TableBody>
									{itens.map((i) => (
										<TableRow key={i.nome}>
											<TableCell>
												<code className='text-xs'>{i.nome}</code>
											</TableCell>
											<TableCell>{i.tipo}</TableCell>
											<TableCell className='whitespace-normal'>{i.finalidade}</TableCell>
											<TableCell className='whitespace-normal'>{i.duracao}</TableCell>
											<TableCell>{i.fornecedor}</TableCell>
										</TableRow>
									))}
								</TableBody>
							</Table>
						) : (
							<p className='text-muted-foreground'>Nenhum em uso.</p>
						)}
					</Secao>
				);
			})}

			<p className='text-sm'>
				Para saber como tratamos seus dados pessoais, leia o{' '}
				<Link href='/privacidade' className='underline underline-offset-2'>
					Aviso de Privacidade
				</Link>
				.
			</p>
		</article>
	);
}
