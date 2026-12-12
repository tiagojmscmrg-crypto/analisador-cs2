# IGL — resultados de testes (0.1.44, 12/12/2026)

Rodados no ambiente Linux de desenvolvimento. **Não testado no aplicativo instalado no Windows.**

## Automáticos
| Teste | O que confere | Resultado |
|---|---|---|
| `tests/test_igl.py` (6 testes, partida sintética com nomes genéricos) | estados numéricos; kill inválida, depois do fim e de vítima fora do elenco não mudam a contagem; vivos e fase no plant; troca recalculada; primeira ocorrência por round; antes/depois do plant; sem casos → INDISPONÍVEL (não 0%); tempo, pós-plant, retake, save CT inferido, economia, trades; filtros mapa/lado/últimas; correção da troca legada | passou |
| `tests/test_igl.py` com `CS2_DADOS_REAIS` (perfil de teste local, 10 partidas) | nº de rounds e de vitórias iguais aos da análise; vivos entre 0 e 5 e só diminuindo; 5x5 aparece uma vez em cada um dos 201 rounds | passou |
| `tests/test_painel.py` (1400 px e 420 px) | aba IGL monta, gaveta de evidências fechada ao abrir, grade 5×5 com 25 células, sem erro de JavaScript em nenhuma aba | passou |
| `test_eventos`, `test_granadas`, `test_versoes`, `test_leitor`, `test_backup.mjs`, `test_regressoes_local` (dados reais) | suíte já existente, para garantir que nada quebrou | passou |
| pyflakes em `app/` | erros óbvios de Python | limpo |

O `test_igl.py` entrou no CI (`.github/workflows/testes.yml`). A parte com dados reais só roda localmente (os dados não vão para o repositório público).

## Conferência manual (perfil de teste local, 10 partidas / 201 rounds)
- Consulta completa em 0,43 s; resposta ~400 KB.
- Vitória 48,3% (97/201); TR 42,2%; CT 53,2%.
- Conversão 5x4 69,7% (62/89); 5x3 81,4% (35/43); pós-plant 72,7% (32/44); retake 23,9%; TR perdidos por tempo 5,6% (5/90); mortes trocadas 16,0% (120/749).
- Plant por bombsite: A 25, B 19.
- Capturas em 1920×1080 de todas as subtelas, conferidas visualmente; corrigida a gaveta de evidências que aparecia aberta e vazia.
- Correção da troca: `kills_all` passou de 7 para 235 trocas em 1483 mortes.
