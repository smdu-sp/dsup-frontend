import type { Metadata } from 'next';
import localFont from 'next/font/local';
import './globals.css';
import AuthSessionProvider from '@/providers/sessionProvider';
import { ThemeProvider } from '@/providers/ThemeProvider';
import { Toaster } from '@/components/ui/sonner';
import { GerenciadorCookies } from '@/components/privacidade/gerenciador-cookies';

// Fonte padrão dos sistemas SMUL.
const sora = localFont({
	src: './Sora-VariableFont_wght.woff2',
	display: 'swap',
	variable: '--font-sora',
});

export const metadata: Metadata = {
	title: process.env.NEXT_PUBLIC_PROJECT_NAME || 'DSUP Chamados',
	description: 'Sistema de chamados da Divisão de Serviços de Suporte (DSUP/CAF) — SMUL.',
	icons: ['/favicon.ico'],
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
	return (
		<html lang='pt-BR' suppressHydrationWarning className={`${sora.variable} ${sora.className} antialiased`}>
			<body className='antialiased'>
				<AuthSessionProvider>
					<ThemeProvider attribute='class' defaultTheme='system' enableSystem disableTransitionOnChange>
						{children}
						<Toaster richColors />
						<GerenciadorCookies />
					</ThemeProvider>
				</AuthSessionProvider>
			</body>
		</html>
	);
}
