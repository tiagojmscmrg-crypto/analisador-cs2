; Instalador do Analisador CS2 (Inno Setup 6). A versão vem do GitHub: ISCC /DVersao=0.1.0
#ifndef Versao
  #define Versao "0.0.0"
#endif

[Setup]
AppId=AnalisadorCS2-James
AppName=Analisador CS2
AppVersion={#Versao}
AppPublisher=James
DefaultDirName={localappdata}\Programs\AnalisadorCS2
DefaultGroupName=Analisador CS2
DisableProgramGroupPage=yes
DisableDirPage=yes
; instala só para o usuário: não pede permissão de administrador e a atualização roda sozinha
PrivilegesRequired=lowest
OutputDir=..\saida
OutputBaseFilename=AnalisadorCS2-Setup-{#Versao}
SetupIconFile=icone.ico
UninstallDisplayIcon={app}\AnalisadorCS2.exe
Compression=lzma2/max
SolidCompression=yes
WizardStyle=modern
CloseApplications=force
RestartApplications=no

[Languages]
Name: "pt"; MessagesFile: "compiler:Languages\BrazilianPortuguese.isl"

[Tasks]
Name: "atalho"; Description: "Criar atalho na área de trabalho"; GroupDescription: "Atalhos:"

[Files]
Source: "..\dist\AnalisadorCS2\*"; DestDir: "{app}"; Flags: ignoreversion recursesubdirs createallsubdirs

[InstallDelete]
; versão nova substitui os arquivos do programa por inteiro (os dados do jogador ficam em outra pasta)
Type: filesandordirs; Name: "{app}\_internal"

[Icons]
Name: "{group}\Analisador CS2"; Filename: "{app}\AnalisadorCS2.exe"
Name: "{autodesktop}\Analisador CS2"; Filename: "{app}\AnalisadorCS2.exe"; Tasks: atalho

[Run]
Filename: "{app}\AnalisadorCS2.exe"; Description: "Abrir o Analisador CS2"; Flags: nowait postinstall
