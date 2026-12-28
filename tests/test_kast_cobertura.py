"""P2 etapa 4.1 — correções do KAST v2 pedidas na revisão da etapa 4 (dados SINTÉTICOS, caminho real do servidor).

1. partida: gramática única de inteiro exato; origem do arquivo; linha ou partida inválida isolada, com o motivo.
2. cobertura da tabela de eliminações: ausente, inválida, parcial e completa são diferentes; fonte indisponível não
   prova sobrevivência, ausência de abate nem ausência de troca (um componente comprovado ainda decide).
3. contador do replay: sem amostras que cubram os abates do round, a assistência fica desconhecida.
4. presença: um registro por (partida, round, jogador); lacuna ≠ ausência legítima; denominador único.
5. qualidade: notas e recomendações só com o verificado; estimado identificado; ausente nunca vira zero."""
import os
import sys
import tempfile

AQUI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, AQUI)
sys.path.insert(0, os.path.dirname(AQUI))
import kast_fixture as F  # noqa: E402
from app.correcoes import corrige_troca  # noqa: E402
from app.estat import ids  # noqa: E402

falhas = 0


def ok(c, msg, extra=''):
    global falhas
    print(('OK   ' if c else 'FALHA') + ' ' + msg + ('' if c else f' {extra}'))
    falhas += 0 if c else 1


def K(r, t, a, v, k=1, **kw):
    return dict(dict(partida=k, r=r, t=t, a=a, v=v, valida=True), **kw)


def servido(partidas, *nomes):
    with tempfile.TemporaryDirectory() as base:
        F.perfil(base, partidas)
        return [F.dados(base, n) for n in nomes]


def eu(placar, k=1):
    return next(p for p in placar if p.get('eu') and int(p['partida']) == k)


def item_kast(notas, k):
    p = next((p for p in notas['partidas'] if p['partida'] == k), None)
    return p and next(i for pi in p['pilares'] for i in pi['itens'] if i['k'] == 'kast')


# ---------------------------------------------------------------- 1. partida: gramática única e isolamento
ok([ids.inteiro(v) for v in (1, 2.0, '3', ' 4 ', '5.0', '6e0', 1.5, True, False, '1.5', 'x', '', None, float('nan'), float('inf'), '0x1')]
   == [1, 2, 3, 4, 5, 6, None, None, None, None, None, None, None, None, None, None],
   '1. inteiro exato: aceita 1, 2.0, "3", "5.0"; recusa fração, booleano, texto, vazio e não finito (sem truncar)')
ok((ids.partida({}, 7), ids.partida(dict(partida=''), 7), ids.partida(dict(partida='x'), 7), ids.partida(dict(partida='2.0'))) == (7, 7, None, 2),
   '1. partida da linha: ausente = origem; ilegível = None (nunca a origem por engano); "2.0" = 2')
pl = F.jogadores(['Eu', 'A2'], ['B1', 'B2'])
ks = [K(1, 5.0, 'B1', 'Eu'), K(1, 6.0, 'A2', 'B1'), dict(K(1, 7.0, 'B2', 'A2'), partida=1.5), dict(K(1, 8.0, 'Eu', 'B2'), partida=True)]
corrige_troca(ks, pl)
ok(ks[0]['troca_verificavel'] == 'trocada' and [ks[i]['troca_motivos'] for i in (2, 3)] == [['partida ilegível'], ['partida ilegível']],
   '1. contrato: partidas 1.5 e True ficam fora (inválidas, com o motivo), sem derrubar as demais linhas', [x['troca_motivos'] for x in ks])
pl1, pl2 = F.jogadores(['Eu', 'A2'], ['B1', 'B2'], rounds=1, k=1), F.jogadores(['Eu', 'A2'], ['B1', 'B2'], rounds=1, k=2)
pl3 = F.jogadores(['Eu', 'A2'], ['B1', 'B2'], rounds=1, k=3)
P = [dict(k=1, deb=dict(placar=pl1, nota_rounds=F.notas(pl1, (1,), k=1), kills_all=[K(1, 5.0, 'Eu', 'B1', k=1)])),
     dict(k=2, deb=dict(placar=pl2, nota_rounds=F.notas(pl2, (1,), k=2), kills_all=[K(1, 5.0, 'Eu', 'B1', k='x'), K(1, 6.0, 'B2', 'Eu', k='2.0')])),
     dict(k=3, deb=dict(placar=[dict(p, partida=True) if p['nome'] == 'B2' else p for p in pl3], nota_rounds=F.notas(pl3, (1,), k=3),
                        kills_all=[K(1, 5.0, 'Eu', 'B1', k=3), K(1, 6.0, 'A2', 'B2', k=1)]))]
sp, sk, sh, sn, se = servido(P, 'placar', 'kills_all', 'partidas', 'notas', 'exclusoes')
ok(all(eu(sp, k)['kast_v'] == 2 and eu(sp, k)['kast'] == 1 for k in (1, 2, 3)),
   '1. servidor: linhas malformadas da partida 2 e 3 não derrubam o KAST de nenhuma partida', [(eu(sp, k)['kast'], eu(sp, k)['kast_estado']) for k in (1, 2, 3)])
k2 = [x for x in sk if x['partida'] == 2]
ok(len(k2) == 2 and all(x['troca_verificavel'] != 'invalida' for x in k2),
   '1. servidor: partida "x" e "2.0" no arquivo deb_2 valem a partida do arquivo (origem confiável)', [(x['partida'], x['troca_verificavel']) for x in k2])
ok(not any(x['partida'] == 1 and x['a'] == 'A2' for x in sk) and any(e['motivo'] == 'linha de outra partida no arquivo' and e['partida'] == 3 for e in se),
   '1. servidor: linha de outra partida no arquivo fica de fora (não se misturam partidas), com o motivo', se)
ok(any(e['motivo'].startswith('partida ilegível') and e['tabela'] == 'kills_all' for e in se) and any(e['tabela'] == 'placar' for e in se),
   '1. servidor: exclusões e reparos registrados (conjunto exclusoes)', se)
ok(all(item_kast(sn, k) is not None for k in (1, 2, 3)) and len(sh) == 3, '1. notas e histórico de todas as partidas, mesmo com linhas malformadas',
   [p['partida'] for p in sn['partidas']])
b2 = next(p for p in sp if p['nome'] == 'B2' and p['partida'] == 3)
ok(b2['partida'] == 3 and b2['kast_v'] == 2, '1. servidor: placar com partida True no arquivo deb_3 vale a partida 3', b2)

print(f'\n{falhas} falha(s)')
sys.exit(1 if falhas else 0)
