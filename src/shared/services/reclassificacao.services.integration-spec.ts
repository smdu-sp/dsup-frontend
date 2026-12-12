import { resetDb, seedBase, UsuariosSeed } from '@/shared/lib/testUtils/db';
import { prisma } from '@/shared/lib/prisma';
import { folhasDoCatalogo, sugerir } from '@/lib/sugestao-classificacao';
import { listarArvore } from './catalogo.services';
import * as recl from './reclassificacao.services';

jest.mock('@/shared/lib/getUsuarioAtual');
import { getUsuarioAtual } from '@/shared/lib/getUsuarioAtual';
const comoUsuario = (u: unknown) => (getUsuarioAtual as jest.Mock).mockResolvedValue(u);

describe('reclassificacao.services (integração)', () => {
  let seed: UsuariosSeed;
  let cat: { eletrica: string; hidraulica: string; iluminacao: string; lampada: string; tomada: string; equipamentos: string };

  async function ordem(id: string, dados: Partial<{ tipo_id: string | null; categoria_id: string | null; observacoes: string; data: Date }> = {}) {
    return prisma.ordem.create({
      data: {
        id, unidade_id: seed.unidade.id, andar: 8, sala: '801', solicitante_id: seed.usr.id, telefone: '1',
        tipo_id: dados.tipo_id === undefined ? seed.tipoChamado.id : dados.tipo_id,
        categoria_id: dados.categoria_id ?? null,
        observacoes: dados.observacoes ?? 'Lâmpada queimada no corredor',
        data_solicitacao: dados.data ?? new Date(),
      },
    });
  }

  beforeEach(async () => {
    await resetDb();
    seed = await seedBase();
    const eletrica = await prisma.categoria.create({ data: { nome: 'Manutenção Elétrica', icone: 'Zap' } });
    const hidraulica = await prisma.categoria.create({ data: { nome: 'Manutenção Hidráulica' } }); // sem subcategorias
    const iluminacao = await prisma.subcategoria.create({ data: { categoria_id: eletrica.id, nome: 'Iluminação' } });
    const equipamentos = await prisma.subcategoria.create({ data: { categoria_id: eletrica.id, nome: 'Equipamentos' } }); // sem serviços
    const lampada = await prisma.solicitacao.create({ data: { subcategoria_id: iluminacao.id, nome: 'Lâmpada queimada ou com mau contato', palavras_chave: 'lampada, luz, reator' } });
    const tomada = await prisma.solicitacao.create({ data: { subcategoria_id: iluminacao.id, nome: 'Tomada não funciona', palavras_chave: 'tomada', frente_padrao: 'TERCEIRIZADA' } });
    cat = { eletrica: eletrica.id, hidraulica: hidraulica.id, iluminacao: iluminacao.id, lampada: lampada.id, tomada: tomada.id, equipamentos: equipamentos.id };
  });

  afterAll(async () => {
    await resetDb();
    await prisma.$disconnect();
  });

  it('pendente = classificação incompleta; categoria sem nada abaixo conta como completa', async () => {
    await ordem('A-1');                                          // só tipo legado
    await ordem('A-2', { categoria_id: cat.eletrica });          // mapeada, falta sub/serviço
    await ordem('A-3', { categoria_id: cat.hidraulica });        // categoria sem subcategorias: completa
    await prisma.ordem.update({ where: { id: (await ordem('A-4')).id }, data: { fora_catalogo: true } });
    comoUsuario(seed.tec);
    const r = await recl.listarFila({ modo: 'pendentes' });
    expect(r.ok && r.data.itens.map((i) => i.id).sort()).toEqual(['A-1', 'A-2']);
    const resumo = await recl.resumoFila();
    expect(resumo).toMatchObject({ ok: true, data: { total: 4, pendentes: 2, classificados: 1, fora: 1 } });
    const fora = await recl.listarFila({ modo: 'fora' });
    expect(fora.ok && fora.data.itens.map((i) => i.id)).toEqual(['A-4']);
  });

  it('USR não acessa a fila nem reclassifica', async () => {
    await ordem('B-1');
    comoUsuario(seed.usr);
    expect((await recl.listarFila()).ok).toBe(false);
    expect((await recl.reclassificar(['B-1'], { solicitacao_id: cat.lampada })).ok).toBe(false);
  });

  it('reclassifica em lote: deriva categoria e frente, mantém o tipo legado e audita', async () => {
    await ordem('C-1');
    await ordem('C-2', { categoria_id: cat.eletrica });
    comoUsuario(seed.adm);
    const r = await recl.reclassificar(['C-1', 'C-2'], { solicitacao_id: cat.tomada });
    expect(r.ok && r.data.map((e) => [e.id, e.categoria_id]).sort()).toEqual([['C-1', null], ['C-2', cat.eletrica]]);
    const depois = await prisma.ordem.findMany({ orderBy: { id: 'asc' } });
    for (const o of depois) {
      expect(o).toMatchObject({ tipo_id: seed.tipoChamado.id, categoria_id: cat.eletrica, subcategoria_id: cat.iluminacao, solicitacao_id: cat.tomada, frente: 'TERCEIRIZADA' });
    }
    const trilha = await prisma.auditoria.findMany({ where: { acao: 'reclassificar' } });
    expect(trilha).toHaveLength(2);
    expect(trilha[0].usuario_id).toBe(seed.adm.id);
  });

  it('exige classificação completa', async () => {
    await ordem('D-1');
    comoUsuario(seed.tec);
    expect(await recl.reclassificar(['D-1'], { categoria_id: cat.eletrica })).toEqual({ ok: false, error: 'Escolha a subcategoria e o serviço.' });
    expect(await recl.reclassificar(['D-1'], { subcategoria_id: cat.iluminacao })).toEqual({ ok: false, error: 'Escolha o serviço.' });
    // Subcategoria sem serviços e categoria sem subcategorias são completas.
    expect((await recl.reclassificar(['D-1'], { subcategoria_id: cat.equipamentos })).ok).toBe(true);
    expect((await recl.reclassificar(['D-1'], { categoria_id: cat.hidraulica })).ok).toBe(true);
  });

  it('desfazer volta exatamente ao estado anterior', async () => {
    await ordem('E-1', { categoria_id: cat.eletrica });
    comoUsuario(seed.tec);
    const r = await recl.reclassificar(['E-1'], { solicitacao_id: cat.lampada });
    if (!r.ok) throw new Error(r.error);
    expect(await recl.desfazer(r.data)).toEqual({ ok: true, data: 1 });
    expect(await prisma.ordem.findUniqueOrThrow({ where: { id: 'E-1' } })).toMatchObject({
      categoria_id: cat.eletrica, subcategoria_id: null, solicitacao_id: null, frente: null, fora_catalogo: false,
    });
  });

  it('desfazer recusa estado inconsistente vindo do navegador', async () => {
    await ordem('E-2');
    comoUsuario(seed.tec);
    const r = await recl.desfazer([{ id: 'E-2', categoria_id: cat.hidraulica, subcategoria_id: null, solicitacao_id: cat.lampada, frente: null, fora_catalogo: false }]);
    expect(r).toEqual({ ok: false, error: 'Classificação do chamado inconsistente.' });
  });

  it('fora do catálogo: sai da fila, volta, e reclassificar desmarca', async () => {
    await ordem('F-1');
    comoUsuario(seed.tec);
    await recl.marcarForaCatalogo(['F-1']);
    expect((await recl.resumoFila())).toMatchObject({ ok: true, data: { pendentes: 0, fora: 1 } });
    await recl.marcarForaCatalogo(['F-1'], false);
    expect((await recl.resumoFila())).toMatchObject({ ok: true, data: { pendentes: 1, fora: 0 } });
    await recl.marcarForaCatalogo(['F-1']);
    await recl.reclassificar(['F-1'], { solicitacao_id: cat.lampada });
    expect(await prisma.ordem.findUniqueOrThrow({ where: { id: 'F-1' } })).toMatchObject({ fora_catalogo: false });
  });

  it('filtros: busca no texto, tipo, "sem tipo" e ano', async () => {
    await ordem('G-1', { observacoes: 'Vazamento na pia' });
    await ordem('G-2', { observacoes: 'Lâmpada piscando', tipo_id: null, data: new Date(2024, 5, 1) });
    comoUsuario(seed.tec);
    const busca = await recl.listarFila({ modo: 'todos', busca: 'vazamento' });
    expect(busca.ok && busca.data.itens.map((i) => i.id)).toEqual(['G-1']);
    const semTipo = await recl.listarFila({ modo: 'todos', tipo_id: 'nenhum' });
    expect(semTipo.ok && semTipo.data.itens.map((i) => i.id)).toEqual(['G-2']);
    const ano = await recl.listarFila({ modo: 'todos', ano: 2024 });
    expect(ano.ok && ano.data.itens.map((i) => i.id)).toEqual(['G-2']);
  });

  it('limita o lote a 200', async () => {
    comoUsuario(seed.tec);
    const ids = Array.from({ length: 201 }, (_, n) => `X-${n}`);
    expect((await recl.reclassificar(ids, { solicitacao_id: cat.lampada })).ok).toBe(false);
  });

  describe('sugestões', () => {
    it('usa palavras-chave e tolera plural; respeita a categoria já mapeada', async () => {
      comoUsuario(seed.adm);
      const folhas = folhasDoCatalogo(await listarArvore(false));
      const [primeira] = sugerir('Duas LÂMPADAS queimadas na copa', folhas);
      expect(primeira.folha.solicitacao?.id).toBe(cat.lampada);
      expect(primeira.forca).toBe('forte');
      expect(sugerir('tomadas sem energia', folhas, { categoriaAtual: cat.hidraulica })).toEqual([]);
      expect(sugerir('Cadeira com o braço solto', folhas)).toEqual([]);
    });

    it('a mesma palavra em vários níveis não conta em dobro', async () => {
      comoUsuario(seed.adm);
      const folhas = folhasDoCatalogo(await listarArvore(false));
      // "tomada" está nas palavras-chave (3) e no nome (2): vale 3, não 5.
      const [s] = sugerir('tomada', folhas);
      expect(s.pontos).toBe(3);
      expect(s.forca).toBe('media');
    });
  });
});
