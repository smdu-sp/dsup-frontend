// Desfaz, no banco, as migrations da modernização sem perder os chamados.
//
//   20261211120000_catalogo_servicos  (catálogo, salas, anexos, histórico, auditoria)
//   20261212090000_conversa_chamado   (mensagens)
//   20261212100000_reclassificacao    (ordens.fora_catalogo)
//   20261212110000_andares            (andares cadastrados, ligados às salas)
//   20261217120000_varias_salas       (ordem_salas: chamado ligado a várias salas)
//
// Diferente de restaurar um dump (scripts/restore-db.sh), que apaga tudo o
// que foi gravado depois do backup, este script mantém os chamados abertos e
// atendidos durante o teste. O que só existe na versão nova (catálogo,
// mensagens, anexos, andares, salas, histórico de status, auditoria) é salvo num
// arquivo JSON antes de ser removido, e pode voltar com --restaurar depois de
// reaplicar as migrations.
//
// Chamados abertos pelo catálogo novo não têm tipo antigo (tipo_id nulo), e a
// versão antiga exige um. Eles recebem o tipo deduzido da categoria
// (Elétrica, Hidráulica ou Outros) e o caminho no catálogo é anotado no
// início da descrição, para a equipe não perder a informação.
//
// Uso (DATABASE_URL no ambiente; scripts/rollback-modernizacao.sh já carrega o .env):
//   node scripts/rollback-modernizacao.mjs                          mostra o que seria feito (não altera nada)
//   node scripts/rollback-modernizacao.mjs --executar --confirmo    faz o rollback
//   node scripts/rollback-modernizacao.mjs --restaurar <arquivo.json> --confirmo
//        devolve os dados salvos, depois que as migrations foram reaplicadas
//        (npx prisma migrate deploy com o código da modernização)
//
// O arquivo JSON contém dados pessoais (mensagens, descrições): guarde-o com
// o mesmo cuidado dos dumps em backups/ (que não vão para o git).
import { PrismaClient } from '@prisma/client';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const MIGRATIONS = ['20261211120000_catalogo_servicos', '20261212090000_conversa_chamado', '20261212100000_reclassificacao', '20261212110000_andares', '20261217120000_varias_salas'];

// Tipos antigos (ids fixos da migration 20261124163000_tipo_chamado).
const TIPO = { eletrica: 'a70d2a41-1cad-4c36-a57f-939173ba8796', hidraulica: '3fdaa178-8008-46a5-81ad-6f5e032fc640', outros: 'bc763368-7b28-48e7-b5ab-e4ba7ddf71ec' };
// Categorias que têm tipo antigo correspondente (ids fixos da migration do catálogo).
const TIPO_DA_CATEGORIA = {
	'ca5d0edc-dfa4-4759-8bdd-5a7995166327': TIPO.eletrica, // Manutenção Elétrica
	'3e98ca53-3580-4cea-97c6-b5fc971ec372': TIPO.hidraulica, // Manutenção Hidráulica
};

// Ordem de remoção (dependentes primeiro) e, ao contrário, de restauração.
const TABELAS_FILHAS = ['ordem_salas', 'anexos', 'mensagens', 'historico_status', 'auditorias'];
// Ordem de remoção (filhas antes); a restauração usa a ordem inversa.
const TABELAS_CATALOGO = ['solicitacoes', 'subcategorias', 'categorias', 'salas', 'andares'];
const COLUNAS_ORDENS = ['categoria_id', 'subcategoria_id', 'solicitacao_id', 'sala_id', 'frente', 'fora_catalogo'];
const FKS_ORDENS = ['ordens_sala_id_fkey', 'ordens_categoria_id_fkey', 'ordens_subcategoria_id_fkey', 'ordens_solicitacao_id_fkey'];
const INDICES_ORDENS = ['ordens_data_solicitacao_idx', 'ordens_status_idx'];

const args = process.argv.slice(2);
const executar = args.includes('--executar');
const restaurar = args.includes('--restaurar') ? args[args.indexOf('--restaurar') + 1] : null;
const confirmado = args.includes('--confirmo');

const prisma = new PrismaClient();
const q = (sql, ...p) => prisma.$queryRawUnsafe(sql, ...p);
const x = (sql, ...p) => prisma.$executeRawUnsafe(sql, ...p);
const n = (v) => Number(v ?? 0);
const passo = (msg) => console.log(`==> ${msg}`);

async function existeTabela(t) {
	const r = await q('SELECT COUNT(*) AS c FROM information_schema.tables WHERE table_schema = DATABASE() AND table_name = ?', t);
	return n(r[0].c) > 0;
}
async function existeColuna(t, c) {
	const r = await q('SELECT COUNT(*) AS c FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = ? AND column_name = ?', t, c);
	return n(r[0].c) > 0;
}
async function existeFk(t, nome) {
	const r = await q("SELECT COUNT(*) AS c FROM information_schema.table_constraints WHERE table_schema = DATABASE() AND table_name = ? AND constraint_name = ? AND constraint_type = 'FOREIGN KEY'", t, nome);
	return n(r[0].c) > 0;
}
async function existeIndice(t, nome) {
	const r = await q('SELECT COUNT(*) AS c FROM information_schema.statistics WHERE table_schema = DATABASE() AND table_name = ? AND index_name = ?', t, nome);
	return n(r[0].c) > 0;
}
async function migrationsAplicadas() {
	if (!(await existeTabela('_prisma_migrations'))) return [];
	const r = await q(`SELECT migration_name FROM _prisma_migrations WHERE migration_name IN (${MIGRATIONS.map(() => '?').join(',')}) AND finished_at IS NOT NULL AND rolled_back_at IS NULL`, ...MIGRATIONS);
	return r.map((l) => l.migration_name);
}

/**
 * Colunas novas de ordens que ainda existem (se um rollback anterior parou no
 * meio, parte delas já foi removida) e o filtro "tem algum dado da versão nova".
 */
async function colunasNovasDeOrdens() {
	const colunas = [];
	for (const c of COLUNAS_ORDENS) if (await existeColuna('ordens', c)) colunas.push(c);
	const filtro = colunas.map((c) => (c === 'fora_catalogo' ? '`fora_catalogo` = 1' : `\`${c}\` IS NOT NULL`)).join(' OR ');
	return { colunas, filtro };
}

/** Caminho no catálogo de um chamado, para anotar na descrição. */
function caminho(o) {
	return [o.categoria_nome, o.subcategoria_nome, o.solicitacao_nome].filter(Boolean).join(' › ');
}

/** Chamados sem tipo antigo, com os nomes do catálogo (só do que ainda existir no banco). */
async function chamadosSemTipo() {
	const niveis = [['categoria_id', 'categorias', 'categoria_nome'], ['subcategoria_id', 'subcategorias', 'subcategoria_nome'], ['solicitacao_id', 'solicitacoes', 'solicitacao_nome']];
	const presentes = [];
	for (const [col, tabela, apelido] of niveis) {
		if ((await existeColuna('ordens', col)) && (await existeTabela(tabela))) presentes.push([col, tabela, apelido]);
	}
	return q(`SELECT o.id, o.observacoes${presentes.map(([col, , apelido], i) => `, o.\`${col}\`, t${i}.nome AS ${apelido}`).join('')}
		FROM ordens o${presentes.map(([col, tabela], i) => ` LEFT JOIN \`${tabela}\` t${i} ON t${i}.id = o.\`${col}\``).join('')}
		WHERE o.tipo_id IS NULL`);
}

async function resumo() {
	const aplicadas = await migrationsAplicadas();
	console.log(`Banco: ${(await q('SELECT DATABASE() AS b'))[0].b}`);
	console.log(`Migrations da modernização aplicadas: ${aplicadas.length ? aplicadas.join(', ') : 'nenhuma'}`);
	for (const t of [...TABELAS_FILHAS, ...TABELAS_CATALOGO]) {
		if (await existeTabela(t)) console.log(`  ${t.padEnd(18)} ${n((await q(`SELECT COUNT(*) AS c FROM \`${t}\``))[0].c)} registro(s) — vão para o arquivo de backup e saem do banco`);
	}
	const semTipo = await chamadosSemTipo();
	console.log(`  chamados sem tipo antigo (abertos pelo catálogo): ${semTipo.length} — recebem o tipo pela categoria e o caminho do catálogo na descrição`);
	const { colunas, filtro } = await colunasNovasDeOrdens();
	if (colunas.length) {
		const r = await q(`SELECT COUNT(*) AS c FROM ordens WHERE ${filtro}`);
		console.log(`  chamados com classificação/sala/frente: ${n(r[0].c)} — esses campos vão para o arquivo de backup`);
	}
	return { aplicadas, semTipo };
}

async function gerarBackup(semTipo) {
	const dados = { gerado_em: new Date().toISOString(), migrations: MIGRATIONS, tabelas: {}, ordens: [], servicos: [], anotados: [] };
	for (const t of [...TABELAS_CATALOGO].reverse().concat(TABELAS_FILHAS)) {
		if (await existeTabela(t)) dados.tabelas[t] = await q(`SELECT * FROM \`${t}\``);
	}
	const { colunas, filtro } = await colunasNovasDeOrdens();
	if (colunas.length) {
		dados.ordens = await q(`SELECT id, tipo_id, ${colunas.map((c) => `\`${c}\``).join(', ')} FROM ordens WHERE tipo_id IS NULL OR ${filtro}`);
	}
	if (await existeColuna('servicos', 'protocolo_acionamento')) {
		dados.servicos = await q('SELECT id, protocolo_acionamento FROM servicos WHERE protocolo_acionamento IS NOT NULL');
	}
	dados.migracoes_registradas = (await existeTabela('_prisma_migrations'))
		? await q(`SELECT * FROM _prisma_migrations WHERE migration_name IN (${MIGRATIONS.map(() => '?').join(',')})`, ...MIGRATIONS)
		: [];
	// Para o --restaurar desfazer exatamente a anotação e o tipo deduzido.
	dados.anotados = semTipo.map((o) => {
		const cam = caminho(o);
		return {
			id: o.id,
			tipo_deduzido: TIPO_DA_CATEGORIA[o.categoria_id] ?? TIPO.outros,
			observacoes_original: o.observacoes,
			observacoes_anotada: cam ? `[Catálogo: ${cam}]\n${o.observacoes}` : o.observacoes,
		};
	});
	mkdirSync('backups', { recursive: true });
	const arquivo = path.join('backups', `rollback-modernizacao_${dados.gerado_em.replace(/[:.]/g, '-')}.json`);
	writeFileSync(arquivo, JSON.stringify(dados, (_, v) => (typeof v === 'bigint' ? Number(v) : v), 1));
	// Confere que o arquivo relido tem o mesmo conteúdo antes de apagar qualquer coisa.
	const relido = JSON.parse(readFileSync(arquivo, 'utf8'));
	for (const [t, linhas] of Object.entries(dados.tabelas)) {
		if (relido.tabelas[t]?.length !== linhas.length) throw new Error(`backup incompleto em ${t}; nada foi removido`);
	}
	return { arquivo, dados };
}

async function rollback() {
	const { aplicadas, semTipo } = await resumo();
	const temAlgo = aplicadas.length || (await existeTabela('categorias')) || (await existeColuna('ordens', 'fora_catalogo'));
	if (!temAlgo) {
		console.log('\nNada a desfazer: o banco já está no esquema anterior à modernização.');
		return;
	}
	if (!executar) {
		console.log('\nNenhuma alteração feita. Para executar: --executar --confirmo');
		return;
	}
	if (!confirmado) throw new Error('para executar, passe também --confirmo');
	const outros = await q('SELECT id FROM tipos_chamado WHERE id = ?', TIPO.outros);
	if (!outros.length) throw new Error('tipo "Outros" não encontrado; não dá para dar tipo aos chamados do catálogo');

	passo('Salvando os dados da versão nova em arquivo');
	const { arquivo, dados } = await gerarBackup(semTipo);
	console.log(`    ${arquivo}`);

	passo(`Dando tipo antigo e anotando a descrição de ${dados.anotados.length} chamado(s) do catálogo`);
	for (const a of dados.anotados) {
		await x('UPDATE ordens SET tipo_id = ?, observacoes = ? WHERE id = ? AND tipo_id IS NULL', a.tipo_deduzido, a.observacoes_anotada, a.id);
	}
	const restantes = n((await q('SELECT COUNT(*) AS c FROM ordens WHERE tipo_id IS NULL'))[0].c);
	if (restantes) throw new Error(`${restantes} chamado(s) continuam sem tipo (abertos durante o rollback?). Rode o script de novo.`);

	// Cada passo confere se ainda há o que fazer: se algo falhar no meio
	// (MySQL não desfaz DDL), é só rodar o script de novo.
	passo('Removendo tabelas de salas dos chamados, anexos, mensagens, histórico de status e auditoria');
	for (const t of TABELAS_FILHAS) if (await existeTabela(t)) await x(`DROP TABLE \`${t}\``);

	passo('Removendo colunas novas de ordens e servicos');
	for (const fk of FKS_ORDENS) if (await existeFk('ordens', fk)) await x(`ALTER TABLE ordens DROP FOREIGN KEY \`${fk}\``);
	for (const c of COLUNAS_ORDENS) if (await existeColuna('ordens', c)) await x(`ALTER TABLE ordens DROP COLUMN \`${c}\``);
	for (const i of INDICES_ORDENS) if (await existeIndice('ordens', i)) await x(`DROP INDEX \`${i}\` ON ordens`);
	await x('ALTER TABLE ordens MODIFY `tipo_id` VARCHAR(191) NOT NULL');
	if (await existeColuna('servicos', 'protocolo_acionamento')) await x('ALTER TABLE servicos DROP COLUMN `protocolo_acionamento`');

	passo('Removendo catálogo, salas e andares');
	for (const t of TABELAS_CATALOGO) if (await existeTabela(t)) await x(`DROP TABLE \`${t}\``);

	passo('Tirando as migrations do registro do Prisma');
	await x(`DELETE FROM _prisma_migrations WHERE migration_name IN (${MIGRATIONS.map(() => '?').join(',')})`, ...MIGRATIONS);

	console.log(`\nRollback do banco concluído. Dados da versão nova salvos em ${arquivo}`);
	console.log('O tipo Telefonia continua desativado (decisão de 10/12/2026); reative pela tela de tipos, se precisar.');
	console.log('Arquivos de anexos continuam no disco (UPLOAD_DIR); não foram apagados.');
}

const ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/;
const valor = (v) => (typeof v === 'string' && ISO.test(v) ? new Date(v) : v);

async function inserir(t, linhas, atualizar) {
	for (const l of linhas) {
		const cols = Object.keys(l);
		const sql = `INSERT ${atualizar ? '' : 'IGNORE '}INTO \`${t}\` (${cols.map((c) => `\`${c}\``).join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`
			+ (atualizar ? ` ON DUPLICATE KEY UPDATE ${cols.filter((c) => c !== 'id').map((c) => `\`${c}\` = VALUES(\`${c}\`)`).join(', ')}` : '');
		await x(sql, ...cols.map((c) => valor(l[c])));
	}
}

async function restaurarBackup(arquivo) {
	const dados = JSON.parse(readFileSync(arquivo, 'utf8'));
	const aplicadas = await migrationsAplicadas();
	const faltando = MIGRATIONS.filter((m) => !aplicadas.includes(m));
	if (faltando.length) throw new Error(`reaplique as migrations antes (npx prisma migrate deploy). Faltando: ${faltando.join(', ')}`);
	const total = Object.values(dados.tabelas).reduce((s, l) => s + l.length, 0);
	console.log(`Arquivo de ${dados.gerado_em}: ${total} registro(s) em tabelas, ${dados.ordens.length} chamado(s) com dados da versão nova.`);
	if (!confirmado) {
		console.log('Nenhuma alteração feita. Para restaurar: --restaurar <arquivo> --confirmo');
		return;
	}

	passo('Catálogo, andares e salas (mantém o que já existir com o mesmo id, atualizando os campos)');
	for (const t of [...TABELAS_CATALOGO].reverse()) await inserir(t, dados.tabelas[t] ?? [], true);

	passo('Classificação, sala e frente dos chamados');
	let ordens = 0;
	for (const o of dados.ordens) {
		const cols = COLUNAS_ORDENS.filter((c) => c in o);
		if (!cols.length) continue;
		const r = await x(
			`UPDATE ordens SET ${cols.map((c) => `\`${c}\` = ?`).join(', ')} WHERE id = ?`,
			...cols.map((c) => (c === 'fora_catalogo' ? Boolean(o[c]) : o[c])), o.id,
		);
		ordens += n(r);
	}
	console.log(`    ${ordens} chamado(s) atualizados`);

	passo('Desfazendo o tipo deduzido e a anotação na descrição');
	let anotados = 0;
	for (const a of dados.anotados ?? []) {
		// Só mexe se o chamado ainda está como o rollback deixou.
		anotados += n(await x('UPDATE ordens SET tipo_id = NULL, observacoes = ? WHERE id = ? AND tipo_id = ? AND observacoes = ?', a.observacoes_original, a.id, a.tipo_deduzido, a.observacoes_anotada));
	}
	console.log(`    ${anotados} de ${(dados.anotados ?? []).length} chamado(s)`);

	for (const s of dados.servicos ?? []) await x('UPDATE servicos SET protocolo_acionamento = ? WHERE id = ?', s.protocolo_acionamento, s.id);

	passo('Salas de cada chamado, mensagens, anexos, histórico de status e auditoria');
	for (const t of TABELAS_FILHAS) {
		// INSERT IGNORE: o que já existir (ou apontar para algo que sumiu) é pulado.
		const linhas = dados.tabelas[t] ?? [];
		await inserir(t, linhas, false);
		console.log(`    ${t}: ${linhas.length}`);
	}
	console.log('\nRestauração concluída.');
}

try {
	if (restaurar) await restaurarBackup(restaurar);
	else await rollback();
} catch (e) {
	console.error(`\nERRO: ${e.message?.trim() || e}`);
	if (e.meta) console.error(e.meta);
	process.exitCode = 1;
} finally {
	await prisma.$disconnect();
}
