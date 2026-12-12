# Roda DENTRO do Windows Sandbox (descartável). Instalação limpa, migração 0.1.44 -> nova e restauração do IGL.
$ErrorActionPreference = 'Continue'
$T = 'C:\Teste'; $R = 'C:\Resultado'; $rel = Join-Path $R 'relatorio.txt'
$perfil = Join-Path $env:LOCALAPPDATA 'AnalisadorCS2'
$exe = Join-Path $env:LOCALAPPDATA 'Programs\AnalisadorCS2\AnalisadorCS2.exe'
function Log($m) { $l = "{0:HH:mm:ss}  {1}" -f (Get-Date), $m; Add-Content -Path $rel -Value $l; Write-Host $l }
function Instala($arq) { Log "instalando $(Split-Path $arq -Leaf)"; Start-Process $arq -ArgumentList '/VERYSILENT', '/SUPPRESSMSGBOXES', '/NORESTART' -Wait }
function Teste($rotulo) {
  Remove-Item (Join-Path $perfil 'registro.txt') -ErrorAction SilentlyContinue
  Start-Process $exe -ArgumentList '--teste' -Wait
  $txt = Get-Content (Join-Path $perfil 'registro.txt') -ErrorAction SilentlyContinue
  $ok = $txt -match 'TESTE OK'; $dados = ($txt | Where-Object { $_ -like 'TESTE dados*' }) -join ' '
  Log ("[{0}] {1} {2}" -f $rotulo, $(if ($ok) { 'TESTE OK' } else { 'FALHOU' }), $dados)
  if (-not $ok) { $txt | Select-Object -Last 30 | ForEach-Object { Log "   $_" } }
  return $dados
}
New-Item -ItemType Directory -Force -Path $R | Out-Null
Set-Content -Path $rel -Value "Relatório do teste isolado — $(Get-Date)"
$ins = Get-ChildItem (Join-Path $T 'instaladores') -Filter 'AnalisadorCS2-Setup-*.exe' | Sort-Object Name
$antigo = $ins | Where-Object Name -like '*0.1.44*' | Select-Object -First 1
$novo = $ins | Where-Object Name -notlike '*0.1.44*' | Select-Object -Last 1
if (-not $novo) { Log 'Falta o instalador da versão nova em instaladores\'; exit 1 }

# 1. instalação limpa
Remove-Item -Recurse -Force $perfil -ErrorAction SilentlyContinue
Instala $novo.FullName
Teste 'instalação limpa' | Out-Null

# 2. migração 0.1.44 -> nova com a cópia dos dados
if ($antigo -and (Test-Path (Join-Path $T 'copia_dados\AnalisadorCS2'))) {
  & "$env:LOCALAPPDATA\Programs\AnalisadorCS2\unins000.exe" /VERYSILENT | Out-Null; Start-Sleep 3
  Remove-Item -Recurse -Force $perfil -ErrorAction SilentlyContinue
  Copy-Item -Recurse (Join-Path $T 'copia_dados\AnalisadorCS2') $perfil
  Instala $antigo.FullName
  $a = Teste '0.1.44 com a cópia dos dados'
  Instala $novo.FullName
  $b = Teste 'depois de atualizar para a nova'
  $pa = [regex]::Match($a, 'partidas=(\d+)').Groups[1].Value; $pb = [regex]::Match($b, 'partidas=(\d+)').Groups[1].Value
  Log ("partidas antes={0} depois={1} -> {2}" -f $pa, $pb, $(if ($pa -eq $pb) { 'iguais' } else { 'DIFERENTES' }))
} else { Log 'migração pulada: falta o instalador 0.1.44 ou a cópia dos dados' }

# 3. restauração do bloco do IGL (exporta, apaga Playbook/Academy/config do perfil DO SANDBOX, restaura e compara)
$env:ANALISADOR_TESTE_ISOLADO = '1'
Remove-Item (Join-Path $perfil 'registro.txt') -ErrorAction SilentlyContinue
Start-Process $exe -ArgumentList '--teste-restauracao' -Wait
$txt = Get-Content (Join-Path $perfil 'registro.txt') -ErrorAction SilentlyContinue
$txt | Where-Object { $_ -like 'TESTE RESTAURACAO*' } | ForEach-Object { Log "[restauração] $_" }
Log 'Conferência visual: abra o programa no Sandbox e percorra Central estratégica, Playbook, Academy e Meus dados.'
Log 'fim. Feche o Sandbox para descartar tudo.'
