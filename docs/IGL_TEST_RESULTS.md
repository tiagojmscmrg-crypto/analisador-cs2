# IGL — resultados de testes

## Revisão antes da publicação da 0.1.46 (compilação 49696092984, commit 8a1f61c)
- Evidência (partida #10 R9, 1:18): o servidor tinha 7 abates até o quadro (1 antes do corte: 1:37 Aliado 5 →
  Adversário 2); a tela mostrava 6 (`slice(-6)`). Depois da correção: 7 itens + separador, em 1920, 360 e 844×390;
  com a lista forçada a 40 px, a dica "role para ver os anteriores" aparece e a lista fica no mais recente.
- `test_academy_tela` agora compara a lista inteira com a do servidor e exige ao menos um abate anterior ao corte;
  `test_killfeed_da_tela_nao_corta_a_lista` (estático) impede voltar a cortar. Suítes: 34 + tela + tempo na tela +
  cs_jogador ok; visual 14 tamanhos ok; CI 49696087333 ok.
- Migração 49697091830 (Windows descartável): todas as etapas ok; 84 arquivos de `web/` idênticos ao commit.
- SHA-256: `7b0b846d88ab8ede8469e671e7856a12797e928a47d1f94d0df0f807dbc1d09f` (49697088498).

## Consolidação final da 0.1.46 (compilação de 13/12, substituída)
- **Navegador**: `test_academy_tempo` 7/7 (novo: killfeed acumulado por quadro), `test_validacao` 2/2 (novo),
  `test_espacial_nav` 4/4, `test_academy` 3/3, `test_fase4` 16/16, `test_igl`, `test_igl_validacao`: 51 testes ok.
  `test_academy_tela` (preparação sem a situação; killfeed no início, fim, retrocesso, troca de perspectiva, período e
  reinício da continuação; 1920/1366/1400/420/360): ok. `test_academy_tempo_tela`, `test_cs_jogador`,
  `test_backup.mjs` (8), `test_painel` (33 dados, 0 falhas): ok.
- **Visual** (`visual.py`, 14 tamanhos incluindo 412 e Galaxy S23 360×780): nenhum problema.
- **Celular** (`scripts/mob.py`, exercício de 10 s): preparação sem nada da situação em todos os tamanhos; alternativas
  visíveis 360×740 5/6 · 390 6/6 · 412 6/6 · S23 5/6 · S23 paisagem 4/6 · 844×390 5/6; todas alcançáveis acima do botão,
  mesma altura, nenhuma desativada; abas das 4 áreas sem corte.
- **CI** (execução 49058049683) e **compilação** 0.1.46 (49058053465): ok; autoteste do executável `TESTE OK`.
- **Migração** (49058711506, Windows descartável): instalação limpa ok; 0.1.44 → 0.1.45 → 0.1.46 com os arquivos do
  usuário idênticos; Replay (`rp_901`), Playbook, Academy, histórico, configurações e validação assistida respondendo;
  restauração do backup atual e do backup da rc2 ok (`TESTE RESTAURACAO OK`, inclui as novas listas de validação);
  84 arquivos de `web/` do instalador idênticos ao commit 67d35f1.
- SHA-256 do instalador: `82b83ff94eb68b45596925bf64cfbb8d6aecff9267f91293a45c078474183043` (execução 49058744465).

## Rodada de 12/12/2026 — consolidação do Academy (não publicado; candidata 0.1.46-rc3)
Tipos de teste separados: **navegador** (Linux, servidor local com dados sintéticos ou cópia do perfil de teste),
**CI** (GitHub, Linux), **executável** (autoteste no Windows do GitHub), **migração** (Windows descartável do GitHub).
Nenhum teste tocou o Windows de uso diário.
- `test_academy_tempo.py` (novo, 6 testes): relógio simulado — carregamento não conta, recarregar continua, mudanças
  antes/no/depois do limite, primeira escolha fora do tempo, sem limite; alternativas contextuais sem redundância e com
  motivo das omitidas só depois da resposta; continuação recusada antes da resposta, visão do time × espectador; Coach
  com origem em todos os itens, sem nota, prompt citável e provedor desligado. **6/6 ok.**
- `test_academy_tempo_tela.py` (novo, navegador): escolher, mudar, Esc, voltar, passar de 5 s, tentativa de mudança
  bloqueada, aviso de escolha travada, recarregar (escolha travada volta), justificativa depois do limite, tempos
  gravados coerentes e exibidos. **ok.**
- `test_academy_tela.py` (atualizado): quatro áreas × 17 seções sem conteúdo vazio, tabela comparativa, player da
  continuação (quadro, perspectiva espectador), rede antes da resposta inclui só `academy/pronto` além das rotas já
  permitidas e é idêntica com futuros diferentes; 1920/1366/1400/420/360. **ok.**
- `test_cs_jogador.py` (novo): sem fetch/estado global; seis perfis; adversário no Academy sem vida; Replay usa
  `CSJogador.equipamento`. **ok.** Fichas do Replay antes × depois na partida #10 R9: 10 fichas, ícone a ícone iguais.
- `test_espacial_nav.py` (novo, 4 testes): andares oficiais, altura opcional e demo antiga sem altura, classificação
  respeita o usuário, relatório/sugestão não gravam regiões. **4/4 ok.** Real: Mirage 41 regiões com evidência e 11 com
  pouca; Nuke sem altura (demos antigas) contadas nos dois andares.
- `test_academy.py` 3/3, `test_fase4.py` 16/16, `test_igl.py`, `test_igl_validacao.py`: ok. `test_painel.py`: 33 dados
  conferidos, 0 falhas. `test_versoes.py`: ok.
- Verificação visual (`visual.py`, 12 tamanhos, inclusive 125%/150%, 390, 360 e paisagem): **nenhum problema**.
  Celular: 360×740 → 4 alternativas inteiras visíveis (+1 parcial); 390×844 → 6/6; nada coberto pelo botão fixo.
- Caso real reproduzível: partida #10, Mirage, R9, CT, corte 1:28 (t = 27,4 s): 5x4 → 4x3 (+5 s) → 2x1 (+10 s) →
  1x0, C4 desarmada; plant 85 s depois fica fora do horizonte de comparação.
- **Migração e instalação** (`migracao.yml`, execução 49051258327, Windows descartável do GitHub; candidata
  `0.1.46-rc3` da execução 49049433374, commit 132c495; nada publicado):
  1. Instalação limpa da candidata: autoteste `TESTE OK` (perfil vazio; todas as rotas do IGL, Academy, regiões, andares).
  2. 0.1.44 com perfil sintético: autoteste ok; arquivos do usuário iguais.
  3. 0.1.44 → 0.1.45: autoteste ok; arquivos iguais (0.1.45 cria `jogadas.json`); Playbook, lixeira, round ligado e
     configuração do IGL criados pelo código da 0.1.45.
  4. 0.1.45 → candidata: autoteste ok (`partidas=1 estrategias=1 lixeira=1 vinculos=1 config=sim`); os 10 arquivos
     do usuário iguais byte a byte.
  5. Academy na candidata + `--teste-restauracao`: perfil do IGL apagado e restaurado do backup atual (estratégias,
     lixeira, vínculos, tentativas iguais) e do backup gerado pelo código da 0.1.46-rc2: `TESTE RESTAURACAO OK`.
  6. Conteúdo do instalador: os 84 arquivos de `web/` instalados são idênticos aos do repositório.
  Duas correções no próprio teste antes de passar: esperar só o instalador (o `-Wait` do PowerShell esperava o
  programa aberto no fim da instalação) e ignorar o cache do WebView2 (`janela/`) na conferência.

## Rodada de 12/12/2026 — refinamento do Academy (modo imersivo; não publicado)
- Verificação visual automática (viewport exato, capturas do que cabe na janela) em 1920×1080, 1366×768, 1440×900,
  1600×900, 2560×1440, 3440×1440, 1920×1080 a 125% e 150%, 768, 390, 360 e 844×390 (paisagem): **nenhum problema**
  (overflow, sobreposição, essenciais fora da janela, cortes, nomes reais/pistas de resultado antes da resposta,
  demos recentes acessíveis, relógio/idade/killfeed acompanhando o quadro da revisão, atalhos, Esc, menu da matriz).
  Radar de 906 px em 1920×1080.
- `test_fase4.py`: 16 testes (novos: consistência temporal e revelação por períodos com horizonte de 20 s).
- `test_academy_tela.py`: modo imersivo isolado, essenciais na janela em 1920×1080 e 1366×768, radar ≥ 800 px em 1920,
  sem rolagem lateral, Esc guarda a tentativa e a escolha, "Voltar ao exercício", 8 abas da revelação, favorito após
  recarregar, em 1920/1366/1400/420/360.
- `test_painel.py`: telas novas do IGL montam a 1920 e 420.

## Rodada de 12/12/2026 — Fase 4 e Academy 2.0 (não publicado)
- `tests/test_fase4.py` (14 testes, dados sintéticos): geometria e sobreposição; editor (ID permanente, aliases, versões,
  dividir, mesclar, exportar/importar, restaurar); mudança de região; estados de controle e perspectiva (adversário não
  visto não aparece na visão do time; ocupar ≠ controlar); mapas de calor (soma = total, normalizações, visão de
  espectador, aberturas); padrões (num/den/IC, só rótulos de amostra, classificação manual); ritmo sem limite universal;
  seleção sem pistas e método oculto; confiança gravada antes e imutável; reflexão + biblioteca + revisão (1→3 dias,
  volta a 1 com "mudaria"); memória (só o que foi mostrado, determinística, imutável); round guiado (pontos
  intermediários sem vazamento, linha do tempo, grade independente do futuro); exercício do Replay e vínculo com
  estratégia; backup (dados novos exportados/restaurados, idempotente, backup antigo válido).
- Teste estatístico nas 10 partidas reais (cópia): abate nos 5 s seguintes ao corte — qualquer segundo 0,407 ·
  aleatório 0,407 · misto 0,430 · evento 0,692.
- Larguras: 420×900, 1366×768 e 1920×1080 sem rolagem horizontal do documento em todas as abas e telas do IGL.
- Suíte anterior: test_igl (18), test_academy (3), test_academy_tela (ajustado para a tela nova), test_igl_validacao,
  test_painel, test_regressoes_local, eventos, granadas, versões, leitor, backup.mjs.

## Rodada de 12/12/2026 (código posterior à 0.1.45, não publicado)

### Tipos de teste
| Tipo | Situação |
|---|---|
| Backend automatizado | **Executado**: test_igl (18), test_academy (3), test_igl_validacao (dados reais), test_eventos, test_granadas, test_versoes, test_leitor, test_backup.mjs, test_regressoes_local (7 regressões, inclusive #15 Dust2 R6 flashes e #16 Nuke) — todos passaram |
| Interface no navegador (Chromium) | **Executado**: test_painel (1400/420, todas as abas e telas novas) e test_academy_tela (1920/1400/420: teclado, recarregar, voltar, troca de exercício, histórico, prefixos idênticos) — passaram |
| Geração do instalador | **Não executada** nesta rodada (este pedido não autoriza publicar versão) |
| Instalação limpa no Windows | **Pendente** — kit pronto (`build/windows_teste_isolado/`) |
| Inicialização do aplicativo instalado | **Pendente** (`--teste` ampliado com IGL, Playbook, Academy e backup) |
| Restauração no Windows | **Pendente** (`--teste-restauracao`, só em ambiente isolado; validado no Linux num perfil copiado: 5 estratégias, 4 vínculos e 2 tentativas restaurados iguais) |
| Migração 0.1.44 → 0.1.45/nova em Windows isolado | **Pendente** (script pronto; precisa dos instaladores 0.1.44 e 0.1.45 da página de versões) |

### Economia — investigação das divergências
- O "94%" anterior comparava a tabela `economia` (caixa médio do time **0,5 s** depois do freeze) com o estado do replay em **1 s**. Numerador 377, denominador 402 times-round, campo `economia.dinheiro` × média de `replay_estado.din`.
- As 25 divergências: todas são compra (ou venda) entre 0,5 s e 1 s. No **mesmo instante** (0,5 s): **402 de 402** iguais (diferença ≤ 1).
- O tempo de compra vai até **20 s** depois do freeze: `eco_jog.saldo` (instante `buytime_ended`) é igual ao replay em 20 s em **1992 de 1994** jogadores-round; em 0,5 s, só 1571. Ou seja, 20% dos jogadores ainda mexem no dinheiro depois de 0,5 s.
- Consequência: a classificação passou a usar o fim do tempo de compra. 47 de 402 times-round mudam de classe (27 half→full, 7 half→force, 5 force→full, 4 eco→half, 2 force→half, 1 full→force, 1 eco→force). Os rounds em que as duas leituras discordam ficam marcados como **compra incerta** (46 rounds do seu time) e o Academy não mostra a compra nesses casos.

| Compra do seu time | 0.1.45 | agora |
|---|---|---|
| Classes | pistol 20, eco 13, half 28, force 12, full 128 | pistol 20, eco 9, half 15, force 18, full 139 |
| Vitórias em force | 41,7% (5/12) | 38,9% (7/18) |
| Vitórias em half | 42,9% (12/28) | 26,7% (4/15) |
| Vitórias em eco | 15,4% (2/13) | 11,1% (1/9) |
| Full × full | 48,8% (39/80) | 54,3% (57/105) |
| Anti-eco | 77,8% (7/9) | 75,0% (6/8) |

### Situação inicial (partida 2, rounds 9–22)
Conversão de 5x4 = **65 de 95** no agregado, agora com nome claro, separado em **55 de 81 conquistados** durante o round e **10 de 14** em rounds que já começaram 5x4. Os 14 rounds são exatamente os rounds 9–22 da partida 2 (adversário saiu depois do round 8). Na mesma partida, o grupo "conquistado" tem só os rounds 1 e 4. A desconexão não conta como primeira eliminação. A perspectiva continua sendo a do seu time.

### Trade deaths — conferência evento a evento
- Regra única × implementação independente: **237 pares (morte trocada → eliminação que vingou) idênticos**, comparando instante, vítima (SteamID), instante da troca e quem vingou.
- Placar (calculado da demo por SteamID em análises antigas): total igual (237), mas **20 jogadores** com trade deaths diferentes. **Todos os 20** estão em rounds em que o mesmo adversário matou dois ou mais colegas e foi trocado: o placar antigo creditou a morte mais antiga; a regra única credita a mais recente (comportamento corrigido no placar desde a 0.1.34; as partidas do perfil foram analisadas antes). Exemplo: partida 1, R1 — N4HS1 matou @dreanschiitz (13,16 s) e xeretinha crazylife (14,59 s); Nazke_ matou N4HS1 aos 15,61 s; regra única: xeretinha foi trocado. Nenhum caso sem explicação.

### Backup do IGL
Exportar e restaurar num perfil vazio (vínculos religados pela assinatura da demo, mesmo com outro número local), restaurar duas vezes sem duplicar, demo ausente → "aguardando demo" e religação quando chega, conflito (manter / usar com a versão local no histórico / manter os dois), bloco corrompido recusado, backup antigo sem o bloco não altera nada, falha no meio → arquivos iguais aos de antes, números `0.0`×`0` do navegador não viram "diferente" (erro achado nas capturas e corrigido).

### Academy — sem informação futura
Dois replays sintéticos com o mesmo começo e futuros diferentes (mortes depois do corte, uma morte **no mesmo instante do corte**, plant, fim, vencedor, duração, visibilidade, posições e estado depois do corte):
- conteúdo enviado pelo servidor antes da resposta: **idêntico** (backend e rede do navegador);
- texto visível, dicas/tooltips, rótulos acessíveis, alternativas e desenho do radar: **idênticos**;
- chamadas antes da resposta: só `academy/partidas` e `academy/iniciar` (nenhum pré-carregamento da continuação);
- nomes, partida, data, placar final, resultado, sequência e rótulos reais ausentes antes da resposta;
- a lista de "momentos sugeridos" que existia no primeiro desenho dependia do futuro e foi retirada (o servidor escolhe).
Fluxo com as demos reais: partida #10, round 9, corte 1:27 → resposta → revelação → Replay → favorito → recarregar → histórico.

## Rodada de 12/12/2026 (0.1.45)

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
