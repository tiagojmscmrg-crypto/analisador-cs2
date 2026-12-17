"""SYNQ 1.2.1 (quarta revisão) — paridade entre o servidor (app/synq) e o player (web/js/replay3.js).

Os mesmos casos passam pelas duas implementações e os resultados têm de ser idênticos:
validação do arquivo do Replay (aceita/recusa, motivo, rounds reproduzíveis), estado do plant, duração do round
validada na partida, média em centésimos, leitura de números e o texto do relógio com a duração vinda de cada lado.
O JavaScript é o arquivo real do player, carregado no node (sem a interface). Requer node no PATH.
"""
import json
import os
import random
import shutil
import subprocess
import sys
import unittest

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, RAIZ)
from app import synq  # noqa: E402

HARNESS = r"""
const fs = require('fs'), vm = require('vm');
const s = fs.readFileSync(process.argv[1], 'utf8');
const corta = (ini, fim) => { const a = s.indexOf(ini), b = s.indexOf(fim, a); if (a < 0 || b < 0) throw new Error('trecho não encontrado: ' + ini); return s.slice(a, b); };
const fimFn = (ini) => { const a = s.indexOf(ini); return s.slice(a, s.indexOf('\n}', a) + 2); };
const ctx = { RP_CACHE: new Map(), console };
ctx.window = ctx; ctx.dash = { data: (n) => n === 'rounds_deb' ? { status: 'ok', data: ctx.RD } : { status: 'ok', data: ctx.PKG } };
vm.runInNewContext(corta('const RP_TABELAS', 'function rpValidaPacote(') + fimFn('function rpValidaPacote(') + '\n' + corta('const rpMmss =', 'const rpBool =') + '\nglobalThis.rpNum = rpNum;', ctx);
const casos = JSON.parse(fs.readFileSync(0, 'utf8'));
const out = {};
out.valida = casos.valida.map(([P, k]) => { const v = ctx.rpValidaPacote(P, k); return [v.ok, v.motivo, [...v.rounds].sort((a, b) => a - b)]; });
out.plant = casos.plant.map(([v, m, f]) => { const p = ctx.csEstadoPlant(v, m, f); return [p.estado, p.t]; });
out.duracao = casos.duracao.map((rd) => { ctx.RD = rd; return ctx.csDuracaoRound(1); });
out.media = casos.media.map((vs) => ctx.csMediaCentesimos(vs));
out.num = casos.num.map((v) => { const n = ctx.rpNum(v); return Number.isFinite(n) ? n : (Number.isNaN(n) ? 'NaN' : String(n)); });
out.relogio = casos.relogio.map(([t, rs]) => ctx.csRelogioRef(t, { round_s: rs }).relogio);
process.stdout.write(JSON.stringify(out));
"""


def pacote_base():
    tab = lambda c, v=None: {'c': c, 'v': v or []}  # noqa: E731
    T = {n: tab(['r', 't']) for n in synq.TABELAS_PLAYER}
    q = [[r, 0, 2, 0.0, 0.25, [1, 2], [3, 4], [0, 0], [100, 100]] for r in (1, 2, 3)]
    return {'partida': 1, 'tabelas': T, 'quadros': q}


def variantes():
    import copy
    b = pacote_base()
    V = []
    def v(f):
        P = copy.deepcopy(b)
        r = f(P)
        V.append([P if r is None else r, 1])
    v(lambda P: None)                                                   # válido
    v(lambda P: P['tabelas']['replay_tiros']['v'].append(None))         # linha nula (revisão 4)
    v(lambda P: P['tabelas'].update(extra=None))                        # tabela extra nula (revisão 4)
    v(lambda P: P['tabelas'].update(extra={'c': ['a'], 'v': [[1]]}))    # tabela extra válida: aceita
    v(lambda P: P['tabelas']['replay_util'].update(v=[{'r': 1}]))       # linha que não é lista
    v(lambda P: P['tabelas']['replay_util'].update(c=None))             # colunas ausentes
    v(lambda P: P['tabelas'].pop('replay_traj'))                        # tabela do player ausente
    v(lambda P: P.update(partida=2))                                    # outra partida
    v(lambda P: P.update(partida='1'))                                  # mesma partida em texto
    v(lambda P: P.update(quadros=[]))                                   # sem quadros
    v(lambda P: P['quadros'][0].__setitem__(5, None))                   # quadro quebrado
    v(lambda P: P['quadros'][0].__setitem__(4, 0))                      # dt = 0: só o round 1 sai
    v(lambda P: P['quadros'][1].__setitem__(3, 'x'))                    # t0 inválido: só o round 2 sai
    v(lambda P: P['quadros'][2].__setitem__(0, 2.5))                    # round fracionário
    v(lambda P: P['quadros'][2].__setitem__(0, '3'))                    # round em texto inteiro
    v(lambda P: (P.pop('quadros'), P['tabelas'].update(replay_frames={'c': ['r', 't'], 'v': [[2, 0.0], ['x', 1.0]]})))   # formato antigo
    v(lambda P: (P.pop('quadros'), None)[1])                            # sem quadros nem frames
    v(lambda P: [1, 2])                                                 # não é objeto
    v(lambda P: {'partida': 1})                                         # sem tabelas
    return V


def casos():
    rnd = random.Random(4)
    rd = lambda *xs: [dict(partida=1, r=r, motivo=m, t_fim=f) for r, m, f in xs]  # noqa: E731
    return dict(
        valida=variantes(),
        plant=[[40, 'bomb_defused', 70], [-1, 'bomb_defused', 70], [-1, 'ct_killed', 70], ['', 'bomb_defused', 70], ['', 'ct_killed', 70],
               [None, 'bomb_exploded', None], [80, 'bomb_exploded', 70], [70, 'bomb_exploded', 70], [0, 't_killed', 70], ['12.5', '', None],
               ['abc', 'ct_killed', 70], [' ', 'ct_killed', 70], [True, 'ct_killed', 70], [40, 'bomb_defused', None]],
        duracao=[rd(('?', 'time_ran_out', 115)), rd(('?', 'time_ran_out', 115), (3, 'time_ran_out', 115)), rd((0, 'time_ran_out', 115)),
                 rd((1.5, 'time_ran_out', 115)), rd(('2', 'time_ran_out', 115)), rd((1, 'time_ran_out', 115), (2, 'time_ran_out', 115.01)),
                 rd((1, 'time_ran_out', 115), (2, 'time_ran_out', 115.2)), rd((1, 'time_ran_out', 0)), rd((1, 'ct_killed', 115)),
                 rd((1, 'time_ran_out', 114.995), (2, 'time_ran_out', 115.004)), rd((1, 'time_ran_out', '115')), rd(('?', 'time_ran_out', 100), (2, 'time_ran_out', 115))],
        media=[[115, 115.01], [115.005], [0.005], [1.005, 1.005], [114.995, 115.004]] + [[round(rnd.uniform(0, 200), rnd.choice((2, 3, 4))) for _ in range(rnd.randint(1, 12))] for _ in range(3000)],
        num=[1, 1.5, '1.5', ' 2 ', '', ' ', None, True, False, '0x10', '1_0', 'nan', 'inf', '-3', '.5', '5.', '1e3', 'abc', '3.0'],
        relogio=[[15, 115.01], [15, 115.0], [12.000000000000002, None], [115.01 - 15.01, 115.01]],
    )


def python(c):
    out = {}
    out['valida'] = []
    for P, k in c['valida']:
        i = synq._info_replay(P, k)
        out['valida'].append([i['ok'], i['motivo'], sorted(i['rounds'])])
    out['plant'] = [[p['estado'], p['t']] for p in (synq.estado_plant(v, m, f) for v, m, f in c['plant'])]
    out['duracao'] = [synq.referencia_relogio({'rounds_deb': rd})['oficial']['round_s'] for rd in c['duracao']]
    out['media'] = [synq.media_centesimos(vs) for vs in c['media']]
    out['num'] = [('NaN' if n is None else n) for n in (synq._num(v) for v in c['num'])]
    return out


@unittest.skipUnless(shutil.which('node'), 'node não encontrado')
class Paridade(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.c = casos()
        r = subprocess.run(['node', '-e', HARNESS, os.path.join(RAIZ, 'web', 'js', 'replay3.js')], input=json.dumps(cls.c),
                           capture_output=True, text=True, timeout=120)
        if r.returncode:
            raise RuntimeError(r.stderr)
        cls.js = json.loads(r.stdout)
        cls.py = python(cls.c)

    def compara(self, chave):
        for i, (a, b) in enumerate(zip(self.py[chave], self.js[chave])):
            with self.subTest(caso=i, entrada=json.dumps(self.c[chave][i])[:160]):
                self.assertEqual(a, b)
        self.assertEqual(len(self.py[chave]), len(self.js[chave]))

    def test_validacao_do_replay(self):
        self.compara('valida')
        v = dict(zip(['valido', 'linha_nula', 'extra_nula', 'extra_ok'], self.py['valida']))
        self.assertEqual(v['valido'][0], True)
        self.assertEqual(v['linha_nula'][:2], [False, 'tabela malformada no arquivo do Replay (replay_tiros)'])
        self.assertEqual(v['extra_nula'][:2], [False, 'tabela malformada no arquivo do Replay (extra)'])
        self.assertTrue(v['extra_ok'][0])

    def test_plant(self):
        self.compara('plant')
        self.assertEqual([p[0] for p in self.py['plant']][:5], ['registrado', 'incerto', 'incerto', 'incerto', 'nao_houve'])
        self.assertEqual(self.py['plant'][6][0], 'incerto')   # depois do fim conhecido

    def test_duracao(self):
        self.compara('duracao')
        self.assertEqual(self.py['duracao'][:3], [None, 115.0, None])   # '?' sozinho não valida; '?' + válido → só o válido conta
        self.assertEqual(self.py['duracao'][5], 115.01)                 # 115,00 e 115,01 → 115,01 nos dois
        self.assertEqual(self.py['duracao'][11], 115.0)                 # inválido (100 s em '?') não entra na tolerância

    def test_media(self):
        self.compara('media')
        self.assertEqual(self.py['media'][:5], [115.01, 115.01, 0.01, 1.01, 115.0])

    def test_numeros(self):
        self.compara('num')

    def test_relogio_com_a_duracao_dos_dois_lados(self):
        self.assertEqual(self.js['relogio'][0], '1:41')   # 115,01 − 15 = 100,01 → 1:41 (o mesmo valor nos dois lados)
        self.assertEqual(self.js['relogio'][1], '1:40')
        self.assertEqual(self.js['relogio'][2], '0:12')


if __name__ == '__main__':
    unittest.main(verbosity=1)
