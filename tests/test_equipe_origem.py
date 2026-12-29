"""P2 etapa 7.3 — equipe desconhecida na origem (app/motor/extras.py).

Sem os dois times conhecidos (team_num 2 ou 3) no mesmo round, a equipe do jogador é 'desconhecido': nunca vira
adversário nem colega por omissão. Quem saiu antes do último round mantém a equipe do último round em que as duas
eram conhecidas; o dono dos dados ausente do último round não derruba a análise. A leitura (estat.ids.equipe) trata
'desconhecido' como equipe desconhecida, e o Placar o mostra à parte."""
import os
import subprocess
import sys
import unittest

AQUI = os.path.dirname(os.path.abspath(__file__))
RAIZ = os.path.dirname(AQUI)
sys.path.insert(0, RAIZ)
from app.estat import ids  # noqa: E402

try:
    from app.motor import extras
except Exception as e:  # pragma: no cover - dependências do motor ausentes
    extras = None
    MOTIVO = str(e)


@unittest.skipIf(extras is None, 'motor indisponível')
class Origem(unittest.TestCase):
    def test_rotulo_equipes(self):
        R = extras.rotulo_equipes
        self.assertEqual((R(2, 2), R(3, 2), R(2, 3)), ('meu', 'inimigo', 'inimigo'))
        for a, b in ((None, 2), (2, None), (0, 2), (1, 3), (None, None), (0, 0), ('x', 2), (True, 2), (2.5, 2)):
            self.assertEqual(R(a, b), 'desconhecido', (a, b))

    def test_rotulo_time_pelo_ultimo_round_conhecido(self):
        team = {(1, 'eu'): 2, (1, 'a'): 2, (1, 'b'): 3, (2, 'eu'): 3, (2, 'a'): 3, (2, 'b'): 2, (3, 'eu'): 3, (3, 'b'): 2}
        rs = [1, 2, 3]
        self.assertEqual(extras.rotulo_time(team, rs, 'a', 'eu'), 'meu')        # saiu antes do round 3
        self.assertEqual(extras.rotulo_time(team, rs, 'b', 'eu'), 'inimigo')
        self.assertEqual(extras.rotulo_time(team, rs, 'c', 'eu'), 'desconhecido')
        team2 = {(1, 'eu'): 2, (1, 'a'): 2, (2, 'a'): 3}                          # o dono dos dados saiu antes do round 2
        self.assertEqual(extras.rotulo_time(team2, [1, 2], 'a', 'eu'), 'meu')
        self.assertEqual(extras.rotulo_time({}, [1], 'a', 'eu'), 'desconhecido')

    def test_codigo_sem_comparacao_por_omissao(self):
        t = open(os.path.join(RAIZ, 'app', 'motor', 'extras.py'), encoding='utf-8').read()
        self.assertNotIn("== my_team_last else 'inimigo'", t)
        self.assertNotIn("time_.get(ME) else 'inimigo'", t)
        self.assertNotIn("team.get((r, a)) != team.get((r, u))\n            if inimigos", t)
        self.assertNotIn('my_team_last', t)


class Leitura(unittest.TestCase):
    def test_desconhecido_e_equipe_desconhecida(self):
        self.assertIsNone(ids.equipe('desconhecido'))
        self.assertEqual((ids.equipe('meu'), ids.equipe('inimigo')), ('meu', 'adv'))

    def test_placar_mostra_a_equipe_desconhecida_a_parte(self):
        js = r"""const fs=require('fs');const s=fs.readFileSync(process.argv[1],'utf8');
          for(const n of ['abTime','abAdv','abMeu'])eval(s.match(new RegExp('const '+n+' = [^\\n]*'))[0].replace('const ',''));
          console.log(JSON.stringify(['inimigo','adv',' Adversário ','meu','desconhecido','',null,undefined,2].map(t=>[abAdv({time:t}),abMeu({time:t})])));"""
        o = subprocess.run(['node', '-e', js, os.path.join(RAIZ, 'web', 'js', 'abas.js')], capture_output=True, text=True, check=True).stdout
        import json
        self.assertEqual(json.loads(o), [[True, False], [True, False], [True, False], [False, True], [False, False], [False, False], [False, False], [False, False], [False, False]])
        o2 = subprocess.run(['node', '-e', js.replace("' Adversário ','meu'", "' Adversário ',' Meu '"), os.path.join(RAIZ, 'web', 'js', 'abas.js')], capture_output=True, text=True, check=True).stdout
        self.assertEqual(json.loads(o2)[3], [False, True])           # a mesma normalização de estat.ids.equipe


if __name__ == '__main__':
    unittest.main()
