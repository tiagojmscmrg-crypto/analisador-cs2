# P2 — KAST: definição única (versão 2)

O KAST de um jogador é a quantidade de rounds em que ele fez um abate (K), deu uma assistência (A), sobreviveu (S) ou teve a morte trocada (T). A definição está em `app/estat/kast.py` e é calculada na leitura por `correcoes.corrige_kast`, sem reanalisar a demo.

## Componentes

Cada componente é verdadeiro, falso ou desconhecido. A falta de informação nunca vira falso.

| Componente | Verdadeiro | Desconhecido |
|---|---|---|
| **K** | Abate de adversário dentro do round, com identidades e equipes conhecidas | Sem abate comprovado, algum abate pode ser dele contra um adversário: matador ausente (sem evidência de mundo) ou homônimo, vítima sem equipe ou ausente |
| **A** | Assistência em abate de adversário dentro do round | Nenhuma fonte prova (ver abaixo) |
| **S** | Não morreu no round | Uma morte de vítima ausente ou homônima pode ser a dele |
| **T** | `troca_verificavel = trocada` (contrato de trocas). Não trocada, vingada sem par, team kill, suicídio e queda são falsos. Se sobreviveu, não se aplica | O contrato deixa a morte indeterminada, ou há mais de uma morte dele no round |

**Eventos pós-round.** A fonte grava o evento depois do fim do round no round seguinte, com t < 0 (`valida` falso). Ele não entra em round nenhum: quem estava vivo no fim do round sobreviveu, e o abate ou a assistência pós-round não conta no round seguinte.

## Assistência: verificada, estimada ou desconhecida

1. **Verificada (`demo`).** A nota do round (`nota_rounds.detalhe`, gravada pelo motor a partir do assistente do `player_death`) conta as assistências pelo round do jogo, que já avançou nos eventos pós-round do round anterior. A nota prova assistência dentro do round só quando tem mais assistências do que os eventos pós-round gravados no round poderiam explicar. Sem assistência na nota, A é falso.
2. **Estimada (`replay`).** Quando a nota não decide, o contador de assistências do placar no replay (`replay_estado`) é usado como estimativa: conta a subida do contador logo depois de um abate de adversário do round. Uma subida sem um abate desses por perto é do pós-round, que o contador do jogo também conta. É o contador, não o evento: o resultado fica marcado como estimado. Homônimos (nome repetido no elenco ou no replay) não têm estimativa, e uma subida com um abate sem tempo no round deixa a assistência desconhecida.
3. **Desconhecida.** Sem nota legível nem contador.

## Resultado e qualidade

- Algum componente verdadeiro: o round conta, mesmo com outro desconhecido.
- Todos falsos: o round não conta.
- Nenhum verdadeiro e algum desconhecido: indeterminado.

A qualidade do resultado é `verificado` quando ele não depende de estimativa, `estimado` quando depende da assistência estimada e `indeterminado` quando não dá para saber.

## Versões e compatibilidade

- **Placar** (`placar` servido): `kast` e `kast_pct` passam a ser os da versão 2 (rounds que contam, verificados ou estimados, sobre os rounds presentes na nota). O gravado fica em `kast_gravado` e `kast_pct_gravado`. Campos novos: `kast_v` (2), `kast_estado` (`verificado` | `estimado` | `indeterminado` | `sem_dados`), `kast_verificados`, `kast_estimados`, `kast_indeterminados`, `kast_pct_max` (se todos os indeterminados contassem) e `kast_rounds_presente`.
- **Histórico** (`partidas` servido, de `indice.linha`): `kast_rounds` e `kast_pct` vêm do placar da versão 2; o gravado fica em `kast_rounds_gravado`.
- **Sem dados para o cálculo** (partida sem `nota_rounds`, linha sem partida legível, partida sem o contrato de trocas, ou falha no cálculo): `kast` fica None (`kast_estado = sem_dados`), nunca a versão gravada misturada com a recalculada.
- **Com rounds indeterminados**, o `kast` do placar é o limite inferior e a tela mostra a faixa (`kast_pct`–`kast_pct_max`). No histórico, `kast_rounds` fica None, com a faixa em `kast_rounds_min`/`kast_rounds_max`. As médias entre partidas e jogadores (Evolução, comparação com o histórico e com os outros jogadores, notas) usam só os valores sem rounds indeterminados.
- **Por round:** o conjunto `kast_rounds` (servido) tem K, A (e a fonte), S, T, resultado, qualidade e motivos de cada jogador-round.
- **Partida de cada linha:** lida como o contrato de trocas a lê (`int`), para o KAST e o contrato verem as mesmas linhas. Uma partida que o contrato não lê (texto como `'2.0'`, NaN) hoje faz o contrato inteiro falhar na leitura (comportamento anterior à etapa 4); o KAST fica então sem dados em todas as partidas, nunca com o valor gravado.
- Nenhum arquivo gravado é reescrito.

## Nos dados reais (15 partidas, 3146 jogador-rounds)

A versão 2 coincide com a proposta da etapa 0 nos 150 jogador-partidas. Difere do placar gravado em 7, cada um por ±1 round, todos por eventos pós-round contados no round seguinte pelo motor. Ver `RELATORIO-P2-ETAPA4.md` no pacote da etapa.
