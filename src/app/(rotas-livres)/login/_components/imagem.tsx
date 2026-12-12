'use client';

import Image from 'next/image';
import claro from '@/public/martinelli_dia.jpg';
import escuro from '@/public/martinelli_noite.jpeg';
import { useTemaResolvido } from '@/hooks/use-tema';

export default function Imagem() {
	const tema = useTemaResolvido();
	return (
		<div className="relative hidden bg-muted md:block">
			{tema && (
				<Image
					src={tema === 'dark' ? escuro : claro}
					alt="Edifício Martinelli"
					fill
					sizes="(min-width: 768px) 384px, 0px"
					priority
					className="object-cover"
				/>
			)}
		</div>
	);
}
