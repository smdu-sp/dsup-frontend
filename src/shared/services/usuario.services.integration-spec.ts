import { resetDb, seedBase, UsuariosSeed } from '@/shared/lib/testUtils/db';
import { prisma } from '@/shared/lib/prisma';
import * as usuarioServices from './usuario.services';
import { dados, erro } from '@/shared/lib/testUtils/resultado';

jest.mock('@/shared/lib/getUsuarioAtual');
import { getUsuarioAtual, getUsuarioReal } from '@/shared/lib/getUsuarioAtual';
const mockedGetUsuarioAtual = getUsuarioAtual as jest.MockedFunction<typeof getUsuarioAtual>;
const mockedGetUsuarioReal = getUsuarioReal as jest.MockedFunction<typeof getUsuarioReal>;

describe('usuario.services (integração, porta do Nest para Prisma direto)', () => {
  let seed: UsuariosSeed;

  beforeEach(async () => {
    await resetDb();
    seed = await seedBase();
  });

  afterAll(async () => {
    await resetDb();
    await prisma.$disconnect();
  });

  describe('criar', () => {
    it('ADM cria usuário passando unidade_id explícito (sem depender do SGU)', async () => {
      mockedGetUsuarioAtual.mockResolvedValue(seed.adm);
      const criado = await usuarioServices.criar({
        nome: 'Usuario Novo Teste',
        login: 'novousuario',
        email: 'novo@example.com',
        permissao: 'TEC',
        unidade_id: seed.unidade.id,
      });
      expect(dados(criado).login).toBe('novousuario');
      expect(dados(criado).unidade_id).toBe(seed.unidade.id);
    });

    it('recusa login duplicado', async () => {
      mockedGetUsuarioAtual.mockResolvedValue(seed.adm);
      const resposta = await usuarioServices.criar({
        nome: 'Usuario Duplicado',
        login: seed.adm.login,
        email: 'outro@example.com',
        permissao: 'TEC',
        unidade_id: seed.unidade.id,
      });
      expect(erro(resposta)).toBe(`O login ${seed.adm.login} já está cadastrado.`);
    });

    it('TEC/USR não conseguem criar usuário (fix: era @Permissoes(SUP,ADM) morto, agora só ADM)', async () => {
      mockedGetUsuarioAtual.mockResolvedValue(seed.tec);
      const resposta = await usuarioServices.criar({
        nome: 'Usuario Bloqueado',
        login: 'bloqueado1',
        email: 'bloqueado@example.com',
        permissao: 'TEC',
        unidade_id: seed.unidade.id,
      });
      expect(erro(resposta)).toBe('Seu perfil não tem permissão para fazer isso.');
    });
  });

  describe('buscarSolicitantes', () => {
    it('acha usuários ativos por nome ou login, com a unidade e o telefone do último chamado', async () => {
      await prisma.ordem.create({ data: { id: '0001-26', unidade_id: seed.unidade.id, andar: 8, sala: '801', solicitante_id: seed.usr.id, telefone: '3113-0001', observacoes: 'x', data_solicitacao: new Date('2026-01-01') } });
      await prisma.ordem.create({ data: { id: '0002-26', unidade_id: seed.unidade.id, andar: 8, sala: '801', solicitante_id: seed.usr.id, telefone: '3113-0002', observacoes: 'x', data_solicitacao: new Date('2026-02-01') } });
      mockedGetUsuarioAtual.mockResolvedValue(seed.tec);
      const porLogin = dados(await usuarioServices.buscarSolicitantes('cusr'));
      expect(porLogin).toEqual([expect.objectContaining({ id: seed.usr.id, unidade_id: seed.unidade.id, unidade_sigla: 'UT', telefone: '3113-0002' })]);
      const porNome = dados(await usuarioServices.buscarSolicitantes('usuario ctec'));
      expect(porNome.map((u) => u.login).sort()).toEqual(['ctec', 'ctec2']); // ctecinativo fica de fora
      expect(dados(await usuarioServices.buscarSolicitantes('c'))).toEqual([]);
    });

    it('usuário comum não busca', async () => {
      mockedGetUsuarioAtual.mockResolvedValue(seed.usr);
      expect(erro(await usuarioServices.buscarSolicitantes('cadm'))).toMatch(/permissão/);
    });
  });

  describe('buscarTudo', () => {
    it('ADM lista todos os usuários ativos por padrão', async () => {
      mockedGetUsuarioAtual.mockResolvedValue(seed.adm);
      const resposta = await usuarioServices.buscarTudo(1);
      expect(resposta.total).toBe(5); // dev, adm, tec, tec2, usr (tecInativo é status 2)
    });

    it('filtra por busca (nome/login/email)', async () => {
      mockedGetUsuarioAtual.mockResolvedValue(seed.adm);
      const resposta = await usuarioServices.buscarTudo(1, 1, 10, seed.tec.email);
      expect(resposta.total).toBe(1);
      expect(resposta.data[0].login).toBe(seed.tec.login);
    });

    it('filtra por permissao', async () => {
      mockedGetUsuarioAtual.mockResolvedValue(seed.adm);
      const resposta = await usuarioServices.buscarTudo(1, 1, 10, '', 'TEC');
      expect(resposta.total).toBe(2); // ctec + ctec2
    });

    it('TEC/USR não podem acessar', async () => {
      mockedGetUsuarioAtual.mockResolvedValue(seed.usr);
      const resposta = await usuarioServices.buscarTudo(1);
      expect(resposta.data).toBeUndefined();
    });

    it('fix: DEV sem status na chamada não quebra mais (antes gerava NaN no where)', async () => {
      mockedGetUsuarioAtual.mockResolvedValue(seed.dev);
      const resposta = await usuarioServices.buscarTudo(NaN);
      expect(resposta.total).toBeGreaterThan(0);
    });
  });

  describe('buscarPorId', () => {
    it('retorna o usuário', async () => {
      mockedGetUsuarioAtual.mockResolvedValue(seed.adm);
      const resposta = await usuarioServices.buscarPorId(seed.tec.id);
      expect(resposta.id).toBe(seed.tec.id);
    });
  });

  describe('atualizar', () => {
    it('ADM pode atualizar qualquer usuário', async () => {
      mockedGetUsuarioAtual.mockResolvedValue(seed.adm);
      const resposta = await usuarioServices.atualizar(seed.tec.id, { unidade_id: seed.unidade.id });
      expect(dados(resposta).id).toBe(seed.tec.id);
    });

    it('TEC só pode atualizar a si mesmo', async () => {
      mockedGetUsuarioAtual.mockResolvedValue(seed.tec);
      const proprio = await usuarioServices.atualizar(seed.tec.id, { unidade_id: seed.unidade.id });
      dados(proprio);

      const outro = await usuarioServices.atualizar(seed.usr.id, { unidade_id: seed.unidade.id });
      expect(erro(outro)).toBe('Você só pode alterar o seu próprio cadastro.');
    });

    it('TEC não consegue se auto-promover: permissão é rebaixada de volta pra TEC', async () => {
      mockedGetUsuarioAtual.mockResolvedValue(seed.tec);
      const resposta = await usuarioServices.atualizar(seed.tec.id, { permissao: 'ADM' });
      expect(dados(resposta).permissao).toBe('TEC');
    });

    it('com "Ver como" ligado não altera o próprio perfil (DEV vendo como ADM não se rebaixa)', async () => {
      mockedGetUsuarioAtual.mockResolvedValue({ ...seed.dev, permissao: 'ADM' });
      mockedGetUsuarioReal.mockResolvedValue(seed.dev);
      const resposta = await usuarioServices.atualizar(seed.dev.id, { permissao: 'DEV', unidade_id: seed.unidade.id });
      expect(erro(resposta)).toBe('Para alterar o seu próprio perfil, saia do "Ver como" primeiro.');
      expect((await prisma.usuario.findUnique({ where: { id: seed.dev.id } }))?.permissao).toBe('DEV');

      // Só a unidade continua permitida.
      dados(await usuarioServices.atualizar(seed.dev.id, { unidade_id: seed.unidade.id }));
    });
  });

  describe('listaCompleta', () => {
    it('retorna TODOS os usuários, inclusive inativos (sem filtro de status)', async () => {
      mockedGetUsuarioAtual.mockResolvedValue(seed.adm);
      const resposta = await usuarioServices.listaCompleta();
      expect(resposta.length).toBe(6);
      expect(resposta.some((u) => u.id === seed.tecInativo.id)).toBe(true);
    });

    it('USR não pode acessar', async () => {
      mockedGetUsuarioAtual.mockResolvedValue(seed.usr);
      const resposta = await usuarioServices.listaCompleta();
      expect(resposta).toEqual([]);
    });
  });

  describe('desativar / autorizar', () => {
    it('desativa e reativa um usuário', async () => {
      mockedGetUsuarioAtual.mockResolvedValue(seed.adm);
      const desativado = await usuarioServices.desativar(seed.tec.id);
      expect(dados(desativado).status).toBe(2);

      const emBanco = await prisma.usuario.findUnique({ where: { id: seed.tec.id } });
      expect(emBanco?.status).toBe(2);

      const reativado = await usuarioServices.autorizar(seed.tec.id);
      expect(dados(reativado).status).toBe(1);
    });

    it('ADM não desativa a si mesmo', async () => {
      mockedGetUsuarioAtual.mockResolvedValue(seed.adm);
      expect(erro(await usuarioServices.desativar(seed.adm.id))).toBe('Você não pode desativar o seu próprio usuário.');
    });
  });

  describe('validaUsuario', () => {
    it('retorna o usuário logado com a unidade populada', async () => {
      mockedGetUsuarioAtual.mockResolvedValue(seed.usr);
      const resposta = await usuarioServices.validaUsuario();
      expect(resposta.id).toBe(seed.usr.id);
      expect(resposta.unidade?.id).toBe(seed.unidade.id);
    });

    it('usuário inativo: devolve undefined (layout trata redirecionando pro login)', async () => {
      mockedGetUsuarioAtual.mockResolvedValue(seed.tecInativo);
      const resposta = await usuarioServices.validaUsuario();
      expect(resposta).toBeUndefined();
    });
  });
});
