'use client';

import type { ReactNode } from 'react';
import {
	AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
	AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { buttonVariants } from '@/components/ui/button';

export interface PedidoConfirmacao {
	titulo: string;
	descricao: ReactNode;
	acao: string;
	perigosa?: boolean;
	confirmar: () => void;
}

/** Diálogo de confirmação controlado: abre quando `pedido` não é nulo. */
export function Confirmar({ pedido, onFechar }: { pedido: PedidoConfirmacao | null; onFechar: () => void }) {
	return (
		<AlertDialog open={!!pedido} onOpenChange={(aberto) => !aberto && onFechar()}>
			<AlertDialogContent>
				<AlertDialogHeader>
					<AlertDialogTitle>{pedido?.titulo}</AlertDialogTitle>
					<AlertDialogDescription>{pedido?.descricao}</AlertDialogDescription>
				</AlertDialogHeader>
				<AlertDialogFooter>
					<AlertDialogCancel>Cancelar</AlertDialogCancel>
					<AlertDialogAction
						className={pedido?.perigosa ? buttonVariants({ variant: 'destructive' }) : undefined}
						onClick={() => {
							pedido?.confirmar();
							onFechar();
						}}>
						{pedido?.acao}
					</AlertDialogAction>
				</AlertDialogFooter>
			</AlertDialogContent>
		</AlertDialog>
	);
}
