# IGL — geometria: como funciona hoje e o que falta

Estado em 12/12/2026 (0.1.46). Módulos: `app/motor/replay.py`, `app/motor/pacote.py`, `app/igl/replaydata.py`,
`app/igl/navegavel.py`, `app/igl/regioes.py`, `app/igl/validacao.py`; tela Mapa › Regiões do mapa.
A geometria avançada **não** é requisito para publicar a 0.1.46.

## 1. Coordenada Z (altura)
- **Leitura**: a demo é lida a cada 16 ticks (0,25 s) com `X, Y, Z, yaw, health…` (`replay.py`). O Z sempre foi lido;
  até a 0.1.45 só servia para a marca `lw` (abaixo do andar inferior) e era descartado.
- **Armazenamento (desde 0.1.46)**: coluna `z` (inteiro, unidades do jogo/Hammer) em `_frames.csv` e **índice 9 opcional**
  de cada segmento de `quadros` em `rp_<k>.json` (`None` quando o jogador está morto ou sem dado). Arquivos antigos
  não têm o índice 9 e continuam válidos; nada é reescrito.
- **Leitura no programa**: `replaydata.carrega` monta `rp['z']`; `replaydata.z_antes(rp, r, p, t)` devolve a altura no
  último quadro antes de `t` (mesma regra de `yaw_antes`) ou `None`.
- **Só demos processadas a partir da 0.1.46** têm altura. As 10 partidas do perfil de teste foram processadas antes:
  nelas, `posicoes_com_z = 0`.
- **Uso atual**: só no motor espacial (andar das células observadas). Distâncias de retake, lurker e plano × execução
  continuam no plano (próximo ciclo).

## 2. Identificação de andares
- `navegavel.andar_por_z(radar, z)`: `inferior` se `z < limite`, senão `superior`; `None` sem altura ou em mapa de um
  andar. Nunca é usado para decidir linha de visão ou ligação entre lugares.
- Regiões também têm o campo `andar` (o radar `_lower` cria regiões no andar inferior).

## 3. Origem dos limites de altura
Metadados de radar do próprio jogo (`verticalsections`, carregados em `app/motor/mapdata.py`), não valores escolhidos
por nós:

| Mapa | Limite (z) | Fonte |
|---|---|---|
| Nuke | −495 | `verticalsections.lower.AltitudeMax` |
| Train | −50 | idem |
| Vertigo | 11700 | idem |
| ar_baggage | −5 | idem |
| Demais mapas | — | sem `lower`: um andar só nos metadados |

São o mesmo corte que o jogo usa para trocar a imagem do radar. Em escadas e rampas perto do limite, a separação é
aproximada.

## 4. Regiões observadas e células navegáveis estimadas
- Grade de 8 px do radar (128 × 128 células). Para cada partida do mapa, cada jogador **vivo** a cada 0,5 s conta 1 na
  célula onde está, no andar dado pela altura. Sem altura (demos antigas), a contagem vai para `sem_andar` e entra nos
  dois andares, marcada.
- Cache em `<dados>/igl/navegavel/<radar>.json`, refeito quando muda o conjunto de partidas.
- **O que isso é**: evidência de lugares por onde jogadores **passaram nas suas demos**.
- **O que não é**: a geometria navegável. Lugares raros ou nunca usados não aparecem; **ausência de posições não prova
  que a área é inacessível**. Por isso o nome na interface é "posições observadas", e não "área navegável".

## 5. Contornos sugeridos
`navegavel.sugestao`: pega as células observadas **dentro** da região, junta os cantos e calcula a envoltória convexa.
É uma proposta: aparece tracejada em verde, não grava nada, e só muda a região se você aplicar e salvar (ou usar
"Corrigir" na revisão assistida). O nome personalizado é mantido. Limite conhecido: a envoltória convexa preenche
reentrâncias (pode cobrir uma parede entre dois corredores usados).

## 6. Classificação da confiabilidade
Ordem de prioridade (`navegavel.classifica` + revisão):
1. **Validada** — você marcou (editor ou "Aprovar" na revisão).
2. **Editada** — você mudou, ainda sem validar.
3. **Rejeitada por você** — proposta que você rejeitou; continua em uso até ser corrigida ou excluída.
4. **Proposta com evidência observada** — ≥ 20 posições e ≥ 15% das células da região com posições.
5. **Proposta com pouca evidência** — há posições, abaixo desses limites.
6. **Proposta sem evidência** — nenhuma posição dentro.
A evidência observada só qualifica propostas automáticas; nunca vira base de avaliação definitiva. Os limiares (20 e
15%) são escolhas descritivas, não validadas.

## 7. A malha de navegação (Navigation Mesh) oficial
A frase "não está disponível offline" das entregas anteriores juntava situações diferentes. Separadas:

| Situação | Estado |
|---|---|
| Ausência no ambiente atual | **Sim.** O programa e o ambiente de desenvolvimento não têm arquivos `.nav` nem o jogo instalado. |
| Ausência na instalação local do jogo | **Não verificado.** Não acessei o seu PC (regra do projeto). Pelo que a comunidade documenta, o CS2 traz a malha dentro dos arquivos do mapa. |
| Arquivo empacotado | **Provável.** Os mapas do CS2 ficam em pacotes VPK; a malha teria de ser extraída de lá por um leitor de VPK. |
| Formato incompatível | **Não comprovado.** O formato `.nav` do CS2 é diferente do CS:GO. Existe leitor de terceiros: a biblioteca **awpy 3.7.0** (licença MIT) tem `NavMesh` para arquivos `.nav` do CS2, com áreas e busca de caminho. |
| Ausência de parser | **No programa, sim.** A awpy tem um, mas não está incluída. Ela exige `polars ≥ 2` e baixa malhas já extraídas de releases do GitHub (`pnxenopoulos/awpy-data`). |
| Limitação técnica comprovada | **Nenhuma.** Neste ambiente não deu para baixar as malhas da awpy (o acesso ao repositório de dados é bloqueado), então nada foi testado com dados reais. Isso é limite do ambiente, não do jogo. |

**Caminho viável para o próximo ciclo:** (a) avaliar a awpy (compatibilidade de versão do polars, tamanho no instalador,
licença dos dados extraídos); (b) ler o `.nav` da instalação local do jogo, **com a sua autorização**, só leitura; ou
(c) importar um `.nav` que você fornecer.

## 8. Regras que valem sempre
- Posições observadas ≠ geometria completa. Ausência de posições ≠ área inacessível.
- Altura sozinha não confirma linha de visão nem ligação entre lugares.
- Propostas automáticas nunca são base de avaliação definitiva.
- Os mesmos limites aparecem na tela (painel da região e revisão assistida).
