'use client';

import Image from 'next/image';
import claro from '@/public/smul_icone_azul.png';
import escuro from '@/public/smul_icone_branco.png';
import { useTemaResolvido } from '@/hooks/use-tema';

export default function MiniLogo() {
	const tema = useTemaResolvido();
	return (
		<div className="grid h-[34px] w-[34px] shrink-0 place-items-center overflow-hidden rounded-lg bg-primary-soft p-1">
			{tema && (
				<Image
					src={tema === 'dark' ? escuro : claro}
					alt="SMUL"
					className="h-full w-full object-contain"
				/>
			)}
		</div>
	);
}
