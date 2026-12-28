# P2: vocabulário único da troca nas telas (etapa 6)

Central, KAST, Debrief, Replay e Coach usam os mesmos termos. Os textos saem de dois lugares:
- `web/js/troca.js` (`csTroca.textos`, `frase`, `rotulo`, `textoCausa`, `resumoLance`), nas telas;
- `app/fato_troca.py` (momentos do Coach e do Treino), no servidor.

O fato vem do contrato canônico (`docs/P2_TROCAS_CONFIABILIDADE.md`).

## Termos

| Estado do fato | Selo curto | O que a explicação diz |
|---|---|---|
| `houve` com autoria `colega_vivo` | **trocada por colega vivo** | Conta no placar **e** foi apoio de colega. É o único estado que é apoio tático. |
| `houve` com autoria `auto_vinganca_postuma` | **troca póstuma da própria vítima** (do seu ponto de vista: *troca póstuma sua*) | A própria vítima eliminou o matador depois de morta (granada ou fogo). Conta no placar, mas não foi apoio de colega. |
| `houve` com autoria `colega_ja_morto` | **troca póstuma de colega** | Um colega que já tinha sido eliminado eliminou o matador. Conta no placar, mas não foi apoio de colega vivo. |
| `houve` com autoria `incerta` | **trocada; autoria incerta** | Conta no placar; não dá para afirmar se o autor ainda estava vivo. |
| `houve` sem a resposta identificada | **trocada; resposta não identificada** | Alguém do time eliminou o matador a tempo, mas a fonte não diz qual abate foi a resposta. |
| `vingada_sem_par` | **vingada sem par** | O matador caiu na janela, mas a troca foi dada a outra morte, mais recente. Houve resposta: não é falta de apoio. |
| `nao_houve` | **sem troca** | Ninguém do time eliminou o matador na janela. É o único estado que conta como falta de troca. |
| `nao_aplicavel` | **troca não se aplica** | Team kill, suicídio, mundo ou evento depois do fim do round, com o motivo. |
| `incerto` | **troca desconhecida** | A fonte não registra o suficiente. A explicação diz que **não é um erro do jogador** e traz os motivos. Quando há lacuna, também traz a resposta comprovada ao matador. |

O termo do CS2 "trade" continua nos títulos do Coach ("Trade do X") e nos rótulos das estatísticas do placar.

**Troca estatística ≠ apoio tático:**
- "Trocou" e "Foi trocado" (placar) são a regra estatística e incluem as trocas póstumas.
- O apoio de colega vivo é só a autoria `colega_vivo`.

## Denominadores, filtros, selos e recomendações

Regras que valem em todos os lugares:
- **"Sem troca"** e "sozinho, sem troca" só contam `nao_houve`.
- **Base das proporções:** só entram as mortes com a troca conhecida, ou seja, `houve` ou `nao_houve` (`csTroca.conhecida` e `notas`). Vingada sem par, desconhecida e não se aplica ficam fora da base.
- **Nunca viram erro do jogador:** a ausência de informação e a lacuna. Exemplos:
  - o erro "Sozinho" do Coach vira neutro;
  - o desfecho fica "desconhecido";
  - o KAST mostra "troca desconhecida".

| Onde | O que conta |
|---|---|
| Nota da partida, item "sozinho, sem troca" (`app/notas.py`) | numerador `nao_houve`; base com a troca conhecida |
| Evolução, meta "sozinho" (`onda7`, `onda8`) e gráfico por partida (`onda3`, `onda2`) | mesma regra |
| Mira: selo e resumo das mortes (`mira.js`) | selo pelo rótulo único; resumo sobre a base conhecida |
| Debrief: filtro "Minhas mortes sem troca" (`onda16`), "Trocas" (`onda10`) e grupo "Troca" (`onda11`) | `nao_houve` / `houve` |
| Debrief: desfecho do momento para rever (`onda13`) | pelo fato; desconhecido quando a troca não é conhecida |
| Replay: painel do lance (`onda15`), Coach (`coach.js`) e Central (`synq_central.js`) | `csTroca.textos` |
| KAST (`estat/kast.py`) | T pelo contrato e pela cobertura (`estat.trocas.na_cobertura`); motivos em linguagem natural |

## Proibido nas telas

O teste `tests/test_trocas_termos.py` falha se aparecer uma das frases da regra antiga. Elas descrevem um critério que não é o do contrato, ou tratam ausência de informação como falta de troca:
- "critério do programa";
- "Troca confirmada";
- "um colega elimina quem te matou";
- "vingaram um colega";
- "Não trocada:";
- "Possível troca";
- "troca não foi comprovada".

Ficam de fora do teste:
- as frases da P1 (`evidencia.js`, "troca oficial realizada por você"), que não foram reabertas;
- o IGL, cuja migração tática é uma pendência de fechamento.
