import { resetDb, seedBase, UsuariosSeed } from '@/shared/lib/testUtils/db';
import { prisma } from '@/shared/lib/prisma';
import { dados, erro } from '@/shared/lib/testUtils/resultado';
import { aplicaVerComo, NOME_COOKIE_VER_COMO, perfisSimulaveis } from '@/shared/lib/verComo';
import { requerPermissao, ehTecnico } from '@/shared/lib/permissao';

const jar = { set: jest.fn(), delete: jest.fn(), get: jest.fn() };
jest.mock('next/headers', () => ({ cookies: async () => jar }));
jest.mock('next/cache', () => ({ revalidatePath: jest.fn() }));
jest.mock('@/shared/lib/getUsuarioAtual');
import { getUsuarioReal } from '@/shared/lib/getUsuarioAtual';
import { definirVerComo } from './verComo.services';
const comoReal = (u: unknown) => (getUsuarioReal as jest.Mock).mockResolvedValue(u);

describe('Ver como', () => {
	let seed: UsuariosSeed;

	beforeEach(async () => {
		jest.clearAllMocks();
		await resetDb();
		seed = await seedBase();
	});

	afterAll(async () => {
		await resetDb();
		await prisma.$disconnect();
	});

	it('DEV simula ADM/TEC/USR; ADM só TEC/USR; TEC e USR nada', () => {
		expect(perfisSimulaveis('DEV')).toEqual(['ADM', 'TEC', 'USR']);
		expect(perfisSimulaveis('ADM')).toEqual(['TEC', 'USR']);
		expect(perfisSimulaveis('TEC')).toEqual([]);
		expect(perfisSimulaveis('USR')).toEqual([]);
	});

	it('aplica o perfil simulado e desliga "atua como técnico"', () => {
		const admTecnico = { ...seed.adm, atuaComoTecnico: true };
		const comoUsr = aplicaVerComo(admTecnico, 'USR');
		expect(comoUsr.permissao).toBe('USR');
		expect(comoUsr.atuaComoTecnico).toBe(false);
		expect(ehTecnico(comoUsr)).toBe(false);
		expect(() => requerPermissao(comoUsr, ['ADM'])).toThrow('Seu perfil não tem permissão');

		// DEV vendo como ADM perde o "DEV sempre passa".
		expect(() => requerPermissao(aplicaVerComo(seed.dev, 'ADM'), ['TEC'])).toThrow();
	});

	it('cookie adulterado nunca aumenta a permissão', () => {
		expect(aplicaVerComo(seed.adm, 'DEV').permissao).toBe('ADM');
		expect(aplicaVerComo(seed.tec, 'ADM').permissao).toBe('TEC');
		expect(aplicaVerComo(seed.usr, 'TEC').permissao).toBe('USR');
		expect(aplicaVerComo(seed.adm, 'qualquer').permissao).toBe('ADM');
		expect(aplicaVerComo(seed.adm, undefined)).toBe(seed.adm);
	});

	it('ADM liga e desliga; o cookie é httpOnly', async () => {
		comoReal(seed.adm);
		dados(await definirVerComo('TEC'));
		expect(jar.set).toHaveBeenCalledWith(NOME_COOKIE_VER_COMO, 'TEC', expect.objectContaining({ httpOnly: true, path: '/' }));

		dados(await definirVerComo(null));
		expect(jar.delete).toHaveBeenCalledWith(NOME_COOKIE_VER_COMO);
	});

	it('ADM não pode ver como DEV, e TEC/USR não podem usar', async () => {
		comoReal(seed.adm);
		expect(erro(await definirVerComo('DEV'))).toBe('Seu perfil não tem permissão para fazer isso.');
		comoReal(seed.tec);
		expect(erro(await definirVerComo('USR'))).toBe('Seu perfil não tem permissão para fazer isso.');
		comoReal(seed.usr);
		expect(erro(await definirVerComo('ADM'))).toBe('Seu perfil não tem permissão para fazer isso.');
		expect(jar.set).not.toHaveBeenCalled();
	});

	it('DEV pode ver como ADM; sem sessão ou inativo é recusado', async () => {
		comoReal(seed.dev);
		dados(await definirVerComo('ADM'));
		comoReal(null);
		expect(erro(await definirVerComo('TEC'))).toBe('Sua sessão expirou. Entre novamente.');
		comoReal(seed.tecInativo);
		expect(erro(await definirVerComo(null))).toBe('Sua sessão expirou. Entre novamente.');
	});
});
