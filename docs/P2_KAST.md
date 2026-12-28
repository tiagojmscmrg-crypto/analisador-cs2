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

**Cobertura dos eventos.** A tabela de eliminações (`kills_all`) pode estar ausente, inválida, parcial ou completa. Só a completa prova ausência: sem ela, K falso, S verdadeiro e T viram desconhecidos, e o que um evento gravado comprova continua valendo (o abate de adversário torna K verdadeiro; a própria morte torna S falso). A cobertura é do round, para todos os jogadores dele: fica parcial quando o contrato não leu alguma linha do round ou quando as mortes e os abates que as notas registram não cabem nos eventos distintos da tabela: cada evento serve a um só abate (de um matador possível) e a uma só morte (de uma vítima possível); repetição é o mesmo evento; morte pelo mundo, suicídio e team kill não servem de abate de adversário; e o round é o do jogo (o evento pós-round gravado no round seguinte com t < 0 conta para a nota desse round seguinte). A partida inteira fica parcial quando o arquivo traz linha que não é registro, linha de outra partida ou eliminação sem round legível. Tabela presente e vazia, sem contradição com as notas, é ausência comprovada de eventos.

**Eventos pós-round.** A fonte grava o evento depois do fim do round no round seguinte, com t < 0 (`valida` falso). Ele não entra em round nenhum: quem estava vivo no fim do round sobreviveu, e o abate ou a assistência pós-round não conta no round seguinte.

## Assistência: verificada, estimada ou desconhecida

1. **Verificada (`demo`).** A nota do round (`nota_rounds.detalhe`, gravada pelo motor a partir do assistente do `player_death`) conta as assistências pelo round do jogo, que já avançou nos eventos pós-round do round anterior. A nota prova assistência dentro do round só quando tem mais assistências do que os eventos pós-round gravados no round poderiam explicar. Sem assistência na nota, A é falso.
2. **Verificada (`eventos`).** Quando a nota não decide e, com a cobertura completa, não há no round nenhum abate de adversário por outro jogador que ele pudesse ter assistido, A é falso.
3. **Estimada (`replay`).** Senão, o contador de assistências do placar no replay (`replay_estado`) é usado como estimativa. Verdadeira se o contador sobe logo depois de um abate que ele pode ter assistido; falsa só se todos esses abates ficam entre duas amostras sem subida. Ausência de subida observada não prova ausência de assistência: sem amostras que cubram os abates, fica desconhecida. Uma subida sem abate por perto é do pós-round, que o contador também conta. Homônimos (nome repetido no elenco ou no replay) não têm estimativa, e um abate sem tempo no round deixa a assistência desconhecida.
4. **Desconhecida.** Sem nota legível nem contador que cubra os abates; ou notas conflitantes do mesmo jogador-round.

## Resultado e qualidade

- Algum componente verdadeiro: o round conta, mesmo com outro desconhecido.
- Todos falsos: o round não conta.
- Nenhum verdadeiro e algum desconhecido: indeterminado.

A qualidade do resultado é `verificado` quando ele não depende de estimativa, `estimado` quando depende da assistência estimada e `indeterminado` quando não dá para saber.

## Presença e denominador único

- Um registro por (partida, round, identidade do jogador: SteamID64, ou o nome). Notas repetidas iguais contam uma vez; conflitantes contam uma vez, sem a assistência. Nota de jogador fora do placar fica de fora, com o motivo.
- A base (`kast_base`) é a presença gravada no placar (`rounds`), que já descarta desconexão e substituição: ausência legítima não entra na base. Round da base sem nota é **lacuna** (`kast_lacunas`), contado como indeterminado. Placar sem presença legível: a base são as notas (`kast_presenca = so_notas`); mais notas que a presença: as notas (`divergente`).
- A mesma base vale no placar, no histórico (`partidas.kast_base`), na Evolução, nas comparações e nas notas.

## Qualidade nas telas

- Placar e consultas históricas podem mostrar o estimado, sempre identificado (`(est.)`, ponto "estimado" na Evolução).
- Agregações dizem se incluem estimativa e a cobertura (`inclui estimativa em x de n; n de N partidas com KAST`; por mapa, `(est.) · n/N`). A leitura única está em `web/js/kast.js`.
- Notas de desempenho e recomendações diagnósticas usam só o KAST verificado. O estimado e o indeterminado aparecem no item da nota, identificados e fora da nota.
- Indeterminado fica fora das médias, com a faixa no valor pontual. Ausente nunca vira zero, nem diferença.

## Versões e compatibilidade

- **Placar** (`placar` servido): `kast` e `kast_pct` passam a ser os da versão 2 (rounds que contam, verificados ou estimados, sobre a base única). O gravado fica em `kast_gravado` e `kast_pct_gravado`. Campos novos: `kast_v` (2), `kast_estado` (`verificado` | `estimado` | `indeterminado` | `sem_dados`), `kast_verificados`, `kast_estimados`, `kast_indeterminados`, `kast_pct_max` (se todos os indeterminados contassem) `kast_rounds_presente`, `kast_base`, `kast_rounds_cobertos`, `kast_lacunas`, `kast_presenca` e `kast_motivo`.
- **Histórico** (`partidas` servido, de `indice.linha`): `kast_rounds` e `kast_pct` vêm do placar da versão 2; o gravado fica em `kast_rounds_gravado`.
- **Sem dados para o cálculo** (partida sem `nota_rounds`, linha sem partida legível, partida sem o contrato de trocas, ou falha no cálculo): `kast` fica None (`kast_estado = sem_dados`), nunca a versão gravada misturada com a recalculada.
- **Com rounds indeterminados**, o `kast` do placar é o limite inferior e a tela mostra a faixa (`kast_pct`–`kast_pct_max`). No histórico, `kast_rounds` fica None, com a faixa em `kast_rounds_min`/`kast_rounds_max`. As médias entre partidas e jogadores (Evolução, comparação com o histórico e com os outros jogadores, notas) usam só os valores sem rounds indeterminados.
- **Por round:** o conjunto `kast_rounds` (servido) tem K, A (e a fonte), S, T, resultado, qualidade, cobertura, registros, conflito e motivos de cada jogador-round.
- **Partida de cada linha:** gramática única de inteiro exato (`estat.ids.inteiro`/`partida`, em decimal exato: aceita `2`, `2.0`, `'2'`, `'2.0'`; recusa fração, booleano, texto e não finito, sem truncar nem arredondar). No servidor, o arquivo `rp/deb_<k>.json` é a origem: campo ausente ou ilegível vale `k` (nas tabelas que as telas e as notas agrupam por partida); linha de outra partida fica de fora; tabela que não dá para ler fica inválida, sozinha. O que fica de fora ou é reparado vai para o conjunto `exclusoes`, com o motivo. Uma linha, um round ou uma partida inválida não derruba o contrato, o KAST nem as notas das demais.
- Nenhum arquivo gravado é reescrito.

## Nos dados reais (15 partidas, 3146 jogador-rounds)

A versão 2 coincide com a proposta da etapa 0 nos 150 jogador-partidas. Difere do placar gravado em 7, cada um por ±1 round, todos por eventos pós-round contados no round seguinte pelo motor. Ver `RELATORIO-P2-ETAPA4.md` no pacote da etapa.
