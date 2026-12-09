// Nível 2 (cálculo): regras do backup sem tela. Roda com: node tests/test_backup.mjs
// Simula dois PCs (números de partida diferentes) e um perfil vindo da 0.1.27.
import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';

const codigo = fs.readFileSync(new URL('../web/meusdados.js', import.meta.url), 'utf8');
function pc(mapa) {
  const mem = new Map();
  const localStorage = { getItem: (k) => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k), key: (i) => [...mem.keys()][i], get length() { return mem.size; } };
  const ctx = { localStorage, sessionStorage: { getItem: () => null, setItem() {}, removeItem() {} }, console, JSON, Date, Math, Promise, Set, Map, Object, Array, String, Number, RegExp, Error, URL,
    setTimeout: () => 0, setInterval: () => 0, location: { reload() {} }, CSS: { escape: (s) => s },
    fetch: async (u) => ({ json: async () => (u === '/api/assinaturas' ? { mapa } : u === '/api/estado' ? { versao: '0.1.28' } : {}) }),
    dash: { draw() {}, data: () => ({ status: 'missing' }) }, document: { querySelector: () => null, body: { append() {} }, createElement: () => ({ setAttribute() {}, remove() {} }) } };
  ctx.window = ctx; vm.createContext(ctx); vm.runInContext(codigo, ctx);
  return { ctx, ls: localStorage, md: ctx.csMeusDados, le: (k) => JSON.parse(localStorage.getItem(k)) };
}
const SIG = { d2: '206157899-b2da659255cd495e', nk: '251233499-7e60800032cc3bb1' };
const mapaA = { 1: { sig: SIG.d2, mapa: 'Dust2', data: '27/11', placar: '13-7', partida_id: '111' }, 2: { sig: SIG.nk, mapa: 'Nuke', data: '28/11', placar: '9-13', partida_id: '222' } };
let n = 0; const ok = (t) => { n++; console.log('ok', t); };

// ---- PC A, perfil como a 0.1.27 deixava
const A = pc(mapaA);
const perfil = {
  'cs-metas': [{ k: 'op:flash', alvo: 60, criada: 1 }],
  'cs-playlists-v1': [{ id: 'P1', nome: 'Entradas', em: 'x', itens: [{ k: 2, r: 15, t: 20, rot: 'smoke' }, { k: 1, r: 6, t: 9, rot: 'flash' }] }],
  'cs-recortes': [{ nome: 'Fundo', cr: { mapa: 'Dust2', lado: 'TR', f: [] } }],
  cs_apelidos_v1: { de_dust2: { Pit: 'Buraco' } },
  'cs-acertos': [{ partida: 1, r: 6, t: 9, tipo: 'flash', nota: 'Ação boa', em: 5 }, { partida: 2, r: 6, t: 9, tipo: 'flash', nota: 'Ação boa', em: 5 }],
  'cs-pares-ab': [{ id: 'AB1', nome: 'par', tipo: 'gran', a: { k: 1, r: 6, gid: '30057:401' }, b: { k: 2, r: 6, gid: '30057:401' } }],
  'cs-faceit-chave': 'SEGREDO',
};
for (const [k, v] of Object.entries(perfil)) A.ls.setItem(k, JSON.stringify(v));
const antes = new Map([...Object.keys(perfil)].map((k) => [k, A.ls.getItem(k)]));
await A.md.carregaMapa(); await A.md.religa();
for (const [k, v] of antes) assert.equal(A.ls.getItem(k), v, `a atualização mexeu em ${k}`);
ok('perfil da 0.1.27 continua igual depois de abrir a versão nova');

const bk = JSON.parse(JSON.stringify(A.md.montaBackup()));
const txt = JSON.stringify(bk);
assert(!txt.includes('SEGREDO') && !('cs-faceit-chave' in bk.categorias));
assert.equal(bk.formato, 'analisador-cs2-backup'); assert(bk.criado_em && bk.versao_formato === 1);
ok('backup sem credenciais, com versão do formato e data');

const ac = bk.categorias['cs-acertos'];
assert.notEqual(ac[0].partida, ac[1].partida); assert.equal(ac[0].partida, '@p:' + SIG.d2); assert.equal(ac[1].partida, '@p:' + SIG.nk);
assert.equal(bk.categorias['cs-pares-ab'][0].a.k, '@p:' + SIG.d2); assert.equal(bk.categorias['cs-pares-ab'][0].b.k, '@p:' + SIG.nk);
ok('mesmo round, tempo e lançador em partidas diferentes ficam separados');

// ---- PC B: só o Dust2, com outro número (7)
const B = pc({ 7: { sig: SIG.d2, mapa: 'Dust2', partida_id: '111' } });
await B.md.carregaMapa();
let plano = B.md.planeja(bk); B.md.gravaTudo(B.md.aplicaEmMemoria(plano));
assert.deepEqual(B.le('cs-playlists-v1')[0].itens.map((i) => [i.k, i.rot]), [['@p:' + SIG.nk, 'smoke'], [7, 'flash']]);
assert.equal(B.le('cs-acertos').length, 1); assert.equal(B.le('cs-acertos')[0].partida, 7);
assert.equal(B.le('cs_apelidos_v1').de_dust2.Pit, 'Buraco');
assert.equal(B.le('cs-dados-pendentes').itens.length, 2); // acerto do Nuke e o par A/B esperam a demo
ok('restaurar em outro PC: ordem da playlist mantida, partida que falta fica aguardando');

const fotografia = JSON.stringify([...Array(B.ls.length)].map((_, i) => [B.ls.key(i), B.ls.getItem(B.ls.key(i))]));
plano = B.md.planeja(bk); B.md.gravaTudo(B.md.aplicaEmMemoria(plano));
assert.equal(JSON.stringify([...Array(B.ls.length)].map((_, i) => [B.ls.key(i), B.ls.getItem(B.ls.key(i))])), fotografia);
ok('importar o mesmo arquivo de novo não duplica nada');

// a demo do Nuke chega de outra pasta: mesma partida, outro arquivo (assinatura diferente, mesmo id da partida)
const B2 = pc({ 7: { sig: SIG.d2, mapa: 'Dust2', partida_id: '111' }, 8: { sig: 'outro-arquivo', mapa: 'Nuke', partida_id: '222' } });
for (let i = 0; i < B.ls.length; i++) B2.ls.setItem(B.ls.key(i), B.ls.getItem(B.ls.key(i)));
await B2.md.carregaMapa(); await B2.md.religa();
assert.deepEqual(B2.le('cs-playlists-v1')[0].itens.map((i) => i.k), [8, 7]);
assert.deepEqual(B2.le('cs-acertos').map((a) => a.partida).sort(), [7, 8]);
assert.deepEqual([B2.le('cs-pares-ab')[0].a.k, B2.le('cs-pares-ab')[0].b.k], [7, 8]);
assert.equal(B2.le('cs-dados-pendentes').itens.length, 0);
ok('religa quando a partida chega, mesmo de outra pasta');

// falha no meio da gravação: nada muda
const C = pc(mapaA); C.ls.setItem('cs-metas', '[]'); await C.md.carregaMapa();
const p2 = C.md.planeja(bk); const novos = C.md.aplicaEmMemoria(p2);
C.ctx.__csFalhaNoMeio = true;
assert.throws(() => C.md.gravaTudo(novos)); assert.equal(C.ls.getItem('cs-metas'), '[]'); assert.equal(C.ls.getItem('cs-playlists-v1'), null);
ok('falha no meio preserva o estado anterior');

assert.throws(() => C.md.planeja({ formato: 'x' })); assert.throws(() => C.md.planeja({ ...bk, categorias: { 'cs-playlists-v1': {} } }));
ok('arquivo inválido é recusado inteiro antes de aplicar');
console.log(n, 'testes de backup passaram');
