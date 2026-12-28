# P2 — Trocas: estatística histórica e evidência verificável

Este documento registra o contrato de trocas da P2 (etapas 3, 3.1, 3.2 e a preparação da etapa 4) e as pendências obrigatórias para fechar a P2. O KAST, que lê este contrato, está em `docs/P2_KAST.md`.

## As duas camadas (sempre separadas)

| Camada | Onde | O que é | Para que serve |
|---|---|---|---|
| **Estatística histórica** | `estat.trocas.classifica`; no `kills_all` corrigido: `troca`, `trocado`, `vinga`, `vingada_por`, `vingada_sem_par` | Regra oficial (janela de 5 s, intervalo [0, 5], uma troca por morte, pareada com a morte mais recente), aplicada na ordem da lista e com o que a fonte registra | Totais e referências: placar, IGL, P1 (237/356 trocas, 61 cadeias, 139 oportunidades). Não muda. |
| **Evidência verificável** | `estat.trocas.verificavel`, chamado por `correcoes.corrige_troca`; no `kills_all`: `troca_verificavel`, `troca_motivos`, `troca_kill_verificavel`, `vinga_verificavel`, `vingada_por_verificavel`, `vingada_sem_par_verificavel` | A mesma regra aplicada a todo mundo compatível com a fonte. O mundo fixa o que a fonte não registra: a ordem no mesmo tempo registrado (sem tick, ou mesmo tick sem sequência), a equipe desconhecida, a identidade ausente ou ambígua e o tempo inválido. Um fato só é comprovado quando é o mesmo em todos os mundos | Interpretações táticas: a Central e, a partir da etapa 4, o KAST |

**Regras de uso:**
- Nenhum consumidor cria regra paralela de confiabilidade: todos leem o contrato.
- Uma interpretação tática (apoio, resposta, falta de troca) só usa a camada verificável.
- A marca histórica só aparece como nota e nunca prova ordem.

## Decisões de produto

- **Vingada sem par:** na estatística não é trocada, mas fica distinguível de uma morte sem resposta, porque houve resposta. Não serve como evidência de falta de apoio tático e fica fora da base de "Morte sem troca".
- **Ordem não comprovada:** quando a classificação depende de uma ordem que a fonte não comprova, o estado verificável é indeterminado, qualquer que seja a ordem da lista.
- **Equipe desconhecida:** nunca é presumida como adversário. `estat.ids.equipe` reconhece só `meu` e `inimigo`/`adv`/`adversario`.
- **Mundo:** só é reconhecido com evidência explícita (arma `world` ou `planted_c4`). Matador ausente não comprova mundo nem suicídio.
- **Pós-round:** um evento pós-round (`correcoes.fora_do_round`) fica fora do pareamento e dos indicadores de round. Um abate comprovadamente posterior ao encerramento não gera troca, mesmo dentro de 5 s.

## Candidatos e deduplicação na camada verificável (etapa 4)

- **Identidade ausente:** os candidatos são os jogadores do elenco e toda identidade observada nos eventos do round, inclusive a de quem está fora do placar. A equipe dela não é presumida: sem equipe reconhecida, fica aberta (as duas opções nos mundos).
- **Tempo inválido:** na camada histórica, o tempo inválido vale 0 e a linha que repete matador e vítima de uma eliminação no instante 0 é descartada como repetição (compatibilidade). Na camada verificável, esse 0 artificial não prova que é o mesmo evento: a linha é avaliada (`classifica(..., tempo_marcado=True)`), e as duas mortes da mesma vítima ficam indeterminadas (`morte duplicada`, `tempo inválido`). A repetição com o mesmo tempo válido continua `duplicada`.
- **Partida da linha (etapa 4.1):** gramática única de inteiro exato (`estat.ids.partida`); linha com partida ilegível fica `invalida` (motivo `partida ilegível`), e um round que falha na leitura fica sem troca, com o motivo, sem derrubar os demais.
- **Acima do limite de mundos:** a avaliação por vizinhança só afirma o que vale em todo mundo. `troca_kill_verificavel` None é uma afirmação (o abate comprovadamente não é troca) e o oráculo dos testes a confere.

## Leitura única da fonte e efeito na camada histórica

As duas camadas leem a fonte do mesmo jeito:
- **Identidade** (`correcoes.identidade`): None, texto vazio, booleano, NaN e inf são identidade ausente; um número finito é legítimo (0 → '0').
- **Exclusão** (`correcoes.fora_do_round` com `correcoes.logico`): valida falso ou pos_round verdadeiro, aceitos como booleano, 1/0 (inclusive em texto), `true`/`false` ou `sim`/`não`.
- **Tempo e round** (`correcoes.tempo`/`rodada`): a mesma gramática da Central e do Replay.

Por isso a marca histórica só muda em entradas que a fonte não sustenta, e nenhuma delas aparece nos dados reais (237/356 trocas, IGL, 61 cadeias e 139 oportunidades da P1 continuam iguais):
- um nome NaN ou booleano antes era um jogador "nan"/"True" e agora é identidade ausente;
- valida 0/'0' ou pos_round 1/'1'/' true' antes entravam no pareamento e agora ficam fora (decisão de produto: abate depois do encerramento não gera troca, nem estatística).

## Telas que leem o fato de troca (etapa 5)

`app/fato_troca.py` é a única tradução do contrato para as telas. A Central (`synq`) usa as mesmas funções (`ESTADO`, `estatistica`, `autoria`, `troca`, `sem_par`, `historica`).

| Tela | Fonte servida (`servidor._deb`) | O que muda | Gravado preservado em |
|---|---|---|---|
| Replay, painel do lance ("Apoio e troca") | `kills_all.troca_fato` (localizado por `web/js/troca.js`) | Sai a regra JS própria (`onda15.js`, colega elimina o matador em (t, t+5]) | não se aplica (não havia campo) |
| Coach do Replay, `all_momentos` e Treino | `fato_troca.corrige_momentos` (abate com `vinga_fato`; morte sua com `troca_fato`) | "Trade do colega" só com troca comprovada e com a morte vingada que o contrato registrou (abates simultâneos: desempate pela vítima do texto gravado); sem troca, "Kill depois da morte do colega". O erro "Sozinho" ("ninguém trocou") só com `nao_houve`; nos demais estados vira neutro ("Longe do time") | `cat_gravado`, `tipo_gravado`, `titulo_gravado`, `texto_gravado`, `rotulo_gravado` |
| Debrief: lances (duelos) | `fato_troca.corrige_lances` | `t_troca` / `quem_troca` só em `houve`; `troca_estado`, `troca_autoria`, `troca_fato` | `t_troca_gravado`, `quem_troca_gravado` |
| Debrief: rounds | `fato_troca.corrige_rounds` | `trocas` / `f_troca` contam só `houve`; `trocas_incertas` à parte | `trocas_gravado`, `f_troca_gravado` |
| Debrief: momentos para rever | `fato_troca.corrige_decisoes` | `troca` do lance ligado; na abertura em que você morreu, `desfecho_bom` pelo fato (None quando a troca não é conhecida) | `troca_gravado`, `quem_troca_gravado`, `desfecho_bom_gravado` |
| Nota da partida, item "sozinho, sem troca" | `notas` (lê `mortes_causa`) | numerador só com `nao_houve`; base só com as mortes de troca conhecida (houve ou não houve) | não se aplica |
| Causas de morte (`mortes_causa`) | `fato_troca.corrige_mortes_causa` | `trocado` = True (houve), False (não houve comprovado) ou None; a equipe vem do placar (não muda na troca de lado) | `trocado_gravado`; marca histórica em `trocado_estatistica` |

Regras: frase tática só pela camada verificável (`troca_estado`); "sem troca" só com `nao_houve`; vingada sem par, desconhecida e não se aplica nunca entram como falta de troca; as póstumas (`auto_vinganca_postuma`, `colega_ja_morto`) contam como troca no placar e nunca como apoio de colega; a autoria incerta é dita como tal. Eliminação de uma tabela que não se localiza no `kills_all` (tempo até 0,006 s, mesma vítima e matador) fica `incerto`. Sem o contrato, todas essas tabelas ficam com a troca desconhecida (nunca o valor gravado sem marca).

## Pendências obrigatórias para o fechamento da P2

1. **IGL: migrar as interpretações táticas para a camada verificável.** O IGL (`igl/rounds.mortes_round`, `igl/analise.trades`) pode manter por enquanto as marcas históricas nos totais. Antes de fechar a P2, toda leitura tática que ele fizer (apoio, resposta, trade kill como evidência) deve passar a ler `troca_verificavel` e as relações verificáveis do contrato.
2. **Equipe desconhecida na origem (`app/motor/extras.py`).** Ao montar o placar, o motor grava `inimigo` para qualquer jogador cuja equipe não coincide com a do dono, inclusive quando a equipe é desconhecida. Na leitura, a equipe desconhecida já não vira adversário (`estat.ids.equipe`), mas a origem ainda deve gravar a equipe desconhecida como tal.
3. **KAST (etapa 4):** feito. O componente T lê o contrato (`troca_verificavel`), sem regra própria (ver `docs/P2_KAST.md`).
4. **Leituras sem a normalização de partida do servidor.** Leem `rp/deb_<k>.json` ou `rp/rp_<k>.json` direto, sem `servidor._normaliza_partida` (linha de outra partida não é excluída; partida ilegível não é registrada): `app/igl/rounds.py` (`partida`), `app/igl/snapshot.py`, `app/igl/funcoes.py`, `app/igl/replaydata.py`, `app/estudo.py` (leituras de `rp_<k>.json` em `_tiros`, `_rp`, `round_detalhe` e `trilhas_pro`) e a Central (`synq._canonico`: a partida ausente vale a do arquivo, mas a linha de outra partida não é excluída). Serão adaptadas quando cada módulo for migrado; as telas migradas na etapa 5 leem só pelo servidor.
5. **Nome de jogador fixo no código (`web/js/onda11.js`, variável legada sem uso, e `web/js/onda17.js`).** Pré-existente. A variável ficou sem uso na etapa 5; a remoção fica para quando for autorizada, porque o diff levaria o nome ao pacote de revisão.

