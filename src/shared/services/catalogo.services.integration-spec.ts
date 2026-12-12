import { resetDb, seedBase, UsuariosSeed } from '@/shared/lib/testUtils/db';
import { prisma } from '@/shared/lib/prisma';
import * as catalogo from './catalogo.services';

jest.mock('@/shared/lib/getUsuarioAtual');
import { getUsuarioAtual } from '@/shared/lib/getUsuarioAtual';
const comoUsuario = (u: unknown) => (getUsuarioAtual as jest.Mock).mockResolvedValue(u);

describe('catalogo.services (integração)', () => {
  let seed: UsuariosSeed;

  beforeEach(async () => {
    await resetDb();
    seed = await seedBase();
  });

  afterAll(async () => {
    await resetDb();
    await prisma.$disconnect();
  });

  async function criarArvore() {
    comoUsuario(seed.adm);
    const cat = await catalogo.salvarCategoria({ nome: 'Manutenção Elétrica', icone: 'Zap' });
    if (!cat.ok) throw new Error(cat.error);
    const sub = await catalogo.salvarSubcategoria({ categoria_id: cat.data.id, nome: 'Iluminação' });
    if (!sub.ok) throw new Error(sub.error);
    const sol = await catalogo.salvarSolicitacao({ subcategoria_id: sub.data.id, nome: 'Lâmpada queimada', frente_padrao: 'PROPRIA', palavras_chave: 'Luz, LÂMPADA, luz' });
    if (!sol.ok) throw new Error(sol.error);
    return { cat: cat.data.id, sub: sub.data.id, sol: sol.data.id };
  }

  it('ADM cria a árvore Categoria > Subcategoria > Solicitação, normalizando palavras-chave', async () => {
    const ids = await criarArvore();
    const arvore = await catalogo.listarArvore(true);
    expect(arvore).toHaveLength(1);
    expect(arvore[0].subcategorias[0].solicitacoes[0]).toMatchObject({ id: ids.sol, palavras_chave: 'luz, lâmpada', frente_padrao: 'PROPRIA', ordem: 1 });
  });

  it('grava auditoria de criação e edição', async () => {
    const ids = await criarArvore();
    await catalogo.salvarCategoria({ id: ids.cat, nome: 'Elétrica' });
    const trilha = await prisma.auditoria.findMany({ where: { entidade: 'categoria', entidade_id: ids.cat }, orderBy: { criadoEm: 'asc' } });
    expect(trilha.map((t) => t.acao)).toEqual(['criar', 'editar']);
    expect(trilha[1].usuario_id).toBe(seed.adm.id);
    expect(JSON.parse(trilha[1].valor_anterior!).nome).toBe('Manutenção Elétrica');
  });

  it('TEC e USR não alteram o catálogo', async () => {
    for (const u of [seed.tec, seed.usr]) {
      comoUsuario(u);
      const r = await catalogo.salvarCategoria({ nome: 'Indevida' });
      expect(r.ok).toBe(false);
    }
    expect(await prisma.categoria.count()).toBe(0);
  });

  it('recusa nome vazio e nome repetido com mensagem clara', async () => {
    await criarArvore();
    const vazio = await catalogo.salvarCategoria({ nome: '   ' });
    expect(vazio).toEqual({ ok: false, error: 'Informe o nome.' });
    const repetido = await catalogo.salvarCategoria({ nome: 'Manutenção Elétrica' });
    expect(repetido).toEqual({ ok: false, error: 'Já existe uma categoria com esse nome.' });
  });

  it('não move subcategoria para outra categoria (preserva a classificação dos chamados)', async () => {
    const ids = await criarArvore();
    const outra = await catalogo.salvarCategoria({ nome: 'Hidráulica' });
    if (!outra.ok) throw new Error();
    const r = await catalogo.salvarSubcategoria({ id: ids.sub, categoria_id: outra.data.id, nome: 'Iluminação' });
    expect(r.ok).toBe(false);
  });

  it('desativar esconde do usuário comum, mas não apaga; ADM continua vendo', async () => {
    const ids = await criarArvore();
    expect((await catalogo.alterarStatus('subcategoria', ids.sub, false)).ok).toBe(true);
    expect((await catalogo.listarArvore(true))[0].subcategorias).toHaveLength(1);
    comoUsuario(seed.usr);
    expect((await catalogo.listarArvore(true))[0].subcategorias).toHaveLength(0);
    expect(await prisma.subcategoria.count()).toBe(1);
  });

  it('reordena e conta os chamados de cada item', async () => {
    const ids = await criarArvore();
    const segunda = await catalogo.salvarSolicitacao({ subcategoria_id: ids.sub, nome: 'Iluminação insuficiente', frente_padrao: 'TERCEIRIZADA' });
    if (!segunda.ok) throw new Error();
    await catalogo.reordenar('solicitacao', [segunda.data.id, ids.sol]);
    await prisma.ordem.create({
      data: { id: 'T-1', unidade_id: seed.unidade.id, andar: 1, sala: '101', solicitante_id: seed.usr.id, observacoes: 'x', categoria_id: ids.cat, subcategoria_id: ids.sub, solicitacao_id: ids.sol },
    });
    const sols = (await catalogo.listarArvore(true))[0].subcategorias[0].solicitacoes;
    expect(sols.map((s) => s.nome)).toEqual(['Iluminação insuficiente', 'Lâmpada queimada']);
    expect(sols[1].totalChamados).toBe(1);
  });
});
