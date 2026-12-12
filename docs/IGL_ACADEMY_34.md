# 34. IGL Academy — Simulador de decisões para CS2

Adendo consolidado à seção 22 e às seções 1–33. Base de referência relatada pelo usuário — versão 0.1.45. Confira a versão efetiva no projeto. Preserve mudanças posteriores, o radar, os ícones, o Replay e as nomenclaturas personalizadas. Registre este adendo em docs/IGL_ACADEMY_34.md e referencie-o no roteiro e na especificação principal. Mantenha uma lista de implementação e testes para cada subseção.

## Próxima entrega — instruções de execução

Leia o status e os problemas conhecidos. Confira a implementação de snapshots e exercícios antes de escrever código. Reutilize os serviços existentes. Execute as etapas viáveis a seguir sem depender de IA externa. Trabalhe nos dados de teste e em cópias isoladas. Este pedido não autoriza instalar, atualizar ou migrar o Windows de uso diário, publicar uma versão ou transmitir dados do usuário.

1. **Proteja os dados.** Inclua Playbook, versões, lixeira, vínculos com rounds e configurações do IGL em Meus dados. Inclua exercícios, favoritos e histórico assim que existirem. Teste exportar, restaurar num perfil vazio e comparar conteúdos e vínculos. Verifique arquivos antigos sem essas chaves, arquivo corrompido, conflito de IDs e falha no meio da restauração sem perda do perfil anterior. Preserve a exportação individual.
2. **Separe os indicadores.** Registre o estado inicial do round por equipe. Distinga começar 5×4 de conquistar 5×4 após começar 5×5. Exiba o agregado com nome claro e permita abrir os dois grupos. Uma desconexão não conta como primeira eliminação. Teste a partida 2, rounds 9–22, se disponível, e preserve a perspectiva do time selecionado. Na economia, documente o numerador, denominador, instante e campo comparado nos 94% relatados. Investigue as divergências e exclua valores incertos de questões avaliadas. Compare os IDs de eventos de trocas por round, inclusive a vítima creditada. Totais iguais não garantem os mesmos eventos.
3. **Entregue um treino utilizável antes da Fase 4 completa.** Crie IGL → Academy → Decisão rápida. Permita selecionar uma demo real já processada, um round e um momento elegível. Ofereça também um desafio automático. Comece pela perspectiva da equipe, sem pontuação competitiva. Use o radar existente, conte o tempo opcionalmente, aceite ação e justificativa, salve, revele o replay, permita favoritar e rever no histórico após reiniciar. Abra ao menos um exercício de uma partida real se disponível. Sem dados, ofereça importação e explique o que falta.
4. **Teste a entrega.** Cubra o fluxo completo em 1920×1080, 1400 px e 420 px. Teste acesso por teclado, recarregamento, voltar, troca de exercício e histórico. Para dois replays de teste com prefixos idênticos e futuros diferentes, o conteúdo visível e os dados semânticos enviados antes da resposta devem ser iguais. Verifique inclusive eventos no mesmo tick, cache, tooltips, opções, URLs, nomes, duração final e chamadas de rede. Se não houver ordem confiável dentro do tick, corte antes dele. Não pré-carregue a continuação.
5. **Informe o resultado.** Liste arquivos, testes com resultados reais, demo/round/tick reproduzível, limitações e itens pendentes por subseção. Mantenha no roteiro a integração com Execs e táticas, o loss bonus, a altura em mapas multinível, a identidade ambígua em eventos antigos e a Fase 4. Diferencie testes do navegador, instalação limpa e migração 0.1.44 → 0.1.45 em Windows isolado. Use artefatos dessas versões específicas se estiverem disponíveis. A compilação do instalador não valida a migração.

## 34.1. Modos de treinamento

Ofereça progressivamente 18 modos, cada qual com objetivos, instruções, dificuldade, histórico e métricas próprias.

| Grupo | Modos |
|---|---|
| Decisão | Decisão rápida, análise profunda, round completo, simulação competitiva |
| Estudos | Desafio profissional, revisão de erros, treinamento econômico, leitura adversária |
| Contexto | Controle de tempo, vantagem numérica, desvantagem numérica, pós-plant, retake |
| Habilidades | Comunicação, memória tática |
| Sessões | Desafio diário, treinamento adaptativo, personalizado |

Use dificuldades iniciante, intermediário, avançado, competitivo e personalizada. Aceite 5, 10, 15 ou 30 segundos ou tempo livre. Registre expiração separadamente. Libere no menu os modos funcionais e mostre os demais apenas no roteiro.

## 34.2. Demos profissionais

Importe demos compatíveis e autorizadas. Filtre por campeonato, equipe, jogador, IGL confirmado, mapa, ano, versão, lado, situação numérica, economia, estratégia e dificuldade. Dados faltantes ficam indisponíveis. Antes da resposta, oculte nomes, origem, eventos futuros e resultado. Depois, revele a fonte, o round, a sequência real e as diferenças para a resposta. Descreva a ação observada. Atribua uma fala ao IGL somente se houver evidência. Aceite outras soluções defensáveis.

## 34.3. Informação imperfeita

- **Jogador** — use apenas informação individual demonstrável. Se só existir visão coletiva, desabilite essa opção e explique a limitação. Nunca apresente visão do time como individual.
- **Equipe** — use conhecimento coletivo demonstrável até o corte. Diferencie informação potencialmente compartilhável de comunicação registrada. Mostre última posição conhecida com horário e idade, sem atualizar um adversário oculto. Na ausência de visibilidade comprovável, omita o dado.
- **Analista** — visão de espectador após enviar a resposta ou em estudo livre sem rating.

Monte uma lista permitida de campos no servidor. Antes da resposta, forneça só o estado filtrado e um identificador opaco. Não entregue o replay integral, a solução, estatísticas finais, duração real, posição futura ou campos privados ao componente do treino. Isole o cache por perspectiva, jogador, corte e tentativa. Se a aplicação for inteiramente local, documente os limites desse isolamento. Evite pistas involuntárias no texto, no título e na escolha de alternativas.

## 34.4. Respostas

Aceite múltipla escolha, texto livre, estratégia do Playbook com versão, distribuição no radar, responsabilidades, ritmo, gravação de voz e planos principal e alternativo. Inclua “Outra decisão”. Salve a resposta original antes de revelar o desfecho. Permita reflexão posterior em campo separado.

Pergunte quais fatos sustentam a decisão, qual informação falta, o maior risco, o gatilho para mudar de plano, o efeito econômico e a prioridade. No modo rápido escolha uma pergunta por vez. Mostre o tempo de resposta separado da justificativa.

## 34.5. Avaliação multidimensional

Avalie interpretação, tempo, efetivo, economia, organização, viabilidade, coerência, flexibilidade, comunicação e risco. Cada critério deve indicar evidência anterior ao corte, regra aplicada, limitação e eventual alternativa. Separe fatos de interpretações. Use excelente, muito boa, boa, aceitável, arriscada, questionável, inadequada ou inconclusiva. Admita várias opções válidas. Uma resposta que difere da demo não é necessariamente um erro. Não invente chances de vitória. Sem rubrica confiável, ofereça comparação descritiva e autoavaliação.

## 34.6. Rating de treinamento

Mantenha IGL Training Rating separado do IGL Score, desempenho mecânico e coletivo. Experimente Elo ou Glicko-2 apenas com exercícios validados e dificuldade calibrada. Documente método, incerteza, amostra, histórico e impacto de cada tentativa. Não pontue estudo livre, exercícios experimentais, respostas sem rubrica ou repetição memorizada. Sem base suficiente, exiba “Em calibração”.

Faixas internas opcionais — 0–799 Iniciante, 800–999 Aprendiz, 1000–1199 Estrategista, 1200–1399 Capitão, 1400–1599 Líder Tático, 1600–1799 Especialista, 1800–1999 Mestre Estrategista e 2000+ Comandante. Sem equivalência com Premier, FACEIT ou nível profissional.

## 34.7. Treinamento adaptativo

Detecte tendências de precipitação, cautela excessiva, dificuldade econômica, interpretação de informação incompleta, manutenção de vantagem, recuperação, mudança tardia, falta de alternativa, comunicação longa, gestão do relógio e dependência de uma estratégia. Mostre amostra e exemplos. Comece com sessões ajustáveis de 50% dificuldades, 25% revisão, 15% manutenção e 10% desafios mais difíceis. Redistribua vagas quando faltarem exercícios.

## 34.8. Repetição espaçada

Sugira revisões em 1, 3, 7, 14, 30 e 60 dias, ajustáveis por desempenho. Alterne com situações inéditas do mesmo princípio. Separe primeira tentativa, revisão, retenção e aplicação em outro round. Evite apresentar a mesma situação com nomes trocados como exercício novo.

## 34.9. Memória tática

Mostre 5, 10, 15 ou 30 segundos e então oculte a reprodução. Pergunte sobre vivos, tempo, economia conhecida, posições, último contato, regiões sem informação, C4 e prioridade. Permita reconstrução no radar. Corrija apenas informações exibidas. Informe tolerâncias espaciais e temporais. Sem altura, não atribua erro de andar nem calcule distância navegável a partir da projeção 2D.

## 34.10. Round completo

Crie checkpoints de compra, distribuição, primeira informação, mudança numérica, reavaliação, finalização e pós-plant ou retomada quando existirem. No replay guiado, registre decisões e continue a sequência histórica. Avise quando a escolha divergir do ocorrido. Adie a revelação do futuro até terminar os checkpoints afetados. No modo hipotético, exija mecanismo validado e identifique resultados simulados. Mantenha-o desativado enquanto faltar validação.

## 34.11. Comunicação por voz

Ofereça texto e gravação opcional com reprodução, exclusão, transcrição editável e duração. Priorize processamento local. Exija consentimento antes de envio externo. Avalie objetividade, clareza, contradições, responsabilidades e informações essenciais. Exiba chamada original e sugestão mais curta. Não pontue sotaque nem invente transcrições.

## 34.12. Perfil de liderança

Mostre gráfico radar e tabela acessível com iniciativa, paciência, adaptação, organização, comunicação, economia, leitura, tempo, criatividade, risco, consistência e flexibilidade. Compare períodos com mesma metodologia. Indique estilos estruturado, adaptativo, metódico, agressivo, conservador ou híbrido como tendências contextuais, com exemplos e cobertura. Não faça diagnóstico de personalidade.

## 34.13. Sessões

Ofereça sessões de 5, 15, 30 e 60 minutos, desafio diário, objetivos semanais, histórico, sequência de dias, recordes, favoritos, pendências e revisões. Permita retomar uma sessão. Valorize raciocínio e retenção. Não recompense palpites rápidos.

## 34.14. Interface

Preserve o visual em paisagem. Cabeçalho com mapa, placar no corte, relógio, dificuldade e progresso. À esquerda, equipe e informações conhecidas. Ao centro, radar e controles limitados ao corte. À direita, pergunta, alternativas, justificativa e confirmação. Rodapé com progresso do exercício sem antecipar o fim do round. Em telas estreitas empilhe os painéis e mantenha o radar legível.

Após responder, ofereça abas Minha decisão, Sequência real, Alternativas, Evidências e Aprendizado. Mostre primeiro o raciocínio com o que era conhecido e depois o resultado histórico. Permita rever alguns segundos anteriores ao corte e acompanhar a continuação.

## 34.15. Validação

Guarde internamente ID, hash da demo, partida, round, tick, ordem do evento, perspectiva, versões do jogo, mapa, algoritmo e rubrica, contexto conhecido, referência aos dados ocultos, origem, critérios, confiança, alterações e tentativas. Se a demo desaparecer, preserve o histórico e sinalize replay indisponível. Mantenha provas sintéticas restritas aos testes.

| Categoria | Critério | Rating |
|---|---|---|
| Validado | Revisão humana documentada ou regra objetiva comprovada | Elegível após calibração |
| Experimental | Geração automática ainda não validada | Sem efeito |
| Estudo livre | Questão aberta ou análise com visão completa | Sem efeito |

A primeira entrega está demonstrada quando for possível abrir um trecho elegível, formular uma call sem conhecer o futuro, comparar com a sequência real, favoritar, fechar, reabrir e revisar a tentativa salva. Isso conclui o primeiro fluxo funcional. Registre separadamente o que falta das 15 subseções.

---

# Registro de implementação e testes (mantido pelo projeto)

Referenciado em `IGL_ROADMAP.md`, `IGL_ESPECIFICACAO.md` e `IGL_ARCHITECTURE.md`. Estado em 12/12/2026, código
posterior à 0.1.45 (ainda **não publicado** como versão).

## Primeira entrega — situação
O fluxo mínimo do 34.15 está demonstrado nas demos reais do perfil de teste: abrir um trecho elegível → formular a
call sem conhecer o futuro → confirmar (resposta gravada antes da revelação) → comparar com a sequência real e abrir
no Replay → favoritar → fechar/recarregar → reabrir e revisar a tentativa salva. Exemplo reproduzível: partida #10
(Mirage, 09/12), round 9 (CT), corte no relógio 1:27 (t = 28,0 s após o freeze), escolhido por "Momento sugerido".

| Item da entrega | Situação |
|---|---|
| 1. Proteger os dados (Playbook, versões, lixeira, vínculos, configurações, Academy no backup) | Feito — testes de perfil vazio, arquivo antigo sem as chaves, bloco corrompido, conflito de IDs, falha no meio e religação de vínculos |
| 2. Separar indicadores (início × conquista; economia; trocas por evento) | Feito — ver IGL_TEST_RESULTS.md |
| 3. Decisão rápida utilizável | Feito — IGL › Academy › Decisão rápida e Histórico de treinos |
| 4. Testes da entrega | Feito no navegador (1920/1400/420, teclado, recarregar, voltar, troca de exercício, histórico, prefixos idênticos com futuros diferentes). Windows: kit pronto, execução pendente |
| 5. Relatório | IGL_TEST_RESULTS.md e resposta da entrega |

## Lista por subseção
| Subseção | Implementado | Testes | Pendente |
|---|---|---|---|
| 34.1 Modos | Decisão rápida; tempo livre/5/10/15/30 s; expiração registrada à parte (`resposta.expirou`) | test_academy, test_academy_tela | os outros 17 modos (listados só no roteiro, não no menu); dificuldades (exibido "Em calibração") |
| 34.2 Demos profissionais | — (usa só as suas demos) | — | importação/filtros de demos pro; ocultar fonte e revelar depois |
| 34.3 Informação imperfeita | Perspectiva **equipe**: aliados completos; adversário visto agora (neblina), última posição vista com relógio e idade, ou omitido; lista permitida no servidor; identificador opaco; rótulos no lugar de nomes; alternativas fixas por lado/C4. **Jogador**: desabilitada (a demo só guarda visão coletiva). **Analista**: só depois da resposta (Replay) | conteúdo e rede idênticos com futuros diferentes (inclusive evento no mesmo instante do corte); campos proibidos ausentes | separar "potencialmente compartilhável" de "comunicação registrada" (sem fonte de comunicação); isolamento além do local (ver limites) |
| 34.4 Respostas | Múltipla escolha + "Outra decisão" (texto), justificativa com uma pergunta por vez (fatos, falta, risco, gatilho, economia, prioridade, em rodízio), resposta original imutável, reflexão posterior em campo separado, tempo até escolher separado do tempo de justificativa | test_academy | estratégia do Playbook com versão, distribuição no radar, responsabilidades, ritmo, voz, planos principal/alternativo |
| 34.5 Avaliação | Comparação **descritiva** (coincide / difere / sem comparação automática), sem nota; aviso de que diferir não é erro | test_academy | rubricas validadas por critério |
| 34.6 Rating | Exibe "Em calibração"; nada pontua (categoria "Estudo livre") | test_academy | Elo/Glicko-2 com exercícios validados |
| 34.7 Adaptativo | — | — | detecção de tendências e sessões 50/25/15/10 |
| 34.8 Repetição espaçada | — (histórico e favoritos já guardam o necessário) | — | agenda 1/3/7/14/30/60 dias |
| 34.9 Memória tática | "Rever os 5 s antes do corte" (só o que o time via) | test_academy_tela (fluxo) | ocultar e perguntar; reconstrução no radar |
| 34.10 Round completo | Checkpoints de decisão no servidor (`snapshot.checkpoints`) usados para escolher momentos | — | replay guiado com vários checkpoints; modo hipotético (desativado, sem mecanismo validado) |
| 34.11 Voz | — | — | gravação local, transcrição editável, consentimento |
| 34.12 Perfil de liderança | — | — | radar e tabela de tendências |
| 34.13 Sessões | Histórico, favoritos, retomar tentativa aberta | test_academy, test_academy_tela | sessões por tempo, desafio diário, objetivos, sequência de dias |
| 34.14 Interface | Paisagem: cabeçalho (mapa, round, placar no corte, relógio, vivos, lado, dificuldade, progresso), equipe à esquerda, radar ao centro com controles até o corte, pergunta à direita; abas Minha decisão, Sequência real, Alternativas, Evidências, Aprendizado; Replay a partir do corte e 10 s antes; empilha em telas estreitas | capturas 1920/1400/420 | rever a continuação dentro do Academy (hoje: no Replay) |
| 34.15 Validação | Guarda ID, assinatura (hash) da demo, partida, round, segundo do corte, ordem do evento (mortes antes do corte), perspectiva, mapa, versão do algoritmo (`academy-1`), rubrica (nenhuma), categoria, contexto conhecido, quem era cada rótulo, origem (manual/automático), resposta, reflexão; demo ausente → histórico preservado e "replay indisponível"; dados sintéticos só nos testes | test_academy | versão do jogo; tick exato (o replay gravado tem segundos com resolução de 0,25 s nas posições) |

## Limites conhecidos do isolamento
- O programa é local: o segredo de cada tentativa (partida, round, segundo, rótulos) fica em `academy/tentativas.json`,
  que o usuário pode abrir. O componente de treino não recebe esses campos antes da resposta.
- Outras telas do programa (Central estratégica, Replay) continuam com acesso a todas as partidas; a regra vale para
  o componente de treino.
- A lista de partidas e rounds do modo manual mostra quantos rounds a partida teve.
- A escolha automática fica perto de pontos de decisão (é uma pista de que algo relevante está para acontecer);
  há uma variação aleatória de até 1,5 s no corte.
- Visibilidade do adversário pela tabela de neblina tem tolerância de 0,26 s (um quadro).
