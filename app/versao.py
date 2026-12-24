VERSAO = '0.1.0'
REPO = 'tiagojmscmrg-crypto/analisador-cs2'
# muda quando o jeito de analisar muda: demos já analisadas com versão menor são refeitas
MOTOR = 1
# muda quando um erro de análise é corrigido: demos que deram erro antes são tentadas de novo
CORRECOES = 3
# muda quando o núcleo do Debrief (lances, decisões, rounds) muda: partidas com versão menor são refeitas por inteiro
DEB = 8
# versão de cada parte lida da demo para as telas de partida. Quando só uma parte muda, aumente só ela:
# a atualização relê a demo apenas para essa parte e mantém as outras como estavam (bem mais rápido)
# trocas=2: regra 2 da condição de troca (pareamento oficial, marca até 2 s experimental, incerteza, fim do round)
PARTES_V = dict(placar=2, economia=1, granadas=2, mira=1, duelos=1, spray=1, trocas=2, visao=1)
