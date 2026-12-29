"""P2 etapa 6 — vocabulário único da troca (docs/P2_TROCAS_TERMOS.md).

1. Nenhuma tela (web/) nem texto do servidor para o jogador (fato_troca, notas, KAST) usa as frases da regra antiga.
2. web/js/troca.js (o código efetivo, em Node) cobre todo estado e autoria do contrato, com as regras de texto:
   só o colega vivo é apoio; as póstumas dizem que não foram apoio; vingada sem par não é falta de apoio; só a falta
   de troca comprovada começa por "Sem troca"; troca desconhecida não é erro do jogador.
3. app/fato_troca.ESTADO e os estados que troca.js trata são os mesmos."""
import glob
import json
import os
import re
import subprocess
import sys
import unittest

AQUI = os.path.dirname(os.path.abspath(__file__))
RAIZ = os.path.dirname(AQUI)
sys.path.insert(0, RAIZ)

PROIBIDAS = ('critério do programa', 'Troca confirmada', 'um colega elimina quem te matou', 'vingaram um colega', 'colega vingou',
             'vingadas por um colega', 'Não trocada:', 'Possível troca', 'troca não foi comprovada', 'ninguém matou o seu matador',
             'assassino abatido', 'depois de morto', 'já morto', 'que já tinha sido eliminado')
FORA = {os.path.join('web', 'js', 'd3.min.js'), os.path.join('web', 'evidencia.js')}   # biblioteca; textos da P1 (não reabertos)

JS = r"""
const vm=require('vm'),fs=require('fs');const ctx={window:{},console};ctx.dash={data:()=>({status:'ok',data:[]})};ctx.window.dash=ctx.dash;
vm.runInNewContext(fs.readFileSync(process.argv[1],'utf8'),ctx);const T=ctx.window.csTroca;
const out=[];const C={vitima:'Você',matador:'Rival',eu:'Você'},O={vitima:'Aliado',matador:'Rival',eu:'Você'};
const S={matador:'Rival',eu:'Você'};
for(const est of JSON.parse(process.argv[2]))for(const aut of [null,'colega_vivo','auto_vinganca_postuma','colega_ja_morto','incerta'])for(const ctx_ of [C,O,S])for(const dt of [1.5,null]){
  const f={estado:est,motivos:['motivo x'],estatistica:'trocada',troca:est==='houve'&&aut?{por:aut==='auto_vinganca_postuma'?ctx_.vitima:'Aliado 2',dt,autoria:aut,motivos:[]}:null,
    sem_par:est==='vingada_sem_par'?{por:'Aliado 2'}:null,resposta:est==='incerto'?{por:'Aliado 2',dt}:null};
  const t=T.textos(f,ctx_);out.push({est,aut,eu:ctx_===C||ctx_===S&&false,curto:t.curto,longo:t.longo,rot:T.rotulo(f,ctx_),causa:T.textoCausa({troca_estado:est,troca_autoria:aut,sozinho:true})});}
console.log(JSON.stringify(out));
"""


class Termos(unittest.TestCase):
    def test_sem_frases_da_regra_antiga(self):
        achados = []
        arqs = glob.glob(os.path.join(RAIZ, 'web', '**', '*.js'), recursive=True) + [os.path.join(RAIZ, 'app', f) for f in ('fato_troca.py', 'notas.py')] + \
            [os.path.join(RAIZ, 'app', 'estat', 'kast.py'), os.path.join(RAIZ, 'web', 'index.html')] + \
            [os.path.join(RAIZ, 'app', 'igl', f) for f in ('analise.py', 'funcoes.py', 'calor.py')]   # IGL migrado na etapa 7
        for f in arqs:
            if os.path.relpath(f, RAIZ) in FORA:
                continue
            t = open(f, encoding='utf-8').read()
            achados += [(os.path.relpath(f, RAIZ), p) for p in PROIBIDAS if (re.search(r'já morto\b', t) if p == 'já morto' else p in t)]
        self.assertEqual(achados, [])

    def test_textos_de_cada_estado(self):
        from app import fato_troca
        estados = sorted(set(fato_troca.ESTADO.values()))
        out = json.loads(subprocess.run(['node', '-e', JS, os.path.join(RAIZ, 'web', 'js', 'troca.js'), json.dumps(estados)],
                                        capture_output=True, text=True, check=True).stdout)
        self.assertEqual({o['est'] for o in out}, set(estados))
        for o in out:
            for ruim in ('depois após', 'o próprio a vítima', 'o próprio ', 'fora da base das contas', 'de a vítima', ' s depois da morte de a', 'eliminou o matador da'):
                self.assertNotIn(ruim, o['longo'])
        for o in out:
            L, aut, est = o['longo'], o['aut'], o['est']
            with self.subTest(estado=est, autoria=aut, eu=o['eu']):
                self.assertTrue(L and o['rot'])
                apoio = est == 'houve' and aut == 'colega_vivo'
                self.assertEqual('foi apoio de colega.' in L.lower().replace('não foi apoio de colega', ''), apoio)                       # só o colega vivo é apoio
                if est == 'houve' and aut in ('auto_vinganca_postuma', 'colega_ja_morto'):
                    self.assertIn('não foi apoio de colega', L.lower())
                    self.assertIn('póstuma', o['curto'])
                    self.assertIn('póstuma', o['causa'])
                    self.assertIn('não foi apoio', o['causa'])
                if est == 'houve' and aut == 'auto_vinganca_postuma':
                    self.assertIn('própria vítima', L)
                if est == 'houve' and aut == 'colega_ja_morto':
                    self.assertIn('de colega', L)
                    self.assertNotIn('própria vítima', L)
                self.assertEqual(L.startswith('Sem troca'), est == 'nao_houve')        # falta de troca só comprovada
                if est == 'vingada_sem_par':
                    self.assertIn('não é falta de apoio', L)
                    self.assertIn('não é falta de apoio', o['causa'])
                if est == 'incerto':
                    self.assertIn('Não é um erro seu' if o['eu'] else 'Não é um erro do jogador', L)
                    self.assertIn('não é um erro seu', o['causa'])
                    self.assertIn('motivo x', L)
                    self.assertIn('não dá para afirmar se esse abate trocou esta morte ou outra', L)              # a resposta comprovada aparece
                    self.assertNotIn('. você', L)                                      # frase começa com maiúscula
                if est in ('incerto', 'nao_aplicavel', 'vingada_sem_par'):
                    self.assertNotIn('sem colega perto', o['causa'])

    def test_frase_do_placar_le_so_a_camada_historica(self):
        """7.1: o que o texto diz do placar vem só de `estatistica`, em todas as combinações das duas camadas (inclusive
        as divergentes: verificável houve × histórica vingada sem par; verificável vingada sem par × histórica trocada)."""
        js = JS.replace("estatistica:'trocada'", "estatistica:EST").replace(
            "for(const est of JSON.parse(process.argv[2]))", "for(const EST of ['trocada','vingada_sem_par','nao_trocada',null])for(const est of JSON.parse(process.argv[2]))").replace(
            "out.push({est,aut,", "out.push({EST,est,aut,")
        from app import fato_troca
        estados = sorted(set(fato_troca.ESTADO.values()))
        out = json.loads(subprocess.run(['node', '-e', js, os.path.join(RAIZ, 'web', 'js', 'troca.js'), json.dumps(estados)],
                                        capture_output=True, text=True, check=True).stdout)
        self.assertEqual({o['EST'] for o in out}, {'trocada', 'vingada_sem_par', 'nao_trocada', None})
        for o in out:
            L, e, est = o['longo'], o['EST'], o['est']
            pl = L[L.find(' No placar') if ' No placar' in L else L.find(' Conta como troca no placar'):] if 'placar' in L else ''
            with self.subTest(historica=e, verificavel=est, autoria=o['aut']):
                if e is None or est == 'nao_aplicavel':
                    self.assertNotIn('placar', L)
                    continue
                self.assertEqual('Conta como troca no placar' in L or 'como trocada' in pl.replace('não como trocada', '').replace('não conta como trocada', ''), e == 'trocada', L)
                self.assertEqual('vingada sem par, não como trocada' in pl or 'não conta como trocada' in pl, e == 'vingada_sem_par', L)
                self.assertEqual('como não trocada' in pl, e == 'nao_trocada' and est != 'nao_houve', L)
                if est == 'nao_houve' and e == 'nao_trocada':
                    self.assertNotIn('placar', L)
                if est == 'incerto':
                    self.assertIn('a fonte não comprova isso', pl)
                if est in ('houve', 'vingada_sem_par', 'nao_houve') and (est, e) not in (('houve', 'trocada'), ('vingada_sem_par', 'vingada_sem_par'), ('nao_houve', 'nao_trocada')):
                    self.assertIn('ordem da lista', pl)                                 # divergência dita como regra do placar
                self.assertNotIn('a fonte não comprova', pl if est != 'incerto' else '')


if __name__ == '__main__':
    unittest.main()
