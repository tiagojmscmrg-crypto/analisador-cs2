"""Validação assistida: marcações de alternativas e revisão de regiões (local, com histórico; dados sintéticos)."""
import json
import os
import sys
import tempfile

sys.path.insert(0, os.path.dirname(__file__))
sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..'))
import test_academy as T  # noqa: E402
from app.igl import academy, validacao, regioes, backup  # noqa: E402


def _prep(d):
    deb, rp = T.base()
    P = T.perfil(d, deb, rp)
    A = lambda m, r, c=None, q=None: academy.api(m, r, q or {}, c, P, d)  # noqa: E731
    e = A('POST', 'academy/iniciar', {'partida': 1, 'r': 1, 'relogio': '1:25', 'tempo_limite': 0})
    return P, A, e


def test_alternativas_marcacao_historico_e_sugestao():
    with tempfile.TemporaryDirectory() as d:
        P, A, e = _prep(d)
        op = e['opcoes'][0]['id']
        assert validacao.marcar_alternativa(d, dict(tentativa=e['id'], opcao=op, marca='adequada')).get('erro'), 'antes da resposta não'
        A('POST', 'academy/responder', {'id': e['id'], 'opcao': op})
        assert validacao.marcar_alternativa(d, dict(tentativa=e['id'], opcao=op, marca='adequada'))['ok']
        assert validacao.marcar_alternativa(d, dict(tentativa=e['id'], opcao=op, marca='redundante', obs='igual à outra'))['ok']
        assert validacao.marcar_alternativa(d, dict(tentativa=e['id'], marca='sugestao', texto='Fake no B', obs='faltou'))['ok']
        assert validacao.marcar_alternativa(d, dict(tentativa=e['id'], opcao=op, marca='otima')).get('erro')
        assert validacao.marcar_alternativa(d, dict(tentativa=e['id'], marca='sugestao', texto='  ')).get('erro')
        v = validacao.alternativas_da_tentativa(d, e['id'])
        assert v['atual'][op]['marca'] == 'redundante' and v['atual'][op]['obs'] == 'igual à outra'
        assert len(v['historico']) == 3 and v['sugestoes'][0]['texto'] == 'Fake no B', 'histórico preservado'
        r = validacao.resumo_alternativas(d)
        assert r['tabela'][0]['redundante'] == 1 and r['tabela'][0]['adequada'] == 0, 'resumo usa só a marcação mais recente'
        assert 'não é uma validação estatística' in r['aviso'].lower()
        b = backup.exporta(d)
        assert len(b['aval_alternativas']) == 3, 'marcações entram no backup'


def test_revisao_de_regioes_aprovar_corrigir_rejeitar_adiar():
    with tempfile.TemporaryDirectory() as d:
        P, A, e = _prep(d)
        rv = validacao.revisao_regioes(d, P, 'de_mirage')
        assert rv['total'] > 10 and rv['feitas'] == 0 and len(rv['pendentes']) == rv['total']
        a, b, c, x = rv['pendentes'][:4]
        nome_b = next(r['nome'] for r in regioes.carrega(d, 'de_mirage')['regioes'] if r['id'] == b)
        assert validacao.revisar_regiao(d, dict(radar='de_mirage', id=a, acao='aprovar', obs='ok'))['ok']
        pol = [[100, 100], [200, 100], [200, 200], [100, 200]]
        assert validacao.revisar_regiao(d, dict(radar='de_mirage', id=b, acao='corrigir')).get('erro'), 'corrigir exige contorno'
        assert validacao.revisar_regiao(d, dict(radar='de_mirage', id=b, acao='corrigir', poligono=pol))['ok']
        assert validacao.revisar_regiao(d, dict(radar='de_mirage', id=c, acao='rejeitar', obs='não existe'))['ok']
        assert validacao.revisar_regiao(d, dict(radar='de_mirage', id=x, acao='adiar'))['ok']
        regs = {r['id']: r for r in regioes.carrega(d, 'de_mirage')['regioes']}
        assert regs[a]['status'] == 'validada'
        assert regs[b]['status'] == 'editada' and regs[b]['poligono'] == pol and regs[b]['nome'] == nome_b, 'nome personalizado mantido'
        assert regs[c]['status'] == 'proposta' and regs[x]['status'] == 'proposta', 'rejeitar/adiar não mudam a região'
        rv = validacao.revisao_regioes(d, P, 'de_mirage')
        assert rv['feitas'] == 3 and x in rv['pendentes'] and rv['pendentes'][-1] == x, 'adiada volta no fim da fila'
        assert len(rv['historico']) == 4
        assert 'validação estatística' in rv['aviso']
        assert len(backup.exporta(d)['revisao_regioes']) == 4


if __name__ == '__main__':
    n = 0
    for nome, f in list(globals().items()):
        if nome.startswith('test_') and callable(f):
            f()
            n += 1
    print(f'{n} testes da validação assistida passaram')
