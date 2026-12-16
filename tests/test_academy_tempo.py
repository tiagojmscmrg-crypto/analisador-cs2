"""IGL Academy — temporizador, alternativas contextuais, continuação após a resposta e Coach determinístico.

Relógio do servidor simulado (monkeypatch de time.time). Replays SINTÉTICOS de test_academy.
"""
import json
import os
import sys
import tempfile

sys.path.insert(0, os.path.dirname(__file__))
sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..'))
import test_academy as T  # noqa: E402
from app.igl import academy, academy2, coach  # noqa: E402


class Relogio:
    def __init__(self):
        self.t = 1_000_000.0

    def __call__(self):
        return self.t


def _prep(d, limite=5):
    deb, rp = T.base()
    P = T.perfil(d, deb, rp)
    A = lambda m, r, c=None, q=None: academy.api(m, r, q or {}, c, P, d)  # noqa: E731
    e = A('POST', 'academy/iniciar', {'partida': 1, 'r': 1, 'relogio': '1:25', 'tempo_limite': limite})
    assert 'erro' not in e, e
    return P, A, e


def _com_relogio(fn):
    def w():
        rel = Relogio()
        orig = academy.time.time
        academy.time.time = rel
        try:
            fn(rel)
        finally:
            academy.time.time = orig
    w.__name__ = fn.__name__
    return w


@_com_relogio
def test_tempo_comeca_quando_utilizavel_e_sobrevive_a_recarregar(rel):
    with tempfile.TemporaryDirectory() as d:
        P, A, e = _prep(d)
        rel.t += 30   # 30 s carregando (radar lento): não conta
        p1 = A('POST', 'academy/pronto', {'id': e['id'], 'carregamento_ms': 30000})
        assert p1['decorrido_s'] == 0 and p1['limite_s'] == 5 and p1['aberturas'] == 1
        rel.t += 2
        p2 = A('POST', 'academy/pronto', {'id': e['id']})   # recarregar / voltar com Esc
        assert p2['decorrido_s'] == 2 and p2['aberturas'] == 2, 'recarregar não zera o relógio'


@_com_relogio
def test_mudancas_no_limite_e_travamento_depois(rel):
    with tempfile.TemporaryDirectory() as d:
        P, A, e = _prep(d)
        ops = [o['id'] for o in e['opcoes']]
        A('POST', 'academy/pronto', {'id': e['id']})
        rel.t += 1.5
        assert A('POST', 'academy/escolha', {'id': e['id'], 'opcao': ops[0]})['ok']
        rel.t += 1.5
        A('POST', 'academy/escolha', {'id': e['id'], 'opcao': ops[1]})
        rel.t += 2.0   # exatamente no limite (5 s): ainda vale
        A('POST', 'academy/escolha', {'id': e['id'], 'opcao': ops[2]})
        rel.t += 0.5   # depois do limite: bloqueada
        r = A('POST', 'academy/escolha', {'id': e['id'], 'opcao': ops[0]})
        assert r['travada'] and r['escolha']['opcao'] == ops[2]
        rel.t += 20   # justificativa concluída depois do limite
        out = A('POST', 'academy/responder', {'id': e['id'], 'opcao': ops[0], 'justificativa': 'terminada depois', 'tempo_justificativa_s': 20.4})
        t = out['tentativa']
        assert t['resposta']['opcao'] == ops[2], 'depois do limite vale a escolha travada'
        assert t['resposta']['justificativa'] == 'terminada depois'
        tp = t['tempos']
        assert tp['primeira_escolha_s'] == 1.5 and tp['ultima_alteracao_s'] == 5.0 and tp['alteracoes'] == 2 and tp['bloqueadas'] == 1
        assert tp['decisao_definitiva_s'] == 25.5 and tp['opcao_enviada'] == ops[0] and 'utilizavel_srv' not in tp


@_com_relogio
def test_sem_escolha_ate_o_limite_primeira_depois_fica_fora_do_tempo(rel):
    with tempfile.TemporaryDirectory() as d:
        P, A, e = _prep(d)
        ops = [o['id'] for o in e['opcoes']]
        A('POST', 'academy/pronto', {'id': e['id']})
        rel.t += 8
        assert A('POST', 'academy/escolha', {'id': e['id'], 'opcao': ops[1]})['escolha'] == {'opcao': ops[1], 'fora_do_tempo': True}
        rel.t += 1
        assert A('POST', 'academy/escolha', {'id': e['id'], 'opcao': ops[0]})['travada']
        t = A('POST', 'academy/responder', {'id': e['id'], 'opcao': ops[0]})['tentativa']
        assert t['resposta']['opcao'] == ops[1] and t['resposta']['expirou']


@_com_relogio
def test_sem_limite_nada_trava(rel):
    with tempfile.TemporaryDirectory() as d:
        P, A, e = _prep(d, limite=0)
        ops = [o['id'] for o in e['opcoes']]
        A('POST', 'academy/pronto', {'id': e['id']})
        rel.t += 100
        A('POST', 'academy/escolha', {'id': e['id'], 'opcao': ops[0]})
        rel.t += 100
        assert A('POST', 'academy/escolha', {'id': e['id'], 'opcao': ops[1]})['ok']
        t = A('POST', 'academy/responder', {'id': e['id'], 'opcao': ops[1]})['tentativa']
        assert t['resposta']['opcao'] == ops[1] and not t['resposta']['expirou']


def test_alternativas_contextuais_sem_redundancia():
    with tempfile.TemporaryDirectory() as d:
        P, A, e = _prep(d, limite=0)
        ids = [o['id'] for o in e['opcoes']]
        txt = [o['texto'] for o in e['opcoes']]
        assert len(set(txt)) == len(txt) and ids[-1] == 'outra'
        assert 'manter' not in ids, 'sem estratégia registrada, "seguir a estratégia" não aparece (seria igual a manter)'
        assert 'buscar_c4' not in ids, 'C4 está com um aliado vivo'
        om = {o['id']: o['motivo'] for o in e.get('alternativas_omitidas', [])} if 'alternativas_omitidas' in e else {}
        assert not om, 'motivos das omitidas só aparecem depois da resposta'
        t = A('POST', 'academy/responder', {'id': e['id'], 'opcao': ids[0]})['tentativa']
        assert any(o['id'] == 'manter' for o in t['alternativas_omitidas'])
    # regras isoladas
    est = dict(lado='CT', vivos=[2, 4], relogio=50, c4=dict(plantada=False), compra_time='full', aliados=[], adversarios=[])
    ops, omit = academy.alternativas(est, None, None)
    assert 'save' in [o['id'] for o in ops], 'CT 2x4 pode salvar'
    est.update(vivos=[5, 5])
    ops, omit = academy.alternativas(est, None, None)
    assert 'save' not in [o['id'] for o in ops] and any(o['id'] == 'save' for o in omit)


def test_continuacao_so_depois_da_resposta_e_coach_rastreavel():
    with tempfile.TemporaryDirectory() as d:
        P, A, e = _prep(d, limite=0)
        assert academy2.continuacao(d, P, e['id']).get('erro'), 'nada do futuro antes da resposta'
        assert academy2.api('GET', 'academy2/coach', {'id': [e['id']]}, None, P, d).get('erro')
        A('POST', 'academy/responder', {'id': e['id'], 'opcao': e['opcoes'][0]['id'], 'confianca': 60})
        c = academy2.continuacao(d, P, e['id'], 'time')
        assert c['quadros'] and c['quadros'][0]['t_rel'] == 0 and c['duracao'] > 0
        visao_time = {a[0]: a[5] for a in c['quadros'][2]['ad']}
        assert set(visao_time.values()) <= {'visto agora', 'última posição vista', 'desconhecido', 'eliminado'}
        assert any(a[1] is None for a in c['quadros'][2]['ad'] if a[4]), 'na visão do time o adversário desconhecido não tem posição'
        esp = academy2.continuacao(d, P, e['id'], 'espectador')
        assert all(a[1] is not None for a in esp['quadros'][2]['ad'] if a[4])
        an = coach.analisar(d, P, e['id'])
        itens = [i for xs in an['secoes'].values() for i in xs]
        assert itens and all(i['tipo'] in coach.TIPOS for i in itens)
        assert all(i['origem'] or i['tipo'] == 'fato' and i['id'] in [x['id'] for x in an['secoes']['limitacoes']] for i in itens), 'cada conclusão tem origem'
        assert '4 contra 4' in an['secoes']['resumo'][0]['texto'], an['secoes']['resumo'][0]
        assert 'nota' not in json.dumps(an, ensure_ascii=False).lower().replace('nada aqui é nota', '').replace('não há nota', '')
        assert '[c1]' in coach.prompt_llm(an) and coach.gerar_texto(an, 'nenhum').get('erro')


def test_continuacao_killfeed_acumulado_por_quadro():
    """Regressão: a continuação mostrava "Nenhum abate até aqui" com 2x1 no relógio. O killfeed tem de acumular os abates
    de antes e depois do corte até o quadro atual, igual nas duas perspectivas, e bater com os vivos do quadro."""
    with tempfile.TemporaryDirectory() as d:
        P, A, e = _prep(d, limite=0)
        A('POST', 'academy/responder', {'id': e['id'], 'opcao': e['opcoes'][0]['id']})
        for persp in ('time', 'espectador'):
            c = academy2.continuacao(d, P, e['id'], persp)
            ab = c['abates']
            assert [x['t_rel'] for x in ab] == [-18.0, -9.5, 15.0, 40.0], ab
            q0 = c['quadros'][0]
            assert q0['n_abates'] == 2, 'no corte já havia 2 abates (antes do corte)'
            for q in c['quadros']:
                mortos = 10 - sum(q['vivos'])
                assert q['n_abates'] == mortos, (q['t_rel'], q['n_abates'], q['vivos'])
                assert all(x['t_rel'] < q['t_rel'] + 1e-9 for x in ab[:q['n_abates']])
            assert c['quadros'][-1]['n_abates'] == 4
            fr = {round(q['t_rel'], 2): q['n_abates'] for q in c['quadros']}
            assert fr[15.0] == 2 and fr[15.5] == 3, 'abate exatamente no instante do quadro só conta depois (regra dos vivos)'


def test_killfeed_da_tela_nao_corta_a_lista():
    """Regressão: o painel mostrava só os 6 últimos abates (slice(-6)) sem avisar. A lista tem de ser completa, com rolagem."""
    import re
    js = open(os.path.join(os.path.dirname(__file__), '..', 'web', 'igl_academy_im.js'), encoding='utf-8').read()
    trecho = js[js.index("const f = el('div', 'aci-feed')"):js.index("inf.append(f);")]
    assert not re.search(r'ab\.slice\(\s*-', trecho), 'killfeed não pode cortar a lista'
    assert 'ab.forEach' in trecho and 'aci-feed-l' in trecho
    css = open(os.path.join(os.path.dirname(__file__), '..', 'web', 'igl_academy_im.css'), encoding='utf-8').read()
    assert re.search(r'\.aci-feed-l\{[^}]*overflow-y:auto', css), 'lista com rolagem'


if __name__ == '__main__':
    n = 0
    for nome, f in list(globals().items()):
        if nome.startswith('test_') and callable(f):
            f()
            n += 1
    print(f'{n} testes de tempo/alternativas/continuação/Coach passaram')
