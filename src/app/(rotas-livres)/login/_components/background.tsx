'use client';

import Image from 'next/image';
import claro from '@/public/martinelli_dia.jpg';
import escuro from '@/public/martinelli_noite.jpeg';
import { useTemaResolvido } from '@/hooks/use-tema';

export default function Background() {
	const tema = useTemaResolvido();
	if (!tema) return <div className="absolute inset-0 h-full w-full bg-muted md:hidden" />;
	return (
		<Image
			src={tema === 'dark' ? escuro : claro}
			alt="Edifício Martinelli"
			fill
			sizes="100vw"
			priority
			className="object-cover md:hidden"
		/>
	);
}
