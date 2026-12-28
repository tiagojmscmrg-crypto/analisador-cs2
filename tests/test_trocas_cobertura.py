"""P2 etapa 6 — os 4 achados da revisão da etapa 5, pelo caminho real do servidor (perfil SINTÉTICO).

1. Cobertura compartilhada: quando as notas provam eliminações ausentes no round, nenhum consumidor afirma que houve
   ou não houve troca (KAST, fato de troca, Debrief, causas de morte, Coach, notas, Central e a entrada que o IGL vai
   usar na migração tática). Ficam os fatos comprovados (resposta ao assassino, vingada sem par, não se aplica) e a
   camada histórica separada.
2. KAST: um evento não pode ser ao mesmo tempo o abate e a morte do MESMO jogador; pode ser o abate de um e a morte
   de outro.
3. Trade kill comprovada sem a morte vingada identificável: a existência fica, a vítima não é escolhida.
4. Localização dos eventos no Replay (web/js/troca.js) com a gramática e a identidade do Python, comparada caso a caso
   com fato_troca._Indice.acha."""
import copy
import json
import os
import subprocess
import sys
import tempfile
import unittest
from unittest import mock

AQUI = os.path.dirname(os.path.abspath(__file__))
RAIZ = os.path.dirname(AQUI)
sys.path.insert(0, AQUI)
sys.path.insert(0, RAIZ)
import kast_fixture as KF  # noqa: E402
from app import fato_troca, servidor  # noqa: E402


def nota(pl, extra, r=1):
    return [dict(partida=1, round=r, steamid=p['steamid'], nome=p['nome'], eu=p['eu'], detalhe='', kills=extra.get(p['nome'], {}).get('kills', 0),
                 morreu=extra.get(p['nome'], {}).get('morreu', False)) for p in pl]


class Base(unittest.TestCase):
    NOMES = (('Eu', 'A2', 'A3'), ('R1', 'R2'))

    def monta(self, kills, extra, lances=(), mortes=(), momentos=None):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        pl = KF.jogadores(*self.NOMES, rounds=1)
        deb = dict(placar=pl, kills_all=[dict(partida=1, r=1, valida=True, **x) for x in kills], nota_rounds=nota(pl, extra),
                   rounds_deb=[dict(partida=1, r=1, lado='CT', ganhou=True, trocas=0, f_troca=False)], lances=list(lances), mortes_causa=list(mortes))
        rp = None
        if momentos is not None:
            cols = ['r', 't', 'tipo', 'cat', 'titulo', 'texto', 'corrigir', 'delta', 'x', 'y', 'rotulo']
            rp = {'partida': 1, 'mapa': 'de_mirage', 'radar': 'de_mirage', 'escala': 5.0, 'quadros': [],
                  'tabelas': {'replay_momentos': {'c': cols, 'v': [[m.get(c, '') for c in cols] for m in momentos]}}}
        KF.perfil(self.tmp.name, [dict(k=1, deb=deb, rp=rp)])
        p = mock.patch.dict(os.environ, {'LOCALAPPDATA': self.tmp.name})
        p.start()
        self.addCleanup(p.stop)
        for c in (servidor._CACHE_DEB, servidor._CACHE_ALL, servidor._CACHE_TREINO):
            c.clear()
        self.addCleanup(lambda: [c.clear() for c in (servidor._CACHE_DEB, servidor._CACHE_ALL, servidor._CACHE_TREINO)])
        self.deb = deb

    def morte(self, v, t=None):
        c = [x for x in servidor._dados('kills_all') if x['v'] == v and (t is None or x['t'] == t)]
        self.assertEqual(len(c), 1)
        return c[0]


LACUNA = dict(A2=dict(kills=1))   # a nota prova um abate de A2 que o registro não tem


class Cobertura(Base):
    def test_trocada_com_lacuna_fica_desconhecida_com_a_resposta(self):
        self.monta([dict(t=20.0, a='R1', v='Eu'), dict(t=21.0, a='A3', v='R1')], dict(LACUNA, Eu=dict(morreu=True), A3=dict(kills=1)))
        x = self.morte('Eu')
        f = x['troca_fato']
        self.assertEqual((x['troca_verificavel'], x['cobertura_round'], f['estado'], f['troca']), ('trocada', 'parcial', 'incerto', None))
        self.assertEqual((f['resposta']['por'], f['resposta']['dt']), ('A3', 1.0))   # o que a fonte comprova continua
        self.assertIn(fato_troca.LACUNA, f['motivos'])
        self.assertEqual((f['estatistica'], x['trocado']), ('trocada', True))         # camada histórica separada
        kr = next(k for k in servidor._dados('kast_rounds') if k['nome'] == 'Eu')
        self.assertEqual((kr['cobertura'], kr['T']), ('parcial', None))

    def test_nao_trocada_com_lacuna_fica_desconhecida_em_todas_as_telas(self):
        L = [dict(id='L1', partida=1, r=1, tipo='duelo', t_elim=20.0, t_troca='', quem_troca='', resultado='morreu', adv='R1')]
        M = [dict(partida=1, round=1, t=20.0, assassino='R1', sozinho=True, trocado=False, causa='andando')]
        mom = [dict(r=1, t=20.0, tipo='erro', cat='sozinho', titulo='Sozinho no Meio', texto='Você morreu para R1 e ninguém trocou: x.', rotulo='Sozinho no Meio')]
        self.monta([dict(t=20.0, a='R1', v='Eu')], dict(LACUNA, Eu=dict(morreu=True)), lances=L, mortes=M, momentos=mom)
        self.assertEqual(self.morte('Eu')['troca_fato']['estado'], 'incerto')
        l = servidor._dados('lances')[0]
        self.assertEqual((l['troca_estado'], l['t_troca']), ('incerto', ''))
        m = servidor._dados('mortes_causa')[0]
        self.assertEqual((m['trocado'], m['troca_estado']), (None, 'incerto'))
        c = next(x for x in servidor._dados('all_momentos') if x.get('cat_gravado', x.get('cat')) == 'sozinho')
        self.assertEqual(c['tipo'], 'neutro')                                       # Coach: não afirma "ninguém trocou"
        self.assertNotIn('ninguém trocou', c['texto'])
        from app import notas
        self.assertFalse(notas.ONDE['sozinho'](m))                                  # notas: fora do "sozinho, sem troca"
        kr = next(k for k in servidor._dados('kast_rounds') if k['nome'] == 'Eu')
        self.assertIsNone(kr['T'])

    def test_vingada_sem_par_e_nao_aplicavel_continuam(self):
        self.monta([dict(t=18.0, a='R1', v='Eu'), dict(t=19.0, a='R1', v='A3'), dict(t=20.0, a='A2', v='R1')],
                   dict(R2=dict(kills=1), Eu=dict(morreu=True), A3=dict(morreu=True), A2=dict(kills=1)))
        self.assertEqual(self.morte('Eu')['cobertura_round'], 'parcial')
        self.assertEqual(self.morte('Eu')['troca_fato']['estado'], 'vingada_sem_par')
        kr = next(k for k in servidor._dados('kast_rounds') if k['nome'] == 'Eu')
        self.assertIs(kr['T'], False)   # a regra única da cobertura: vingada sem par não muda com a lacuna

    def test_team_kill_com_lacuna_continua_nao_aplicavel(self):
        self.monta([dict(t=20.0, a='A2', v='Eu')], dict(LACUNA, Eu=dict(morreu=True)))
        x = self.morte('Eu')
        self.assertEqual((x['cobertura_round'], x['troca_fato']['estado']), ('parcial', 'nao_aplicavel'))

    def test_sem_lacuna_nada_muda(self):
        self.monta([dict(t=20.0, a='R1', v='Eu'), dict(t=21.0, a='A3', v='R1')], dict(Eu=dict(morreu=True), A3=dict(kills=1)))
        x = self.morte('Eu')
        self.assertEqual((x['cobertura_round'], x['troca_fato']['estado'], x['troca_fato']['troca']['autoria']), ('completa', 'houve', 'colega_vivo'))

    def test_central_le_a_mesma_cobertura(self):
        from app import synq
        self.monta([dict(t=20.0, a='R1', v='Eu')], dict(LACUNA, Eu=dict(morreu=True)))
        T = json.load(open(os.path.join(self.tmp.name, 'AnalisadorCS2', 'rp', 'deb_1.json'), encoding='utf8'))
        js = synq.jogadores(T, {}, KF.sid(1))
        r1 = synq.rounds_do_jogador(T, js, KF.sid(1))[0]
        e = next(e for e in r1['eventos'] if e['tipo'] == 'morte')
        self.assertEqual(e['troca_estado'], 'incerto')
        self.assertIn(fato_troca.LACUNA, e['troca_motivos'])

    def test_central_cobertura_da_partida_igual_ao_servidor(self):
        from app import synq
        for extra, motivo in ((dict(partida=1, r='x', t=1.0, a='R1', v='A2', valida=True), 'eliminação sem round legível'),
                              (dict(partida=2, r=1, t=1.0, a='R1', v='A2', valida=True), 'linha de outra partida no arquivo')):
            with self.subTest(motivo=motivo):
                self.monta([dict(t=20.0, a='R1', v='Eu')], dict(Eu=dict(morreu=True)))
                p = os.path.join(self.tmp.name, 'AnalisadorCS2', 'rp', 'deb_1.json')
                T = json.load(open(p, encoding='utf8'))
                T['kills_all'].append(extra)
                json.dump(T, open(p, 'w', encoding='utf8'))
                servidor._CACHE_DEB.clear()
                x = self.morte('Eu')
                self.assertEqual((x['cobertura_round'], x['troca_fato']['estado']), ('parcial', 'incerto'))
                js = synq.jogadores(T, {}, KF.sid(1))
                e = next(e for e in synq.rounds_do_jogador(T, js, KF.sid(1), 1)[0]['eventos'] if e['tipo'] == 'morte')
                self.assertEqual(e['troca_estado'], 'incerto')
                self.assertIn(motivo, e['troca_motivos'])

    def test_central_com_notas_malformadas_nao_cai(self):
        from app import synq
        self.monta([dict(t=20.0, a='R1', v='Eu')], dict(Eu=dict(morreu=True)))
        T = json.load(open(os.path.join(self.tmp.name, 'AnalisadorCS2', 'rp', 'deb_1.json'), encoding='utf8'))
        for ruim in (5, {'c': ['round'], 'v': None}, {'c': ['round'], 'v': [1]}, [1, 'x']):
            with self.subTest(notas=repr(ruim)):
                T2 = dict(T, nota_rounds=ruim)
                js = synq.jogadores(T2, {}, KF.sid(1))
                e = next(e for e in synq.rounds_do_jogador(T2, js, KF.sid(1))[0]['eventos'] if e['tipo'] == 'morte')
                self.assertEqual(e['troca_estado'], 'nao_houve')   # sem notas legíveis, não há prova de lacuna

    def test_central_placar_com_partida_ilegivel_como_no_servidor(self):
        from app import synq
        self.monta([dict(t=20.0, a='R1', v='Eu'), dict(t=21.0, a='A3', v='R1')], dict(Eu=dict(morreu=True), A3=dict(kills=1)))
        p = os.path.join(self.tmp.name, 'AnalisadorCS2', 'rp', 'deb_1.json')
        T = json.load(open(p, encoding='utf8'))
        for x in T['placar']:
            x['partida'] = 'x'
        json.dump(T, open(p, 'w', encoding='utf8'))
        servidor._CACHE_DEB.clear()
        srv = self.morte('Eu')['troca_fato']['estado']
        js = synq.jogadores(T, {}, KF.sid(1))
        e = next(e for e in synq.rounds_do_jogador(T, js, KF.sid(1), 1)[0]['eventos'] if e['tipo'] == 'morte')
        self.assertEqual((srv, e['troca_estado']), ('houve', 'houve'))

    def test_numero_com_controle_nao_derruba_a_central(self):
        from app import synq
        from app.correcoes import numero
        self.assertIsNone(synq._num('\x1f1'))
        self.assertIsNone(numero('\x1f1'))
        self.assertIsNone(numero('٥'))
        self.assertEqual((numero(' 5 '), numero('1e3'), numero('3.'), numero(5)), (5.0, 1000.0, 3.0, 5.0))

    def test_abate_que_nunca_e_troca_continua_sem_troca_com_lacuna(self):
        self.monta([dict(t=20.0, a='Eu', v='A3')], dict(LACUNA, Eu=dict(kills=0), A3=dict(morreu=True)))
        x = next(x for x in servidor._dados('kills_all') if x['a'] == 'Eu')
        self.assertEqual((x['cobertura_round'], x['troca_verificavel'], x['vinga_fato']['estado']), ('parcial', 'nao_aplicavel', 'nao_houve'))

    def test_entrada_unica_para_o_igl(self):
        # a migração tática do IGL lê o deb_<k>.json cru: fato_troca.prepara dá o mesmo fato do servidor
        from app.correcoes import corrige_troca
        self.monta([dict(t=20.0, a='R1', v='Eu'), dict(t=21.0, a='A3', v='R1')], dict(LACUNA, Eu=dict(morreu=True), A3=dict(kills=1)))
        ks = copy.deepcopy(self.deb['kills_all'])
        corrige_troca(ks, self.deb['placar'], 5.0)
        fato_troca.prepara(ks, self.deb['placar'], self.deb['nota_rounds'])
        srv = {x['id_evento']: x['troca_fato'] for x in servidor._dados('kills_all')}
        self.assertEqual({x['id_evento']: x['troca_fato'] for x in ks}, srv)

    def test_abate_sem_troca_com_lacuna_nao_e_negado(self):
        self.monta([dict(t=20.0, a='Eu', v='R1')], dict(LACUNA, Eu=dict(kills=1)))
        x = next(x for x in servidor._dados('kills_all') if x['a'] == 'Eu')
        self.assertEqual(x['vinga_fato']['estado'], 'incerto')   # uma morte ausente de colega por R1 faria dele uma troca


class KastConjunto(Base):
    def kr(self, nome='Eu'):
        return next(k for k in servidor._dados('kast_rounds') if k['nome'] == nome)

    def test_um_evento_nao_e_abate_e_morte_do_mesmo_jogador(self):
        self.monta([dict(t=20.0, a=None, v=None)], dict(Eu=dict(kills=1, morreu=True)))
        self.assertEqual(self.kr()['cobertura'], 'parcial')

    def test_um_evento_pode_ser_abate_de_um_e_morte_de_um_adversario_dele(self):
        self.monta([dict(t=20.0, a=None, v=None)], dict(R1=dict(kills=1), Eu=dict(morreu=True)))
        self.assertEqual(self.kr()['cobertura'], 'completa')

    def test_nao_e_abate_de_um_e_morte_de_um_colega_dele(self):
        # a nota só conta abate de adversário: o evento sem identidades não é ao mesmo tempo o abate de A2 e a morte de Eu
        self.monta([dict(t=10.0, a='R1', v='A3'), dict(t=20.0, a=None, v=None)], dict(A2=dict(kills=1), Eu=dict(morreu=True), A3=dict(morreu=True), R1=dict(kills=1)))
        self.assertEqual(self.kr()['cobertura'], 'parcial')
        self.assertEqual(next(x for x in servidor._dados('kills_all') if x['v'] == 'A3')['troca_fato']['estado'], 'incerto')

    def test_mesmo_jogador_em_duas_notas_e_um_so(self):
        # duas notas do mesmo jogador no round (uma pelo SteamID, outra só pelo nome) são o MESMO jogador
        self.monta([dict(t=20.0, a=None, v=None)], {})
        from app import correcoes
        j1 = dict(id='x', equipe='meu', chave_ambigua=None)
        j2 = dict(id='x', equipe='meu', chave_ambigua=None)
        ev = [dict(a='', v='', ta=None, tv=None, amb_a=False, amb_v=False, mundo=False, troca=None, t=20.0)]
        self.assertFalse(correcoes._notas_cobertas([(j1, [dict(kills=1)]), (j2, [dict(morreu=True)])], ev))

    def test_dois_eventos_bastam(self):
        self.monta([dict(t=20.0, a=None, v=None), dict(t=21.0, a=None, v=None)], dict(Eu=dict(kills=1, morreu=True)))
        self.assertEqual(self.kr()['cobertura'], 'completa')

    def test_caso_patologico_termina_rapido(self):
        import time
        from app import correcoes
        js = [dict(id=f'j{i}', equipe='meu' if i < 5 else 'adv', chave_ambigua=None) for i in range(10)]
        ev = [dict(a='', v='', ta=None, tv=None, amb_a=False, amb_v=False, mundo=False, troca=None, t=float(i)) for i in range(10)]
        notas = [(j, [dict(kills=2, morreu=True)]) for j in js]   # 20 abates e 10 mortes com 10 eventos: impossível
        t = time.time()
        self.assertFalse(correcoes._notas_cobertas(notas, ev))
        self.assertLess(time.time() - t, 3.0)

    def test_tabela_de_eliminacoes_vazia_com_notas_e_parcial(self):
        # as parciais calculadas uma vez no servidor incluem a partida sem eliminações (antes o KAST a dava completa)
        self.monta([], dict(Eu=dict(morreu=True), R1=dict(kills=1)))
        self.assertEqual(self.kr()['cobertura'], 'parcial')

    def test_falha_na_cobertura_nao_vira_completa_no_kast(self):
        from app import correcoes
        with mock.patch.object(correcoes, '_contexto_notas', side_effect=RuntimeError('x')):
            cob = correcoes.cobertura_rounds([dict(partida=1, r=1, t=1.0, a='R1', v='Eu')], [dict(partida=1, round=1, nome='Eu')], [dict(partida=1, nome='Eu')])
        self.assertIn(1, cob['partidas'])
        self.assertNotIn(1, cob['calculadas'])   # o KAST recalcula as próprias parciais (nunca usa {} como "completa")

    def test_limite_da_busca_nunca_afirma_completa(self):
        from app import correcoes
        with mock.patch.object(correcoes, 'LIMITE_ATRIBUICAO', 0):
            self.monta([dict(t=20.0, a='R1', v='Eu')], dict(Eu=dict(morreu=True)))
            self.assertEqual(self.kr()['cobertura'], 'parcial')


class TradeSemPar(Base):
    NOMES = (('A2', 'A1', 'A3'), ('B', 'R2'))

    def test_existencia_sem_escolher_a_vitima(self):
        self.monta([dict(t=10.0, a='B', v='A1'), dict(t=10.0, a='B', v='A3'), dict(t=12.0, a='A2', v='B')], {})
        x = next(x for x in servidor._dados('kills_all') if x['a'] == 'A2')
        self.assertEqual((x['troca_kill_verificavel'], x['vinga_verificavel']), ('comprovada', None))
        vf = x['vinga_fato']
        self.assertEqual((vf['estado'], vf['identificada'], vf['vitima'], vf['autoria']), ('houve', False, None, None))
        m = [dict(partida=1, r=1, t=12.0, tipo='ok', cat='troca', titulo='Trade do A1', texto='Quando o A1 morreu, você matou B em seguida.')]
        fato_troca.corrige_momentos(m, servidor._dados('kills_all'), servidor._dados('placar'))
        self.assertEqual((m[0]['cat'], m[0]['titulo'], m[0]['troca_estado']), ('troca', 'Trade de um colega', 'houve'))
        self.assertNotIn('A1', m[0]['texto'])                       # nem a vítima que o motor tinha escolhido
        self.assertIn('troca está comprovada', m[0]['texto'])


# 4. localização: (consulta, linhas) → linha esperada (índice) ou None, e o mesmo pelo Python
LINHA = dict(partida=1, r=1, a='R1', v='Eu', troca_verificavel='nao_trocada')
CASOS = [
    ('t = 0 válido', dict(t=0), [dict(t=0)], 0),
    ("t = '0' em texto", dict(t='0'), [dict(t=0.0)], 0),
    ('t null não é 0', dict(t=None), [dict(t=0)], None),
    ("t '' não é 0", dict(t=''), [dict(t=0)], None),
    ('t booleano', dict(t=True), [dict(t=1)], None),
    ('t hexadecimal', dict(t='0x10'), [dict(t=16)], None),
    ("t 'nan'", dict(t='nan'), [dict(t=1)], None),
    ('linha com t null não casa com 0', dict(t=0), [dict(t=None)], None),
    ('vítima 0 é identidade', dict(t=5, v=0), [dict(t=5, v=0)], 0),
    ('vítima 0 não casa com ausente', dict(t=5, v=0), [dict(t=5, v=None)], None),
    ("vítima '0' casa com 0", dict(t=5, v='0'), [dict(t=5, v=0)], 0),
    ('vítima ausente', dict(t=5, v=None), [dict(t=5, v=None)], None),
    ('repetição registrada', dict(t=5), [dict(t=5), dict(t=5, troca_verificavel='duplicada')], 0),
    ('ambígua (duas linhas)', dict(t=5), [dict(t=5), dict(t=5.004)], None),
    ('fora da tolerância', dict(t=5), [dict(t=5.01)], None),
    ('matador diferente', dict(t=5, a='R2'), [dict(t=5)], None),
    ("partida '1' em texto", dict(t=5, k='1'), [dict(t=5)], 0),
    ("round ''", dict(t=5, r=''), [dict(t=5)], None),
    ('round 1.5', dict(t=5, r=1.5), [dict(t=5)], None),
    ("partida '1.0'", dict(t=5, k='1.0'), [dict(t=5)], 0),
    ("partida '1.0000000000000001' (não é inteiro exato)", dict(t=5, k='1.0000000000000001'), [dict(t=5)], None),
    ('matador null não filtra (None no Python)', dict(t=5, a=None), [dict(t=5, a='R2')], 0),
    ("matador '' só casa com matador ausente", dict(t=5, a=''), [dict(t=5, a=None)], 0),
    ('vítima com BOM (o Python não remove)', dict(t=5, v='\ufeffEu'), [dict(t=5)], None),
    ('vítima com \\x1f e \\x85 (o Python remove)', dict(t=5, v='\x1fEu\x85'), [dict(t=5)], 0),
    ("dígito não ASCII ('٥')", dict(t='٥'), [dict(t=5)], None),
    ("t com \\x1f", dict(t='\x1f5'), [dict(t=5)], None),
    ('t negativo (pós-round)', dict(t=-2.5), [dict(t=-2.5)], 0),
    ('dentro da tolerância (5 ms)', dict(t=5.005), [dict(t=5)], 0),
    ('pouco acima da tolerância (7 ms)', dict(t=5.007), [dict(t=5)], None),
    ('tempo em expoente', dict(t='5e0'), [dict(t=5)], 0),
    ('NFC', dict(t=5, v='Jose\u0301'), [dict(t=5, v='Jos\u00e9')], 0),
]
JS = r"""
const vm=require('vm'),fs=require('fs');const ctx={window:{},console};
let K=[];ctx.dash={data:()=>({status:'ok',data:K})};ctx.window.dash=ctx.dash;
vm.runInNewContext(fs.readFileSync(process.argv[1],'utf8'),ctx);const T=ctx.window.csTroca;
const casos=JSON.parse(fs.readFileSync(0,'utf8'));
console.log(JSON.stringify(casos.map(([q,ls])=>{K=ls.map((l,i)=>Object.assign({},l,{troca_fato:{estado:'x',i}}));
  const r=T.fatoMorte(q.k,q.r,q.t,q.v,q.a); return r.linha?r.linha.troca_fato.i:null;})));
"""


class Localizacao(unittest.TestCase):
    def test_js_e_python_iguais(self):
        cs = []
        for nome, q, ls, esp in CASOS:
            q = dict(dict(k=1, r=1, v='Eu', a='R1'), **q)
            cs.append((nome, q, [dict(LINHA, **l) for l in ls], esp))
        out = subprocess.run(['node', '-e', JS, os.path.join(RAIZ, 'web', 'js', 'troca.js')], input=json.dumps([[q, ls] for _, q, ls, _ in cs]),
                             capture_output=True, text=True, check=True).stdout
        js = json.loads(out)
        for (nome, q, ls, esp), j in zip(cs, js):
            I = fato_troca._Indice(ls)
            from app.estat import ids
            k = ids.inteiro(q['k'])
            from app.correcoes import rodada
            x = I.acha(k, rodada(dict(r=q['r'])), q['v'], q['t'], q['a'])
            py = None if x is None else ls.index(x)
            with self.subTest(caso=nome):
                self.assertEqual(j, esp, 'JS')
                self.assertEqual(py, esp, 'Python')


if __name__ == '__main__':
    unittest.main()
