# IGL — resultados de testes (0.1.45, 12/12/2026)

Rodados no ambiente Linux de desenvolvimento.

## Tipos de teste (seção 10 do pedido da Fase 2.5)
| Tipo | Situação |
|---|---|
| Teste automatizado de backend | **Executado** — `test_igl.py` (16), `test_igl_validacao.py` (dados reais), `test_eventos`, `test_granadas`, `test_versoes`, `test_leitor`, `test_backup.mjs`, `test_regressoes_local` |
| Teste de interface web | **Executado** — `test_painel.py` em Chromium (1400 e 420 px) com as telas novas do IGL e do Playbook; capturas em 1920×1080 conferidas |
| Geração do instalador | Executada pelo GitHub Actions ao publicar (não é teste do aplicativo) |
| Instalação no Windows | **Pendente** — não há ambiente Windows disponível |
| Inicialização do aplicativo instalado | **Pendente** |
| Teste funcional do aplicativo instalado | **Pendente** |
| Migração de versão anterior (0.1.44 → 0.1.45 com dados reais) | **Pendente no Windows**; no Linux, o mesmo perfil de dados da 0.1.44 abre sem reanálise e sem erro |

O instalador ter sido gerado **não** valida o aplicativo instalado.

## Validação independente com as partidas reais (`test_igl_validacao.py`, 10 partidas / 201 rounds)
Uma implementação separada, que parte do **replay** (`rp_<k>.json`) e não do `kills_all`/`rounds_deb`, confere:
- resultado de cada round (replay_rounds) — 201/201 iguais;
- plant (instante, ±0,2 s) — iguais;
- ordem temporal das mortes — igual em todos os rounds;
- estados numéricos (primeira ocorrência por round, com presença do replay) — iguais em todas as partidas;
- trocas: regra única × implementação ingênua escrita à parte × placar calculado direto da demo por SteamID — 237 = 237 = 237 trade kills (todas as janelas por partida);
- consistência entre telas: trocas do Debrief corrigido = IGL; compra do Debrief corrigido = IGL; estados da tela Estudar = IGL;
- economia: caixa médio do time igual ao estado dos jogadores no replay (±150) em 377 de 402 times-round (94%).
Esta validação encontrou o erro do jogador que saiu (partida #2), corrigido antes da publicação.

Partidas auditadas anteriormente: **#15 (Dust2 13-7)** e **#16 (Nuke)** continuam cobertas por `test_regressoes_local.py`, incluindo as duas flashes do Pit no **round 6** (separadas, 3,4 s e 2,1 s, combate ambíguo) — passou.

Auditoria amostral de retakes (#15 e #16): R14 da #15 (CT, plant em A com 3x4) = concluído (desarme, 477 de dano, 1,5 m); #16 R13 = tentado sem sucesso (36 de dano, 0,6 m); #16 R15 = inconclusivo (sem dano, 15,8 m, nenhum CT longe no fim); #16 R19 = concluído. Conferidos no replay.

## Antes (0.1.44) × depois (0.1.45), mesmo perfil de dados
| Indicador | 0.1.44 | 0.1.45 | Por quê |
|---|---|---|---|
| Vitória (rounds) | 48,3% (97/201) | 48,3% (97/201) | — |
| Conversão 5x4 | 69,7% (62/89) | 68,4% (65/95) | partida #2: 14 rounds começavam 5x4 (adversário saiu) |
| Conversão 5x3 | 81,4% (35/43) | 81,2% (39/48) | idem |
| Conversão de vantagens | 69,7% (92/132) | 68,1% (92/135) | idem |
| Vitória após desvantagem | 32,2% (48/149) | 28,9% (41/142) | idem |
| Perdidos após +2 | 14,3% (12/84) | 14,8% (13/88) | idem |
| Vencidos após −2 | 10,3% (9/87) | 10,6% (9/85) | idem |
| Pós-plant próprio | 72,7% (32/44) | 72,7% (32/44) | — |
| Recuperação após plant adversário | 23,9% (11/46) | 23,9% (11/46) | — |
| Retakes tentados | — | 31,4% (11/35) | novo |
| Perdidos por tempo | 5,6% (5/90) | 5,6% (5/90) | — |
| Trade deaths (mortes trocadas) | 16,0% (120/749) | 14,8% (111/749) | cada eliminação vinga só a morte mais recente (9 "vingadas sem par") |
| Trade kills | 15,6% (110/705) | 15,7% (111/705) | suicídio/team kill fora; regra única |
| Pistol | 40,0% (8/20) | 40,0% (8/20) | — |
| Anti-eco | 77,8% (7/9) | 77,8% (7/9) | — |
| Force buy | 41,9% (13/31) | 41,7% (5/12) | compra parcial guardando dinheiro agora é half buy (28 rounds, 42,9%) |
| Eco | 6,7% (1/15) | 15,4% (2/13) | classificação pelo equipamento do jogo |
| Full × full | 57,4% (27/47) | 48,8% (39/80) | full a partir de 3500 no equipamento do jogo |
| Compras do seu time | pistol 20, eco 15, semi 33, force 31, full 102 | pistol 20, eco 13, half 28, force 12, full 128 | regra única |

Tela Estudar (estados): mudaram as mesmas células, pelo mesmo motivo (ex.: 5v4 62/89 → 65/95), e agora batem com o IGL.

## Desempenho
Consulta completa do IGL: ~0,6 s sem cache, ~0,06 s com cache; funções dos jogadores ~0,13 s; plano × execução < 0,1 s.
