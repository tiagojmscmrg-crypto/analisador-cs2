"""P2 etapa 7.1 — os 2 achados da revisão da etapa 6, pelo caminho real do servidor (perfil SINTÉTICO).

1. Camadas: o que o texto diz do PLACAR lê só a marca histórica (`estatistica`), separado do fato verificável, também
   quando as camadas divergem (B elimina A1 aos 10 s no tick 100 e A3 aos 10 s no tick 99; A2 elimina B aos 12 s:
   A1 é houve na fonte e vingada sem par no placar; A3 é vingada sem par na fonte e trocada no placar). Vale para o
   vocabulário único (web/js/troca.js) e para os momentos do Coach (abate).
2. Pareamento em round parcial: a resposta comprovada e a vingada sem par sustentada ficam; `pareada_com` e o apoio de
   colega VIVO (que uma morte ausente do registro pode desmentir) não são apresentados como comprovados — no fato
   compartilhado e na Central."""
import json
import os
import subprocess
import sys
import unittest

AQUI = os.path.dirname(os.path.abspath(__file__))
RAIZ = os.path.dirname(AQUI)
sys.path.insert(0, AQUI)
sys.path.insert(0, RAIZ)
import kast_fixture as KF  # noqa: E402
from test_trocas_cobertura import Base  # noqa: E402
from app import fato_troca, servidor, synq  # noqa: E402

JS = r"""
const vm=require('vm'),fs=require('fs');const ctx={window:{},console};ctx.dash={data:()=>({status:'ok',data:[]})};ctx.window.dash=ctx.dash;
vm.runInNewContext(fs.readFileSync(process.argv[1],'utf8'),ctx);const T=ctx.window.csTroca;
console.log(JSON.stringify(JSON.parse(process.argv[2]).map(([f,c])=>T.textos(f,c).longo)));
"""
DIVERGENTE = [dict(t=10.0, tick=100, a='B', v='A1'), dict(t=10.0, tick=99, a='B', v='A3'), dict(t=12.0, tick=101, a='A2', v='B')]
PARCIAL = [dict(t=10.0, tick=100, a='B', v='A1'), dict(t=11.0, tick=110, a='B', v='A3'), dict(t=12.0, tick=120, a='A2', v='B')]


def textos(pares):
    o = subprocess.run(['node', '-e', JS, os.path.join(RAIZ, 'web', 'js', 'troca.js'), json.dumps(pares)], capture_output=True, text=True, check=True)
    return json.loads(o.stdout)


class Camadas(Base):
    NOMES = (('A1', 'A2', 'A3'), ('B', 'R2'))

    def test_contrato_com_camadas_divergentes(self):
        self.monta(DIVERGENTE, {})
        f1, f3 = self.morte('A1')['troca_fato'], self.morte('A3')['troca_fato']
        self.assertEqual((f1['estado'], f1['estatistica']), ('houve', 'vingada_sem_par'))
        self.assertEqual((f3['estado'], f3['estatistica']), ('vingada_sem_par', 'trocada'))

    def test_texto_do_placar_le_so_a_camada_historica(self):
        self.monta(DIVERGENTE, {})
        t1, t3 = textos([[self.morte('A1')['troca_fato'], dict(vitima='A1', matador='B')], [self.morte('A3')['troca_fato'], dict(vitima='A3', matador='B')]])
        self.assertTrue(t1.startswith('Trocada por colega vivo: A2 eliminou B 2,0 s depois da morte de A1. Foi apoio de colega.'), t1)
        self.assertNotIn('Conta como troca no placar', t1)
        self.assertIn('No placar, a regra estatística, que segue a ordem da lista de eliminações, conta esta morte como vingada sem par, não como trocada.', t1)
        self.assertIn('Houve resposta: não é falta de apoio.', t3)
        self.assertNotIn('não conta como trocada', t3)
        self.assertIn('No placar, a regra estatística, que segue a ordem da lista de eliminações, conta esta morte como trocada.', t3)

    def test_coach_abate_le_a_marca_historica_do_abate(self):
        vf = dict(estado='houve', identificada=True, vitima='A1', autoria='colega_vivo', estatistica=False)
        self.assertIn('não conta este abate como troca', fato_troca._placar_abate(vf))
        self.assertEqual(fato_troca._placar_abate(dict(vf, estatistica=True)), ' Conta como troca no placar.')
        self.assertIn('conta este abate como troca', fato_troca._placar_abate(dict(estado='nao_houve', estatistica=True)))
        self.assertEqual(fato_troca._placar_abate(dict(estado='nao_houve', estatistica=False)), '')
        self.assertIn('a fonte não comprova isso', fato_troca._placar_abate(dict(estado='incerto', estatistica=True)))


class CamadasCoach(Base):
    NOMES = (('A2', 'A1', 'A3'), ('B', 'R2'))   # quem lê é A2, autor da trade kill

    def test_momento_da_trade_kill(self):
        # o momento gravado da trade kill de A2 (a troca histórica do abate foi para a morte de A3)
        self.monta(DIVERGENTE, {})
        m = [dict(partida=1, r=1, t=12.0, tipo='ok', cat='troca', titulo='Trade do A3', texto='Quando o A3 morreu, você matou B em seguida.')]
        fato_troca.corrige_momentos(m, servidor._dados('kills_all'), servidor._dados('placar'))
        x = next(x for x in servidor._dados('kills_all') if x['a'] == 'A2')
        self.assertEqual(m[0]['troca_estado'], 'houve')
        self.assertEqual('Conta como troca no placar' in m[0]['texto'], bool(x['vinga_fato']['estatistica']))


class CoachAutoVinganca(Base):
    NOMES = (('A2', 'A1', 'A3'), ('B', 'R2'))   # quem lê é A2

    def test_sem_terceira_pessoa_nem_em_seguida(self):
        self.monta([dict(t=10.0, tick=100, a='B', v='A2'), dict(t=12.0, tick=120, a='A2', v='B', arma='hegrenade')], {})
        m = [dict(partida=1, r=1, t=12.0, tipo='ok', cat='troca', titulo='Trade do A2', texto='Quando o A2 morreu, você matou B em seguida, com HE.')]
        fato_troca.corrige_momentos(m, servidor._dados('kills_all'), servidor._dados('placar'))
        tx = m[0]['texto']
        self.assertEqual(m[0]['troca_autoria'], 'auto_vinganca_postuma')
        self.assertTrue(tx.startswith('Depois da sua morte, você matou B, com HE.'), tx)
        self.assertNotIn('em seguida', tx)
        self.assertNotIn('Quando o A2', tx)


class Parcial(Base):
    NOMES = (('A1', 'A2', 'A3'), ('B', 'R2'))

    def setUp(self):
        self.monta(PARCIAL, {'R2': dict(kills=1)})   # a nota prova um abate de R2 que o registro não tem

    def test_fato_compartilhado(self):
        a1, a3 = self.morte('A1'), self.morte('A3')
        self.assertEqual(a1['cobertura_round'], 'parcial')
        f1, f3 = a1['troca_fato'], a3['troca_fato']
        self.assertEqual(f1['estado'], 'vingada_sem_par')                  # sustentada: preservada
        self.assertEqual((f1['sem_par']['por'], f1['sem_par']['pareada_com']), ('A2', None))
        self.assertIn(fato_troca.LACUNA, f1['sem_par']['motivos'])
        self.assertEqual(f3['estado'], 'incerto')
        self.assertEqual((f3['resposta']['por'], f3['resposta']['dt']), ('A2', 1.0))   # resposta comprovada: preservada
        self.assertEqual((f3['resposta']['autoria'], f3['resposta']['postumo']), ('incerta', None))
        self.assertIn(fato_troca.LACUNA, f3['resposta']['motivos'])
        t1, = textos([[f1, dict(vitima='A1', matador='B')]])
        self.assertIn('a fonte não permite dizer qual', t1)
        self.assertNotIn('mais recente', t1)

    def test_postuma_provada_continua(self):
        # a autoria póstuma é provada pela morte REGISTRADA do autor: continua mesmo com lacuna
        x = dict(cobertura_round='parcial', cobertura_motivo=fato_troca.LACUNA)
        r = fato_troca._na_lacuna(dict(autoria='auto_vinganca_postuma', postumo=True, motivos=[]), x)
        self.assertEqual((r['autoria'], r['postumo']), ('auto_vinganca_postuma', True))
        self.assertIsNone(fato_troca._na_lacuna(None, x))
        rel = dict(autoria='colega_vivo', postumo=False, motivos=[])
        self.assertIs(fato_troca._na_lacuna(rel, dict(cobertura_round='completa')), rel)

    def test_central(self):
        T = json.load(open(os.path.join(self.tmp.name, 'AnalisadorCS2', 'rp', 'deb_1.json'), encoding='utf8'))
        js = synq.jogadores(T, {}, KF.sid(1))
        e = next(e for e in synq.rounds_do_jogador(T, js, KF.sid(1), 1)[0]['eventos'] if e['tipo'] == 'morte')
        f1 = self.morte('A1')['troca_fato']
        self.assertEqual(e['troca_estado'], 'vingada_sem_par')
        self.assertEqual(e['troca_sem_par'], f1['sem_par'])
        self.assertIsNone(e['troca_sem_par']['pareada_com'])


if __name__ == '__main__':
    unittest.main()
