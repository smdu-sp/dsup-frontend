import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
	// O e2e pode subir um `next dev` próprio com NEXT_DIST_DIR=.next-e2e,
	// para não disputar a pasta .next com o `npm run dev` do dia a dia.
	distDir: process.env.NEXT_DIST_DIR || '.next',
	experimental: {
		serverActions: {
			// Anexos do chamado (fotos/documentos) passam por Server Action.
			bodySizeLimit: '25mb',
		},
	},
	allowedDevOrigins: ['127.0.0.1'],
};

export default nextConfig;
