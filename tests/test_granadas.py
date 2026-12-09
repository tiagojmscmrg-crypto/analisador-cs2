"""Nível 1-2: ficha da flash por vítima e movimento na passagem do fogo, com casos simulados (sem demo).
Roda com: python tests/test_granadas.py"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from app.motor import efeito_gran as EG  # noqa: E402
from app.motor import flash_efeito as FE  # noqa: E402

T = 1000  # tick da explosão
TIMES = {'Eu': 2, 'Ali': 2, 'Ali2': 2, 'V1': 3, 'V2': 3, 'V3': 3}
tm = TIMES.get


def ficha(blinds, hurts=(), tiros=(), mortes=(), pos=None, lugar=None, outros=()):
    efs = FE.efeitos_flash(T, 7, 'Eu', 2, list(blinds), list(hurts), list(tiros), list(mortes), tm)
    for e in efs:
        EG.leitura_flash(e, T, e['tick_fim'], 2, tm, list(hurts), list(tiros), list(mortes), 'Eu', pos=pos, lugar=lugar,
                         blinds_outros=list(outros), aliados=['Ali', 'Ali2'])
    return {e['nome']: e for e in efs}


def b(n, dur, ent=7, tick=T):
    return dict(tick=tick, user=n, dur=dur, ent=ent)


def test_tres_vitimas_tres_resultados_uma_granada():
    fim = T + 3 * 64
    e = ficha([b('V1', 3.0), b('V2', 3.0), b('V3', 3.0)],
              hurts=[dict(tick=T + 60, att='Ali', vit='V1', dano=27), dict(tick=fim + 51, att='Ali', vit='V2', dano=40),
                     dict(tick=T + 90, att='V3', vit='Ali2', dano=12)])
    assert len(e) == 3  # uma granada, três vítimas
    assert e['V1']['leitura'] == 'combate_cego' and e['V1']['dano_na_vitima'] == 27 and e['V1']['resta_combate_s'] == round((fim - T - 60) / 64, 2)
    assert e['V2']['leitura'] == 'sem_combate' and e['V2']['contato_pos_s'] == 0.8 and e['V2']['contato_pos_quem'] == 'Ali'
    assert e['V3']['leitura'] == 'combate_cego' and e['V3']['dano_da_vitima'] == 12  # o cego acertou meu colega: também é combate


def test_contato_tarde_em_outra_disputa_nao_conta():
    fim = T + 2 * 64
    e = ficha([b('V1', 2.0)], hurts=[dict(tick=fim + 6 * 64, att='Ali', vit='V1', dano=30)])
    assert e['V1']['contato_pos_s'] is None  # mais de 5 s depois: outro duelo


def test_abate_cego_e_assistencia_separados():
    e = ficha([b('V1', 3.0)], hurts=[dict(tick=T + 30, att='Ali', vit='V1', dano=100)],
              mortes=[dict(tick=T + 30, att='Ali', vit='V1', assister='Ali2', flash=False)])
    assert e['V1']['leitura'] == 'morto_cego' and e['V1']['assist_tipo'] == 'dano' and not e['V1']['assist_oficial']


def test_cobertura_sem_posicao_vira_indeterminado():
    e = ficha([b('V1', 3.0)], pos=lambda n, k: None, lugar=lambda x, y: 'X')
    assert e['V1']['leitura'] == 'indeterminado'
    e = ficha([b('V1', 3.0)], pos=lambda n, k: (0, 0, 0, True), lugar=lambda x, y: 'X')
    assert e['V1']['leitura'] == 'sem_combate'


def test_travessia_aliada_na_regiao_da_vitima():
    def pos(n, k):
        if n == 'V1':
            return (100, 0, 0, True)
        if n == 'Ali':
            return (100 if k >= T + 64 else 0, 0, 0, True)  # entra na região 1 s depois
        return (0, 0, 0, True)
    e = ficha([b('V1', 3.0)], pos=pos, lugar=lambda x, y: 'Porta' if x >= 100 else 'Túnel')
    assert e['V1']['regiao'] == 'Porta' and [t['nome'] for t in e['V1']['travessias']] == ['Ali']


def test_flashes_sobrepostas_ficam_ambiguas_e_ordem_nao_importa():
    outra = dict(tick=T + 10, user='V1', dur=3.0, ent=8, gid='1010:8')
    h = [dict(tick=T + 40, att='Ali', vit='V1', dano=20)]
    a = ficha([b('V1', 3.0)], hurts=h, outros=[outra])
    c = ficha([b('V1', 3.0)], hurts=list(reversed(h)), outros=[outra, dict(tick=T, user='V1', dur=3.0, ent=7)])
    assert a['V1']['ambiguo'] and c['V1']['ambiguo'] and a['V1']['sobreposta'][0]['gid'] == '1010:8'


def trilha(pontos):
    """pontos: lista de (segundos relativos ao fogo, x, y, z)."""
    return [(T + int(s * 64), x, y, z, True) for s, x, y, z in pontos]


def test_dois_vinham_e_pararam():
    fogo = (0, 0, 0)
    def vem_e_para(x0):
        pts = []
        for i in range(-32, 0):  # 4 s antes: andando em direção ao fogo
            pts.append((i / 8, x0 + i * -25, 0, 0))
        for i in range(0, 64):  # depois: parado a ~x0 durante o fogo
            pts.append((i / 8, x0, 0, 0))
        return trilha(pts)
    m = EG.movimento_fogo(T, T + int(5.5 * 64), fogo, {'V1': vem_e_para(500), 'V2': vem_e_para(700)})
    c = {e['nome']: e for e in m['inimigos']}
    assert c['V1']['classe'] == 'parou' and c['V2']['classe'] == 'parou' and c['V1']['paradas'][0]['dur_s'] >= 5
    assert m['grupo'] == dict(vindo=2, interromperam=2, atravessaram=0, inconclusivos=0, contencao_grupo=True)


def test_ja_parado_e_outro_andar_nao_dao_credito():
    fogo = (0, 0, 0)
    parado = trilha([(i / 8, 400, 0, 0) for i in range(-32, 64)])
    andar = trilha([(i / 8, 600 - (i + 32) * 10, 0, 300) for i in range(-32, 64)])
    m = EG.movimento_fogo(T, T + int(5.5 * 64), fogo, {'V1': parado, 'V2': andar})
    c = {e['nome']: e['classe'] for e in m['inimigos']}
    assert c == {'V1': 'ja_parado', 'V2': 'outro_andar'} and m['grupo']['vindo'] == 0 and not m['grupo']['contencao_grupo']


def test_smoke_apaga_e_travessia_fica_depois_do_fim_efetivo():
    fogo = (0, 0, 0)
    fim_efetivo = T + 2 * 64  # apagado em 2 s
    pts = [(i / 8, 700 + i * -25, 0, 0) for i in range(-32, 0)] + [(i / 8, 700, 0, 0) for i in range(0, 24)] + [(i / 8, 700 - (i - 24) * 60, 0, 0) for i in range(24, 64)]
    m = EG.movimento_fogo(T, fim_efetivo, fogo, {'V1': trilha(pts)}, fim_inferido=dict(tipo='smoke', gid='x', t=2.0))
    e = m['inimigos'][0]
    assert e['t_travessia'] > m['fogo']['t_fim'] and e['classe'] in ('parou', 'atravessou_depois') and m['fogo']['fim_inferido']['tipo'] == 'smoke'


if __name__ == '__main__':
    n = 0
    for k, f in list(globals().items()):
        if k.startswith('test_'):
            f()
            n += 1
            print('ok', k)
    print(n, 'testes de granadas passaram')
