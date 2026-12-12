'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { Eye, EyeOff } from 'lucide-react';
import { signIn } from 'next-auth/react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { z } from 'zod';

import { Button } from '@/components/ui/button';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import Logo from './logo';

const formSchema = z.object({
	login: z.string().trim().min(1, { message: 'Informe seu usuário de rede.' }),
	senha: z.string().min(1, { message: 'Informe sua senha de rede.' }),
});

export function LoginForm() {
	const router = useRouter();
	const [mostraSenha, setMostraSenha] = useState(false);
	const form = useForm<z.infer<typeof formSchema>>({
		resolver: zodResolver(formSchema),
		defaultValues: { login: '', senha: '' },
	});

	async function onSubmit({ login, senha }: z.infer<typeof formSchema>) {
		const result = await signIn('credentials', { login, senha, redirect: false });
		if (!result || result.error) {
			// O authorize não distingue os casos (por segurança): senha errada,
			// usuário não cadastrado ou inativo no DSUP.
			toast.error('Não foi possível entrar', {
				description: 'Confira usuário e senha. Se estiverem certos, peça a um administrador para liberar seu acesso.',
			});
			return;
		}
		router.refresh();
		router.replace('/');
	}

	return (
		<Form {...form}>
			<form className='bg-background p-6 md:p-8 dark:bg-muted' onSubmit={form.handleSubmit(onSubmit)}>
				<div className='flex flex-col gap-6'>
					<div className='flex flex-col items-center gap-3 text-center'>
						<Logo />
						<div>
							<h1 className='text-lg font-semibold'>DSUP Chamados</h1>
							<p className='text-sm text-muted-foreground'>Manutenção e serviços de suporte</p>
						</div>
					</div>
					<FormField
						control={form.control}
						name='login'
						render={({ field }) => (
							<FormItem>
								<FormLabel>Usuário de rede</FormLabel>
								<FormControl>
									<Input {...field} autoComplete='username' placeholder='Ex.: d123456' className='bg-muted dark:bg-background' />
								</FormControl>
								<FormMessage />
							</FormItem>
						)}
					/>
					<FormField
						control={form.control}
						name='senha'
						render={({ field }) => (
							<FormItem>
								<FormLabel>Senha de rede</FormLabel>
								<div className='relative'>
									<FormControl>
										<Input
											{...field}
											type={mostraSenha ? 'text' : 'password'}
											autoComplete='current-password'
											className='bg-muted pr-10 dark:bg-background'
										/>
									</FormControl>
									<button
										type='button'
										onClick={() => setMostraSenha((v) => !v)}
										className='absolute inset-y-0 right-0 grid w-10 place-items-center text-muted-foreground hover:text-foreground'
										aria-label={mostraSenha ? 'Ocultar senha' : 'Mostrar senha'}>
										{mostraSenha ? <EyeOff className='size-4' /> : <Eye className='size-4' />}
									</button>
								</div>
								<FormMessage />
							</FormItem>
						)}
					/>
					<Button type='submit' disabled={form.formState.isSubmitting} className='w-full'>
						{form.formState.isSubmitting ? 'Entrando...' : 'Entrar'}
					</Button>
				</div>
			</form>
		</Form>
	);
}
