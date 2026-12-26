// Meta de troca na tela (web/evidencia.js, csEvMeta 'troca'): denominador, motivos agregados e rótulos.
// Exemplos anônimos mínimos; sem dados pessoais.   node tests/test_meta_troca.cjs
const vm = require('node:vm'), fs = require('node:fs'), path = require('node:path')
const ctx = { window: {}, console, dash: { data: () => ({ status: 'ok', data: [] }) } }; ctx.window.dash = ctx.dash
vm.runInNewContext(fs.readFileSync(path.join(__dirname, '..', 'web', 'evidencia.js'), 'utf8'), ctx)
// caminho real da tela: casosOp('troca') extraído de web/app.js (o mesmo texto que roda no painel)
const APP = fs.readFileSync(path.join(__dirname, '..', 'web', 'app.js'), 'utf8')
const i0 = APP.indexOf('  function casosOp(k) {'), i1 = APP.indexOf('  const LST =', i0)
if (i0 < 0 || i1 < 0) throw Error('casosOp não localizado em web/app.js')
let OPS = []
Object.assign(ctx, { ord: () => ({}), crCh: (o) => `${o.partida}/${o.r}` })
ctx.dash.data = (k) => ({ status: 'ok', data: k === 'oportunidades' ? OPS : [] })
vm.runInNewContext(APP.slice(i0, i1) + '\nwindow.casosOpTeste = casosOp;', ctx)
const tela = (ops) => { OPS = ops; const cs = ctx.window.casosOpTeste('troca'); return { cs, m: ctx.window.csEvMeta('troca', { alvo: 60 }, { usa: cs, dep: cs, ant: [], fora: cs.fora }) } }
let falhas = 0
const ok = (c, nome, extra) => { console.log((c ? 'OK   ' : 'FALHA') + ' ' + nome + (c ? '' : '  ' + JSON.stringify(extra))); if (!c) falhas++ }
const caso = (o) => ({ partida: 1, r: 1, t: 10, colega: 'c', mapa: '', ...o })
// mesmo caminho da tela (casosOp em app.js): casos usáveis passam por csCasoTroca; os de fora vão inteiros
const meta = (usa, fora = []) => { const u = usa.map((o) => ({ ...ctx.window.csCasoTroca({ colega: 'c', dist: 1, dz: 0, ...o }), mapa: '' })); return ctx.window.csEvMeta('troca', { alvo: 60 }, { usa: u, dep: u, ant: [], fora }) }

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

// caminho da tela: campos novos chegam ao funil e ao texto do caso (achado do Code Review, rodada 2)
const c1 = ctx.window.csCasoTroca({ partida: 1, r: 1, t: 10, colega: 'c', dist: 2, dz: 0, t_viu: 1, status: 'erro', estado: 'condicao', cobertura: 'parcial', t_lacuna: 0, n_desconhecidas: 1, n_amostras: 9, motivo: 'sem troca sua em até 5 s' })
ok(c1.cobertura === 'parcial' && c1.t_lacuna === 0 && c1.n_desconhecidas === 1 && /cobertura parcial: sem dado a \+0,000 s; 1 amostra/.test(c1.txt), 'caso da tela leva cobertura, t_lacuna e n_desconhecidas (e mostra no texto)', c1)
const c2 = ctx.window.csCasoTroca({ partida: 1, r: 2, t: 10, colega: 'c', dist: 2, dz: 0, t_viu: 0.125, status: 'inconc', estado: 'condicao', pareamento: 'incerto', resposta_sua: true, t_resposta_sua: 0.5, motivo: 'troca não verificável: x' })
ok(c2.pareamento === 'incerto' && c2.resposta_sua === true && c2.t_resposta_sua === 0.5, 'caso da tela leva pareamento e a sua resposta', c2)
m = meta([{ partida: 1, r: 1, t: 10, t_viu: 1, status: 'erro', estado: 'condicao', cobertura: 'parcial', t_lacuna: 0, n_desconhecidas: 1, motivo: 'sem troca sua em até 5 s' },
  { partida: 1, r: 2, t: 10, t_viu: 0.125, status: 'inconc', estado: 'condicao', pareamento: 'incerto', resposta_sua: true, motivo: 'troca não verificável: x (você eliminou o assassino a +0,5 s)' },
  { partida: 1, r: 3, t: 10, t_viu: 0.125, status: 'ok', estado: 'condicao', trocou: true, cobertura: 'completa', motivo: 'trocou em 0,5 s' }])
ok(m.num === 1 && m.den === 2 && m.categorias.some((c) => /não verificável/.test(c.rot) && c.n === 1 && /1 com eliminação sua/.test(c.def))
   && m.categorias.some((c) => /1 com cobertura parcial/.test(c.def)) && m.excluidos.length === 1 && /não verificável \(falta/.test(m.excluidos[0].motivo),
   'funil pelo caminho da tela: não verificável, cobertura parcial e motivo agregado', { num: m.num, den: m.den, cats: m.categorias, ex: m.excluidos })

// R2-B: triestado, tick e tempos atravessam a tela (casosOp real)
let z = tela([caso({ colega: 'c', dist: 3, dz: 0, status: 'inconc', estado: 'condicao', pareamento: 'incerto', trocada: null, vingada_sem_par: null, trocou: false,
  resposta_sua: true, t_resposta_sua: 0.5, tick: 640, motivo_pareamento: 'x', motivo: 'troca não verificável: x' }),
  caso({ r: 2, colega: 'c', dist: 3, dz: 0, status: 'ok', estado: 'condicao', pareamento: 'confiavel', trocada: true, vingada_sem_par: false, trocou: true,
  t_troca: 0.5, dt_troca: 0.5, tick: 900, t_viu: 0.125, motivo: 'trocou em 0,5 s' })])
const ci = z.cs.find((c) => c.r === 1), co = z.cs.find((c) => c.r === 2)
ok(ci && ci.trocada === null && ci.vingada_sem_par === null && ci.tick === 640 && ci.t_real === 10 && ci.t === 7, 'tela: desconhecido segue null; tick e instante real separados do recuo do Replay', ci)
ok(co && co.trocada === true && co.vingada_sem_par === false && co.t_troca === 0.5 && co.dt_troca === 0.5, 'tela: confirmado segue true/false, com o tempo oficial da troca', co)

// R2-A: troca oficial sua com condição indeterminada aparece no caso, na lista final e no funil, sem pontuar
z = tela([caso({ colega: 'c', dist: 3, dz: 0, status: 'inconc', estado: 'indeterminado', causa: 'ordem_incerta', trocou: true, trocada: true, trocada_por: 'voce',
  pareamento: 'confiavel', resposta_sua: true, t_resposta_sua: 0.5, t_troca: 0.5, cobertura: 'insuficiente', t_lacuna: 0.5, n_desconhecidas: 1,
  motivo: 'marca no mesmo tick de uma eliminação: ordem não comprovada' })])
ok(z.m.num === 0 && z.m.den === 0, 'troca sua com condição indeterminada não pontua', [z.m.num, z.m.den])
ok(/troca oficial realizada por você em 0,5 s/.test(z.cs[0].txt) && /fora da meta/.test(z.cs[0].txt), 'texto do caso mostra a troca oficial e o tempo', z.cs[0].txt)
const linhaInc = z.m.incompletos.find((c) => c.k === 1 && c.r === 1)
ok(linhaInc && linhaInc.t === 10 && /troca oficial realizada por você em 0,5 s/.test(linhaInc.rot) && /ordem não comprovada/.test(linhaInc.rot), 'linha final dos incompletos: troca oficial, tempo e a incerteza da condição', linhaInc)
ok(z.m.categorias.some((c) => /troca oficial sua com condição indeterminada/i.test(c.rot) && c.n === 1), 'funil mostra a troca com condição indeterminada', z.m.categorias)
ok(z.m.categorias.some((c) => /^Trocas oficiais suas/.test(c.rot) && c.n === 1), 'funil fecha o total de trocas oficiais suas', z.m.categorias)
// sem t_troca (dado antigo), usa o abate bruto registrado, dito como fato
z = tela([caso({ colega: 'c', dist: 3, dz: 0, status: 'inconc', estado: 'indeterminado', trocou: true, trocada_por: 'voce', resposta_sua: true, t_resposta_sua: 0.5, motivo: 'm' })])
ok(/troca oficial realizada por você \(seu abate a \+0,5 s\)/.test(z.cs[0].txt), 'sem o tempo oficial, mostra o abate bruto como fato', z.cs[0].txt)
// amostra real anonimizada (opcional): 12 trocas oficiais = 4 na meta + 7 fora + 1 indeterminada
if (process.argv[2]) {
  const O = JSON.parse(fs.readFileSync(path.resolve(process.argv[2]), 'utf8')); z = tela(O)
  const tot = z.m.categorias.find((c) => /^Trocas oficiais suas/.test(c.rot)), soma = z.m.excluidos.reduce((n, e) => n + e.n, 0)
  ok(z.m.num === 4 && z.m.den === 7 && soma + z.m.den === O.length && tot && tot.n === 12, 'amostra real: 4/7, 139 linhas e 12 trocas oficiais', { num: z.m.num, den: z.m.den, soma, tot })
  const c = z.cs.find((o) => +o.partida === 5 && +o.r === 15 && o.trocou), ic = z.m.incompletos.find((o) => +o.k === 5 && +o.r === 15 && Math.abs(o.t - 56.38) < 0.001)
  ok(c && /troca oficial realizada por você/.test(c.txt) && ic && /troca oficial realizada por você/.test(ic.rot), 'amostra real: P5 R15 mostra a troca no caso e na lista final', { c: c && c.txt, ic: ic && ic.rot })
}

// R2-D: causas distintas por campo estruturado (versão antiga × dado atual incompleto; vida × leitura da marca)
z = tela([caso({ colega: 'c', dist: 3, dz: 0, status: 'pendente', estado: 'so_plano', causa: 'versao_antiga', motivo: 'colega a 3 m no plano; aguardando reanálise' }),
  caso({ r: 2, colega: 'c', dist: 3, dz: null, status: 'fora', estado: 'so_plano', causa: 'altura_ausente', motivo: 'colega a 3 m no plano; falta conferir a altura (andar)' }),
  caso({ r: 3, colega: 'c', dist: 3, dz: 0, status: 'inconc', estado: 'indeterminado', causa: 'leitura_marca_incompleta', cobertura: 'insuficiente', motivo: 'a leitura ficou incompleta (sem dado a +0,125 s)' }),
  caso({ r: 4, colega: 'c', dist: 3, dz: 0, status: 'inconc', estado: 'indeterminado', causa: 'vida_desconhecida', cobertura: 'completa', motivo: 'sua vida no instante da morte do colega é desconhecida' }),
  caso({ r: 5, colega: 'c', dist: 3, dz: 0, status: 'inconc', estado: 'indeterminado', causa: 'leitura_marca_incompleta', cobertura: 'insuficiente', motivo: 'a leitura ficou incompleta (sem dado a +2,5 s)' })])
const ex = Object.fromEntries(z.m.excluidos.map((e) => [e.motivo, e.n]))
ok(z.m.excluidos.length === 4, 'quatro causas distintas, agregadas sem depender dos tempos no texto', z.m.excluidos)
ok(Object.keys(ex).some((k) => /versão anterior/.test(k)) && Object.keys(ex).some((k) => /altura ausente/.test(k)), 'versão antiga pendente separada de altura ausente na leitura atual', ex)
ok(Object.entries(ex).some(([k, n]) => /vida/.test(k) && n === 1) && Object.entries(ex).some(([k, n]) => /leitura da marca/.test(k) && n === 2), 'vida desconhecida separada da leitura da marca', ex)
ok(z.m.excluidos.reduce((n, e) => n + e.n, 0) + z.m.den === 5, 'totais fecham com as exclusões', z.m.excluidos)
ok(/1 com a sua vida desconhecida/.test(z.m.categorias[0].def), 'primeiro estágio não afirma "você vivo" sem evidência', z.m.categorias[0])
// sem o campo causa (dado gravado antes), a causa vem de campos estruturados, não do texto
z = tela([caso({ colega: 'c', dist: 3, dz: 0, status: 'pendente', estado: 'so_plano', motivo: 'x' }), caso({ r: 2, colega: 'c', dist: 3, dz: 0, status: 'fora', estado: 'so_plano', motivo: 'y' }),
  caso({ r: 3, colega: 'c', dist: 3, dz: 0, status: 'inconc', estado: 'indeterminado', cobertura: 'insuficiente', motivo: 'z' }), caso({ r: 4, colega: 'c', dist: 3, dz: 0, status: 'inconc', estado: 'indeterminado', cobertura: 'completa', motivo: 'w' })])
ok(z.m.excluidos.length === 4, 'sem o campo causa: deriva por status, estado e cobertura', z.m.excluidos)

// ponto 5: oportunidade interrompida por causa conhecida e abate fora do recorte (fato à parte)
z = tela([caso({ colega: 'c', dist: 3, dz: 0, status: 'fora', estado: 'condicao', causa: 'assassino_eliminado_sem_troca', interrompida: 'mundo', trocada: false, motivo: 'o assassino foi eliminado pelo mundo: queda ou bomba antes de uma resposta sua' }),
  caso({ r: 2, colega: 'c', dist: 3, dz: 0, status: 'erro', estado: 'condicao', causa: 'condicao', t_viu: 0, t_abate_seu_fora_recorte: 0.4, resposta_sua: false, motivo: 'sem troca sua em até 5 s' })])
ok(z.m.den === 1 && z.m.excluidos.some((e) => /interrompida/.test(e.motivo) && e.n === 1), 'interrompida por causa conhecida: fora da conta, motivo agregado', z.m.excluidos)
ok(z.m.categorias.some((c) => /interrompida/.test(c.rot) && c.n === 1 && /1 interrompida/.test(c.def)), 'funil explica a interrompida (o estágio fecha)', z.m.categorias)
ok(/seu abate do assassino a \+0,4 s, depois do fim do round \(fato à parte, não é resposta\)/.test(z.cs.find((c) => c.r === 2).txt), 'abate fora do recorte aparece como fato à parte', z.cs.find((c) => c.r === 2).txt)

// partida da versão antiga (linhas de _oportunidades_plano, sem dz): rótulo de versão antiga, nunca "dado atual incompleto"
z = tela([{ partida: 9, r: 1, t: 10, colega: 'c', assassino: 'a', dist: 22, andar_incerto: false, estado: 'so_plano', status: 'fora', motivo: 'colega a mais de 15 m de você' },
  { partida: 9, r: 2, t: 10, colega: 'c', assassino: 'a', dist: null, andar_incerto: false, estado: 'so_plano', status: 'inconc', motivo: 'sem a posição do colega' },
  { partida: 9, r: 3, t: 10, colega: 'c', assassino: 'a', dist: 3, andar_incerto: false, estado: 'so_plano', status: 'pendente', condicao: null, causa: 'versao_antiga', motivo: 'aguardando reanálise' }])
ok(z.m.excluidos.length === 1 && /versão anterior/.test(z.m.excluidos[0].motivo) && z.m.excluidos[0].n === 3, 'versão antiga sem causa: agrupada como aguardando reanálise', z.m.excluidos)
// troca oficial em partida antiga: entra no total, separada de "fora da condição"
z = tela([{ partida: 9, r: 1, t: 1, colega: 'c1', assassino: 'a', dist: 1, andar_incerto: false, estado: 'so_plano', status: 'pendente', causa: 'versao_antiga', trocou: false, motivo: 'm' },
  { partida: 9, r: 1, t: 2, colega: 'c2', assassino: 'a', dist: 1, andar_incerto: false, estado: 'so_plano', status: 'pendente', causa: 'versao_antiga', trocou: true, motivo: 'm' }])
const totA = z.m.categorias.find((c) => /^Trocas oficiais suas/.test(c.rot))
ok(totA && totA.n === 1 && /0 fora da condição/.test(totA.def) && /1 em partida aguardando reanálise/.test(totA.def), 'troca de partida antiga: contada uma vez e separada de "fora da condição"', totA)

// R3-G: trocas oficiais fora da meta em grupos exclusivos (versão antiga · indeterminada na leitura atual · fora da condição)
const tb = { partida: 1, t: 10, colega: 'c', dist: 3, trocou: true, trocada: true, trocada_por: 'voce', t_troca: 0.5, pareamento: 'confiavel' }
z = tela([{ ...tb, partida: 1, r: 1, t: 10, status: 'fora', estado: 'so_plano', causa: 'altura_ausente', dz: null, proveniencia: 'atual', motivo: 'falta a altura' },
  { ...tb, partida: 9, r: 2, t: 10, status: 'pendente', estado: 'so_plano', causa: 'versao_antiga', proveniencia: 'legado', motivo: 'aguardando reanálise' },
  { ...tb, partida: 9, r: 3, t: 10, status: 'inconc', estado: 'so_plano', causa: 'versao_antiga', proveniencia: 'legado', dist: null, motivo: 'sem a posição do colega' },
  { ...tb, partida: 1, r: 4, t: 10, status: 'fora', estado: 'tardia', causa: 'tardia', dz: 0, proveniencia: 'atual', motivo: 'marca tardia' },
  { ...tb, partida: 1, r: 5, t: 10, status: 'fora', estado: 'so_plano', causa: 'marca_nao_lida', dz: 0, proveniencia: 'atual', motivo: 'marca não lida' }])
const tg = z.m.categorias.find((c) => /^Trocas oficiais suas/.test(c.rot))
ok(tg && tg.n === 5 && /0 na meta · 1 fora da condição · 2 com condição indeterminada · 2 em partida aguardando reanálise/.test(tg.def) && z.m.den === 0,
  'grupos exclusivos: atual sem altura ou sem marca lida = indeterminada; antiga pendente e antiga sem posição = aguardando reanálise; tardia = fora', tg)
ok(z.m.categorias.some((c) => /condição indeterminada/.test(c.rot) && c.n === 2), 'categoria indeterminada fecha com o total', z.m.categorias)
// sem o campo proveniencia (dado gravado antes): so_plano sem dz é versão antiga, com dz é leitura atual
z = tela([{ ...tb, r: 1, status: 'fora', estado: 'so_plano', causa: 'altura_ausente', dz: null, motivo: 'm' }, { ...tb, r: 2, status: 'pendente', estado: 'so_plano', causa: 'versao_antiga', motivo: 'm' }])
ok(/1 com condição indeterminada · 1 em partida aguardando reanálise/.test(z.m.categorias.find((c) => /^Trocas oficiais suas/.test(c.rot)).def), 'sem proveniência: deriva por dz e status', z.m.categorias)
// R3-H: fatos na linha final, sem repetir e sem pontuar
z = tela([{ ...tb, r: 1, status: 'fora', estado: 'outro_nivel', causa: 'outro_nivel', dz: 3, motivo: 'outro andar' },
  { colega: 'c', r: 2, t: 10, dist: 3, dz: 0, status: 'fora', estado: 'tardia', causa: 'tardia', trocou: false, t_abate_seu_fora_recorte: 0.8, motivo: 'marca tardia' },
  { colega: 'c', r: 3, t: 10, dist: 3, dz: 0, status: 'inconc', estado: 'indeterminado', causa: 'ordem_incerta', trocou: false, t_abate_seu_fora_recorte: 0.8, motivo: 'ordem não comprovada' },
  { colega: 'c', r: 4, t: 10, dist: 30, status: 'fora', estado: 'longe', causa: 'longe', trocou: false, t_abate_seu_fora_recorte: 1.2, motivo: 'longe' }])
const lf = (r) => z.m.incompletos.filter((c) => +c.r === r)
ok(lf(1).length === 1 && /troca oficial realizada por você em 0,5 s \(fora da meta\)/.test(lf(1)[0].rot) && lf(1)[0].t === 10, 'linha final de fora: troca oficial com tempo, no instante real', lf(1))
ok([2, 3].every((r) => lf(r).length === 1 && /seu abate do assassino a \+0,8 s, depois do fim do round \(fato à parte, não é resposta\)/.test(lf(r)[0].rot)), 'abate fora do recorte na linha final (fora e inconc)', z.m.incompletos)
ok(lf(4).length === 1 && /\+1,2 s/.test(lf(4)[0].rot), 'linha longe com abate fora do recorte não fica invisível', z.m.incompletos)
ok(z.m.incompletos.every((c) => (c.rot.match(/troca oficial/g) || []).length <= 1 && (c.rot.match(/fim do round/g) || []).length <= 1) && z.m.den === 0, 'fatos não se repetem e não pontuam', z.m.incompletos)
if (process.argv[2]) {
  const O = JSON.parse(fs.readFileSync(path.resolve(process.argv[2]), 'utf8')); z = tela(O)
  const fo = O.filter((o) => o.trocou === true && o.status === 'fora').map((o) => z.m.incompletos.find((c) => +c.k === +o.partida && +c.r === +o.r && Math.abs(c.t - o.t) < 0.001))
  ok(fo.length === 7 && fo.every((c) => c && /troca oficial realizada por você em [\d,]+ s \(fora da meta\)/.test(c.rot)), 'amostra real: as 7 trocas fora da condição explícitas na linha final', fo.map((c) => c && c.rot))
}

console.log(`\n${falhas} falha(s)`)
process.exitCode = falhas ? 1 : 0
