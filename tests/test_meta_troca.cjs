// Meta de troca na tela (web/evidencia.js, csEvMeta 'troca'): denominador, motivos agregados e rótulos.
// Exemplos anônimos mínimos; sem dados pessoais.   node tests/test_meta_troca.cjs
const vm = require('node:vm'), fs = require('node:fs'), path = require('node:path')
const ctx = { window: {}, console, dash: { data: () => ({ status: 'ok', data: [] }) } }; ctx.window.dash = ctx.dash
vm.runInNewContext(fs.readFileSync(path.join(__dirname, '..', 'web', 'evidencia.js'), 'utf8'), ctx)
let falhas = 0
const ok = (c, nome, extra) => { console.log((c ? 'OK   ' : 'FALHA') + ' ' + nome + (c ? '' : '  ' + JSON.stringify(extra))); if (!c) falhas++ }
const caso = (o) => ({ partida: 1, r: 1, t: 10, colega: 'c', mapa: '', ...o })
const meta = (usa, fora = []) => ctx.window.csEvMeta('troca', { alvo: 60 }, { usa, dep: usa, ant: [], fora })

// rótulo da primeira categoria e agregação (achados anteriores, mantidos)
let m = meta([caso({ estado: 'indeterminado', status: 'inconc', motivo: 'sem dado a +0,125 s' }), caso({ r: 2, estado: 'indeterminado', status: 'inconc', motivo: 'sem dado a +0,5 s' })],
  [caso({ estado: 'condicao', status: 'fora', trocada_por: 'aliado', motivo: 'trocada por outro aliado em 0,4 s' }), caso({ r: 2, estado: 'condicao', status: 'fora', trocada_por: 'aliado', motivo: 'trocada por outro aliado em 1,5 s' })])
ok(m.excluidos.length === 2 && m.excluidos.every((e) => e.n === 2) && m.den === 0, 'motivos agregados por rótulo (indeterminado e outro aliado)', m.excluidos)
ok(!/visão conferida/i.test(m.categorias[0].rot), 'primeira categoria sem "visão conferida"', m.categorias[0].rot)

// troca não verificável (pareamento incerto): incerta, fora do denominador, motivo agregado
m = meta([caso({ estado: 'condicao', status: 'inconc', pareamento: 'incerto', resposta_sua: true, motivo: 'troca não verificável: x (você eliminou o assassino a +0,5 s)' }),
  caso({ r: 2, estado: 'condicao', status: 'inconc', pareamento: 'incerto', resposta_sua: false, motivo: 'troca não verificável: y' }),
  caso({ r: 3, estado: 'condicao', status: 'ok', pareamento: 'confiavel', trocou: true })])
ok(m.num === 1 && m.den === 1, 'pareamento incerto fica fora do numerador e do denominador', [m.num, m.den])
ok(m.excluidos.length === 1 && m.excluidos[0].n === 2 && /não verificável/.test(m.excluidos[0].motivo), 'troca não verificável agregada num motivo', m.excluidos)
ok(m.categorias.some((c) => /não verificável/.test(c.rot) && c.n === 2 && /1 com eliminação sua/.test(c.def)), 'funil mostra as não verificáveis e a sua eliminação registrada', m.categorias)

// cobertura parcial × completa: a tela separa e não chama de "leitura completa"
m = meta([caso({ estado: 'condicao', status: 'erro', cobertura: 'parcial', t_lacuna: 0, n_desconhecidas: 1, motivo: 'm' }),
  caso({ r: 2, estado: 'condicao', status: 'ok', trocou: true, cobertura: 'completa', motivo: 'm' }),
  caso({ r: 3, estado: 'indeterminado', status: 'inconc', cobertura: 'insuficiente', motivo: 'm' })])
ok(m.den === 2 && m.num === 1, 'cobertura parcial entra na conta; insuficiente fica fora', [m.num, m.den])
ok(!m.categorias.some((c) => /leitura completa/.test(c.rot)) && m.categorias.some((c) => /1 com cobertura parcial/.test(c.def)), 'funil separa cobertura parcial e não diz "leitura completa"', m.categorias)
ok(!m.categorias.some((c) => /primeira marca/.test(c.rot)), 'funil fala de marca observada, não de primeira marca', m.categorias.map((c) => c.rot))

console.log(`\n${falhas} falha(s)`)
process.exitCode = falhas ? 1 : 0
