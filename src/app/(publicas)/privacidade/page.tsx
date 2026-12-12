import type { Metadata } from 'next';
import Link from 'next/link';
import { PRIVACIDADE } from '@/lib/privacidade/config';
import { Secao, Valor, dataBr } from '@/components/privacidade/texto';

export const metadata: Metadata = { title: `Aviso de Privacidade — ${PRIVACIDADE.sistema}` };

export default function AvisoPrivacidade() {
	const p = PRIVACIDADE;
	return (
		<article className='flex flex-col gap-6 rounded-xl border bg-background p-6 md:p-8'>
			<header className='flex flex-col gap-1'>
				<h1 className='text-2xl font-bold'>Aviso de Privacidade</h1>
				<p className='text-sm text-muted-foreground'>Atualizado em {dataBr(p.atualizadoEm)}</p>
			</header>

			<p className='text-sm leading-relaxed'>
				Este aviso explica como o sistema <strong>{p.sistema}</strong> trata dados pessoais, em
				conformidade com a Lei Geral de Proteção de Dados Pessoais (Lei nº 13.709/2018 — LGPD).
			</p>

			<Secao titulo='Quem é o controlador'>
				<p>{p.controlador.nome}.</p>
				<p>
					Endereço: <Valor>{p.controlador.endereco}</Valor>
				</p>
			</Secao>

			<Secao titulo='Encarregado pelo tratamento de dados (DPO)'>
				<p>
					Nome: <Valor>{p.encarregado.nome}</Valor>
				</p>
				<p>
					E-mail: <Valor>{p.encarregado.email}</Valor>
				</p>
			</Secao>

			<Secao titulo='Quais dados tratamos'>
				<ul className='list-disc pl-5'>
					{p.dados.map((d) => (
						<li key={d}>{d}</li>
					))}
				</ul>
			</Secao>

			<Secao titulo='Para que usamos'>
				<ul className='list-disc pl-5'>
					{p.finalidades.map((f) => (
						<li key={f}>{f}</li>
					))}
				</ul>
				<p>
					Base legal: <Valor>{p.baseLegal}</Valor>
				</p>
			</Secao>

			<Secao titulo='Com quem compartilhamos'>
				<ul className='list-disc pl-5'>
					{p.compartilhamento.map((c) => (
						<li key={c}>{c}</li>
					))}
				</ul>
				<p>Os dados não são vendidos nem usados para publicidade.</p>
			</Secao>

			<Secao titulo='Por quanto tempo guardamos'>
				<p>
					<Valor>{p.retencao}</Valor>
				</p>
			</Secao>

			<Secao titulo='Seus direitos'>
				<p>
					Como titular, você pode pedir confirmação do tratamento, acesso, correção, anonimização,
					bloqueio ou eliminação de dados desnecessários, informação sobre compartilhamento e
					revisão de decisões automatizadas, entre os demais direitos do art. 18 da LGPD.
				</p>
				<p>
					Canal para exercer seus direitos: <Valor>{p.canalTitular}</Valor>
				</p>
			</Secao>

			<Secao titulo='Cookies'>
				<p>
					Usamos apenas cookies estritamente necessários e, com a sua permissão, cookies
					funcionais. Veja a lista completa e altere suas escolhas na{' '}
					<Link href='/cookies' className='underline underline-offset-2'>
						Política de Cookies
					</Link>
					.
				</p>
			</Secao>

			<Secao titulo='Alterações deste aviso'>
				<p>
					Este aviso pode ser atualizado. A data no topo indica a última revisão; mudanças
					relevantes sobre cookies pedem uma nova escolha no banner.
				</p>
			</Secao>
		</article>
	);
}
