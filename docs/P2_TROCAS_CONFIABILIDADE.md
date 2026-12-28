# P2 — Trocas: estatística histórica e evidência verificável

Este documento registra o contrato de trocas da P2 (etapas 3, 3.1 e 3.2) e as pendências obrigatórias para fechar a P2.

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

## Pendências obrigatórias para o fechamento da P2

1. **IGL: migrar as interpretações táticas para a camada verificável.** O IGL (`igl/rounds.mortes_round`, `igl/analise.trades`) pode manter por enquanto as marcas históricas nos totais. Antes de fechar a P2, toda leitura tática que ele fizer (apoio, resposta, trade kill como evidência) deve passar a ler `troca_verificavel` e as relações verificáveis do contrato.
2. **Equipe desconhecida na origem (`app/motor/extras.py`).** Ao montar o placar, o motor grava `inimigo` para qualquer jogador cuja equipe não coincide com a do dono, inclusive quando a equipe é desconhecida. Na leitura, a equipe desconhecida já não vira adversário (`estat.ids.equipe`), mas a origem ainda deve gravar a equipe desconhecida como tal.
3. **KAST (etapa 4):** o componente T deve ler o contrato (`troca_verificavel`), sem regras próprias.
