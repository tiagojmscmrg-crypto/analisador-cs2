# Geometria real dos mapas do CS2 — diagnóstico, arquitetura, riscos e critérios (próximo ciclo)

Estado: **proposta, nada implementado.** Primeiro passo: prova de conceito só na Mirage. Nada aqui é afirmado como
existente sem a comprovação indicada na coluna "Como comprovar".

## 1. Diagnóstico técnico

### 1.1 O que pode existir e o que já foi comprovado
| Dado | Onde pode estar | Comprovado? | Como comprovar (só leitura) |
|---|---|---|---|
| Arquivos do mapa (VPK do Source 2) | instalação do jogo, pasta `game/csgo/maps/` | **Não** no seu PC (não acessado) | listar a pasta com a sua autorização; nada é copiado sem pedir |
| Malha de navegação (`.nav`) | dentro do pacote do mapa ou em arquivo solto; a awpy a publica pronta | Existência documentada pela awpy (lê e publica `.nav` do CS2); **não verificada** no seu PC | abrir o VPK com um leitor de VPK e procurar `.nav` |
| Altura por área | campo dos polígonos da malha (centros com X, Y, Z) | documentado pela awpy (`centroid` com Z); não testado aqui | ler a malha da Mirage e conferir Z contra posições das demos |
| Conexões entre áreas, escadas | malha de navegação (`connections`, `ladders_above/below`) | documentado pela awpy; não testado | idem |
| Superfícies e obstáculos (colisão) | malha de física do mapa (formato KV3/VPhys); a awpy publica `.mesh` derivado | documentado pela awpy; não testado | idem |
| Portas que se movem, fumaças, penetração | **não** estão na colisão estática | limitação declarada pela própria awpy | — |
| Posições dos olhos | não são as posições do jogador | limitação declarada pela awpy | usar altura dos olhos fixa e marcar como aproximação |

### 1.2 Ferramentas existentes
| Ferramenta | O que faz | Licença | Source 2 | Prós | Contras / riscos |
|---|---|---|---|---|---|
| **awpy 3.7** (Python + extensão em Rust) | `NavMesh` (achar área de um ponto X/Y/Z, caminho), `VisibilityChecker` (linha de visão na colisão estática); dados baixados de `awpy-data` por versão do jogo, com checksums | MIT (biblioteca); **licença dos dados `awpy-data` não informada** | Sim (CS2) | pronta, mantida, mesma origem que muitos projetos de análise | exige `polars ≥ 2` (o programa usa `polars ≥ 1`: atualização a testar com `demoparser2`); baixar dados depende da rede e da versão do jogo |
| **Source 2 Viewer / ValveResourceFormat** (C#, CLI) | abre VPK, lista e exporta arquivos, lê malha de navegação | MIT | Sim | lê direto da instalação local, sem depender de terceiros para os dados | .NET; o formato muda com atualizações do jogo |
| **cs2-nav** (Rust/PyO3, derivado da awpy) | malha + colisão | ver crate | Sim | rápido | projeto menor; manutenção incerta |
| **Leitor próprio** | ler VPK e `.nav` em Python | nosso | — | sem dependências | maior risco: formato binário pode mudar a cada atualização |

### 1.3 Limitações técnicas reais (independem de código)
- Colisão estática ≠ jogo: fumaça, portas, props móveis e penetração não entram.
- Malha de navegação descreve onde um bot anda, não onde um jogador consegue ficar (boosts, pulos, caixas).
- Os arquivos mudam com atualizações do jogo: tudo precisa ser marcado com a versão (build) de onde saiu.
- Radar 2D e mundo 3D têm transformação própria (já existe no programa: `mapdata.py`).

## 2. Arquitetura proposta
```
[fonte]                       [importador, sob demanda]          [dados do programa]                  [uso]
instalação do jogo (só leitura) ─┐
arquivo .nav fornecido por você ─┼─> app/igl/geometria/importar.py ─> <dados>/igl/geometria/de_mirage/  ─> camada no radar
awpy-data (se aprovado)       ─┘    (versão, origem, checksum)        malha.json (áreas, Z, conexões)     revisão assistida
                                                                      colisao.bin (opcional)               (comparação)
```
- **Camada separada.** A geometria entra como camada nova (`igl/geometria/<mapa>/`), com origem, versão do jogo e
  checksum. Regiões, nomes personalizados, revisões, histórico e o radar original **não são tocados**.
- **Nada automático vira validação.** A geometria alimenta: (a) desenho opcional sobre o radar; (b) cobertura de cada
  região (quanto da área navegável ela cobre); (c) sugestão de contorno a partir das áreas da malha, que entra na
  revisão assistida como mais uma proposta. Regiões já aprovadas por você continuam aprovadas; se a geometria
  discordar, aparece um aviso para você decidir.
- **Sem rede por padrão.** Importar da instalação local (com autorização, só leitura) ou de arquivo seu. Baixar de
  `awpy-data` só se você aprovar, depois de conferir a licença dos dados.
- **Ligado e desligado por mapa.** Se a importação falhar ou o jogo mudar, o programa volta ao comportamento atual.

## 3. Prova de conceito — só Mirage
1. Comprovar a fonte: listar (com a sua autorização) a pasta de mapas do jogo; ou usar a malha publicada pela awpy em
   ambiente de teste, sem incluir no programa.
2. Ler a malha da Mirage: número de áreas, faixa de Z, conexões.
3. Tela de comparação no radar original (sem alterar a estética): contornos atuais × posições observadas nas demos ×
   áreas da malha, com controles para ligar cada camada.
4. Medidas automáticas por região (abaixo) e relatório.
5. Você decide se segue para os outros mapas.

## 4. Riscos
| Risco | Efeito | Mitigação |
|---|---|---|
| Arquivo não está na instalação ou está empacotado de forma diferente | PoC sem dado | comprovar antes de escrever o importador; alternativa: arquivo fornecido por você |
| Licença dos dados `awpy-data` indefinida | não poder distribuir | não incluir dados no instalador; importar só localmente |
| `polars ≥ 2` exigido pela awpy | quebra da leitura de demos | testar em ramo separado com a suíte toda; ou usar só o leitor do `.nav` |
| Atualização do jogo muda o formato | importação falha | versão e checksum gravados; recusa limpa e volta ao comportamento atual |
| Tamanho do instalador | download maior | dados por mapa sob demanda, fora do instalador |
| Confundir malha com "onde dá para ficar" | conclusões erradas | rótulo na tela; nada vira avaliação definitiva |

## 5. Critérios objetivos de aceitação (PoC Mirage)
1. **Fonte comprovada**: arquivo identificado com caminho, tamanho, versão do jogo e checksum registrados.
2. **Leitura**: todas as áreas da malha lidas; nenhuma coordenada fora dos limites do radar da Mirage.
3. **Alinhamento**: ≥ 98% das posições observadas nas 3 demos da Mirage (vivos, a cada 0,5 s) caem dentro de uma área
   da malha ou a ≤ 32 unidades dela, no plano; com altura, ≥ 95% com diferença ≤ 72 unidades.
4. **Comparação visual**: captura do radar original com as três camadas, sem mudança de cores, imagens ou nomes.
5. **Cobertura por região**: para cada uma das 52 regiões, % da área coberta pela malha e posições observadas fora da
   malha, em tabela.
6. **Preservação**: arquivos de regiões, revisões, histórico, nomes e backup idênticos (byte a byte) antes e depois
   da importação; desligar a camada volta à tela atual.
7. **Desempenho**: importação da Mirage < 10 s; desenho da camada < 100 ms; nada carregado se a camada estiver
   desligada.
8. **Sem rede** no caminho padrão; nenhuma escrita na pasta do jogo.
Se os critérios 1 a 3 falharem, a PoC para e o motivo fica registrado; nada vai para os outros mapas.
