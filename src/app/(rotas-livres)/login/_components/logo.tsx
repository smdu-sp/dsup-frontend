'use client';

import Image from 'next/image';
import smulAzul from '@/public/smul_azul.png';
import smulBranco from '@/public/smul_branco.png';
import { useTemaResolvido } from '@/hooks/use-tema';

export default function Logo() {
	const tema = useTemaResolvido();
	// Placeholder com a mesma proporção enquanto o tema não é conhecido (evita salto de layout).
	if (!tema) return <div className="w-full" style={{ aspectRatio: `${smulAzul.width} / ${smulAzul.height}` }} />;
	return <Image src={tema === 'dark' ? smulBranco : smulAzul} alt="SMUL" priority />;
}
