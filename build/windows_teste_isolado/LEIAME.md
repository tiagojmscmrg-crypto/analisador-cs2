# Testes no Windows em ambiente isolado (instalação, inicialização, restauração e migração)

Nada aqui altera a instalação de uso diário nem os dados originais. Tudo roda no **Windows Sandbox**, uma máquina
descartável do próprio Windows (apagada ao fechar), com **cópias** dos dados.

## Pré-requisitos
- Windows 10/11 Pro, Enterprise ou Education com o recurso "Área Restrita do Windows" (Windows Sandbox) ativado
  (Painel de Controle › Programas › Ativar ou desativar recursos do Windows). No Windows Home não existe: use uma
  máquina virtual (Hyper-V/VirtualBox) com os mesmos scripts.
- Os instaladores das versões a testar, baixados da página de versões do projeto, colocados em `instaladores\`:
  `AnalisadorCS2-Setup-0.1.44.exe` e `AnalisadorCS2-Setup-<versão nova>.exe`.

## Passo 1 — copiar os dados (no PC de uso diário, só leitura)
Em `C:\TesteAnalisador` (ou outra pasta), rode no PowerShell:
```
powershell -ExecutionPolicy Bypass -File preparar_copia.ps1 -Destino C:\TesteAnalisador
```
O script só **lê** `%LOCALAPPDATA%\AnalisadorCS2` e `Documentos\Analisador CS2\Backups` e grava a cópia em
`C:\TesteAnalisador\copia_dados`. Ele não abre, não fecha nem altera o programa instalado. Feche o Analisador antes,
para a cópia sair consistente.

## Passo 2 — abrir o ambiente isolado
Copie `AnalisadorCS2-teste.wsb`, `testar_no_sandbox.ps1` e a pasta `instaladores` para `C:\TesteAnalisador` e dê
dois cliques em `AnalisadorCS2-teste.wsb`. A pasta é mapeada **somente leitura** dentro do Sandbox (exceto
`resultado\`). O script de teste roda sozinho ao abrir.

## O que o script faz dentro do Sandbox
1. **Instalação limpa da versão nova** (sem dados): instala em silêncio, roda `AnalisadorCS2.exe --teste` e confere
   `TESTE OK` (inicialização, servidor, telas, IGL, Playbook, Academy e backup respondendo).
2. **Migração 0.1.44 → nova**: apaga o perfil do Sandbox, coloca a cópia dos dados, instala a 0.1.44, roda `--teste`
   e anota o resumo (`TESTE dados partidas=… estrategias=…`); depois instala a nova por cima, roda `--teste` de novo
   e compara: as partidas têm de continuar lá sem reanálise forçada e nada pode sumir.
3. **Restauração**: com a versão nova, exporta o bloco do IGL (`/api/igl/backup`), apaga o Playbook e o Academy do
   perfil do Sandbox, restaura (`/api/igl/backup/restaurar`) e confere que estratégias, versões, lixeira, vínculos,
   configurações e tentativas voltaram iguais.
4. Grava tudo em `resultado\relatorio.txt` (pasta mapeada com escrita, a única).

## O que ainda precisa de olho humano
- Abrir a janela do programa no Sandbox e navegar: Central estratégica, Playbook, Academy (um exercício completo) e
  Meus dados › Exportar/Restaurar pela tela.
- Conferir que o atalho e o ícone aparecem e que a janela abre maximizada.

A compilação do instalador no GitHub **não** valida nada disso; só estes testes (ou equivalentes) validam.
