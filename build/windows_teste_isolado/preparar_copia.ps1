# Copia (só leitura) os dados do Analisador CS2 para testes isolados. Não altera nada no PC de uso diário.
param([string]$Destino = "C:\TesteAnalisador")
$ErrorActionPreference = 'Stop'
if (Get-Process -Name AnalisadorCS2 -ErrorAction SilentlyContinue) { Write-Host 'Feche o Analisador CS2 antes de copiar (a cópia sai inconsistente com ele aberto).'; exit 1 }
$dados = Join-Path $env:LOCALAPPDATA 'AnalisadorCS2'
$bkp = Join-Path ([Environment]::GetFolderPath('MyDocuments')) 'Analisador CS2\Backups'
$copia = Join-Path $Destino 'copia_dados'
New-Item -ItemType Directory -Force -Path $copia, (Join-Path $Destino 'resultado'), (Join-Path $Destino 'instaladores') | Out-Null
if (-not (Test-Path $dados)) { Write-Host "Não encontrei $dados"; exit 1 }
# sem as demos (ficam nas pastas do jogo) e sem o executável instalado: só o perfil de dados
robocopy $dados (Join-Path $copia 'AnalisadorCS2') /E /R:1 /W:1 /XF registro.txt /NFL /NDL /NJH | Out-Null
if (Test-Path $bkp) { robocopy $bkp (Join-Path $copia 'Backups') /E /R:1 /W:1 /NFL /NDL /NJH | Out-Null }
$t = (Get-ChildItem -Recurse $copia | Measure-Object -Property Length -Sum).Sum / 1MB
Write-Host ("Cópia pronta em {0} ({1:N0} MB). Os dados originais não foram alterados." -f $copia, $t)
