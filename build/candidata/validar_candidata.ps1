# Candidata local da P2 (NÃO publicada). Tudo roda numa pasta isolada; o perfil real só é lido (copiado).
# Uso: abra o PowerShell nesta pasta e rode:  powershell -ExecutionPolicy Bypass -File .\validar_candidata.ps1
# Sai com código 0 só se a fumaça E o WebView2 passarem.
$ErrorActionPreference = 'Stop'
$aqui = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location $aqui

# 0) invalida TODOS os resultados de execuções anteriores antes de qualquer etapa: se a instalação das dependências,
#    a fumaça ou o WebView2 falharem, nenhum resultado antigo pode ser lido como o desta execução
$resultados = @('resultado_fumaca.txt', 'resultado_webview2.json', 'fumaca_console.txt', 'resultado_candidata.txt')
foreach ($r in $resultados) { if (Test-Path $r) { Remove-Item -Force $r } }
$info = Get-Content -Raw -Encoding UTF8 candidata.json | ConvertFrom-Json
$cab = "candidata: commit $($info.commit) (árvore $($info.arvore))"
Set-Content -Encoding UTF8 resultado_candidata.txt "$cab`nresultado: EM ANDAMENTO (incompleto se o script parar antes do fim)"
function Termina([int]$codigo, [string]$texto) {
  Set-Content -Encoding UTF8 resultado_candidata.txt "$cab`nresultado: $texto`ncódigo de saída: $codigo"
  Write-Host $texto
  exit $codigo
}

$py = Join-Path $aqui '.venv\Scripts\python.exe'
if (-not (Test-Path $py)) { py -3.12 -m venv .venv; if ($LASTEXITCODE -ne 0) { Termina 1 'FALHOU: não deu para criar o ambiente Python 3.12' } }
& $py -m pip install --upgrade pip | Out-Null
& $py -m pip install -r codigo\requirements.txt
if ($LASTEXITCODE -ne 0) { Termina 1 'FALHOU: instalação das dependências' }

# 1) teste de fumaça do servidor (o mesmo do GitHub), com um perfil vazio temporário.
#    app/main.py manda a saída para registro.txt DENTRO do perfil: é esse registro que vale, lido antes da limpeza.
$tmp = Join-Path $env:TEMP ("synq_fumaca_" + [guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Force -Path $tmp | Out-Null
$velho = $env:LOCALAPPDATA
$env:LOCALAPPDATA = $tmp
$ErrorActionPreference = 'Continue'
try {
  & $py codigo\iniciar.py --teste *> fumaca_console.txt
  $codigo = $LASTEXITCODE
} finally { $env:LOCALAPPDATA = $velho; $ErrorActionPreference = 'Stop' }
$reg = Join-Path $tmp 'AnalisadorCS2\registro.txt'
Set-Content -Encoding UTF8 resultado_fumaca.txt $cab
if (Test-Path $reg) { Get-Content -Encoding UTF8 $reg | Add-Content -Encoding UTF8 resultado_fumaca.txt } else { Add-Content -Encoding UTF8 resultado_fumaca.txt 'registro.txt não foi criado pelo teste de fumaça' }
Add-Content -Encoding UTF8 resultado_fumaca.txt "`n--- código de saída do Python: $codigo"
$temOk = [bool](Select-String -Path resultado_fumaca.txt -Pattern '^TESTE OK' -Quiet)
if ($codigo -eq 0 -and $temOk) {
  Remove-Item -Recurse -Force $tmp
  Write-Host 'FUMAÇA: OK'
} else {
  Termina 1 "FUMAÇA: FALHOU (código $codigo; TESTE OK: $temOk). Diagnóstico preservado em $tmp e em resultado_fumaca.txt / fumaca_console.txt"
}

# 2) telas no WebView2 (Edge Chromium) com uma CÓPIA do perfil real; o original é conferido antes e depois
& $py validar_webview2.py
$cw = $LASTEXITCODE
if ($cw -eq 0) { Termina 0 'FUMAÇA: OK; WEBVIEW2: OK' } else { Termina 1 "WEBVIEW2: FALHOU (código $cw; veja resultado_webview2.json)" }
