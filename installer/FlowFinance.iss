; FlowFinance — Inno Setup Installer Script (Wizard guidato: Lingua, Info, Directory, Primo Conto)
#define MyAppName "FlowFinance"
#define MyAppVersion "1.1.0"
#define MyAppPublisher "Paolo Scalia — UnsuspectableStudio"
#define MyAppExeName "FlowFinance.exe"

[Setup]
AppId={{8F3B9A12-4C21-4E9B-9A7E-FLOWFINANCE100}
AppName={#MyAppName}
AppVersion={#MyAppVersion}
AppPublisher={#MyAppPublisher}
DefaultDirName={localappdata}\{#MyAppName}
DefaultGroupName={#MyAppName}
DisableProgramGroupPage=yes
InfoBeforeFile=INFO_PROGRAMMA.txt
OutputDir=..\release
OutputBaseFilename=FlowFinance-Setup-{#MyAppVersion}
Compression=lzma2
SolidCompression=yes
PrivilegesRequired=lowest
WizardStyle=modern

[Languages]
Name: "italian"; MessagesFile: "compiler:Languages\Italian.isl"
Name: "english"; MessagesFile: "compiler:Default.isl"

[Tasks]
Name: "desktopicon"; Description: "{cm:CreateDesktopIcon}"; GroupDescription: "{cm:AdditionalIcons}"

[Files]
Source: "..\release\FlowFinance\dist\*"; DestDir: "{app}\dist"; Flags: ignoreversion recursesubdirs createallsubdirs
Source: "..\release\FlowFinance\server\*"; DestDir: "{app}\server"; Flags: ignoreversion recursesubdirs createallsubdirs
Source: "..\release\FlowFinance\docs\*"; DestDir: "{app}\docs"; Flags: ignoreversion recursesubdirs createallsubdirs
Source: "..\release\FlowFinance\node_modules\*"; DestDir: "{app}\node_modules"; Flags: ignoreversion recursesubdirs createallsubdirs
Source: "..\release\FlowFinance\runtime\*"; DestDir: "{app}\runtime"; Flags: ignoreversion recursesubdirs createallsubdirs
Source: "..\release\FlowFinance\package.json"; DestDir: "{app}"; Flags: ignoreversion
Source: "..\release\FlowFinance\{#MyAppExeName}"; DestDir: "{app}"; Flags: ignoreversion

[Dirs]
Name: "{app}\data"
Name: "{app}\data\backup"

[Icons]
Name: "{group}\{#MyAppName}"; Filename: "{app}\{#MyAppExeName}"
Name: "{group}\Manuale Utente"; Filename: "{app}\docs\MANUALE_UTENTE.md"
Name: "{autodesktop}\{#MyAppName}"; Filename: "{app}\{#MyAppExeName}"; Tasks: desktopicon

[Run]
Filename: "{app}\{#MyAppExeName}"; Description: "{cm:LaunchProgram,{#StringChange(MyAppName, '&', '&&')}}"; Flags: nowait postinstall skipifsilent

[Code]
var
  BankPage: TInputQueryWizardPage;

procedure InitializeWizard;
begin
  if ActiveLanguage = 'english' then
  begin
    BankPage := CreateInputQueryPage(wpSelectDir,
      'First Bank Account Setup',
      'Configure your main bank account (optional)',
      'Enter the details of your first bank account. You can skip or edit this later in Settings.');
    BankPage.Add('Bank Name (e.g. Intesa, BBVA, Chase):', False);
    BankPage.Add('Account Holder:', False);
    BankPage.Add('Initial Balance (e.g. 0):', False);
  end
  else
  begin
    BankPage := CreateInputQueryPage(wpSelectDir,
      'Configurazione Primo Conto Corrente',
      'Imposta il tuo conto corrente principale (opzionale)',
      'Inserisci i dati del tuo primo conto corrente. Potrai modificarli o aggiungerne altri in Impostazioni.');
    BankPage.Add('Nome Banca (es. Intesa, BBVA, UniCredit):', False);
    BankPage.Add('Intestatario Conto:', False);
    BankPage.Add('Saldo Iniziale (es. 0):', False);
  end;
  BankPage.Values[2] := '0';
end;

procedure CurStepChanged(CurStep: TSetupStep);
var
  DbFile, LangCode, BankName, Holder, Bal, JsonContent: string;
begin
  if CurStep = ssPostInstall then
  begin
    DbFile := ExpandConstant('{app}\data\finance-db.json');
    if not FileExists(DbFile) then
    begin
      if ActiveLanguage = 'english' then LangCode := 'en' else LangCode := 'it';
      BankName := Trim(BankPage.Values[0]);
      Holder := Trim(BankPage.Values[1]);
      Bal := Trim(BankPage.Values[2]);
      if Bal = '' then Bal := '0';
      StringChangeEx(Bal, ',', '.', True);

      if BankName <> '' then
      begin
        JsonContent :=
          '{' + #13#10 +
          '  "transactions": [],' + #13#10 +
          '  "creditCardMovements": [],' + #13#10 +
          '  "categories": [],' + #13#10 +
          '  "accountingYears": [{"year": 2026, "status": "open"}, {"year": 2027, "status": "open"}],' + #13#10 +
          '  "bankAccounts": [{"id": "ba_init_1", "bankName": "' + BankName + '", "accountHolder": "' + Holder + '", "iban": "", "notes": "", "initialBalance": ' + Bal + '}],' + #13#10 +
          '  "creditCards": [],' + #13#10 +
          '  "autoRules": [],' + #13#10 +
          '  "importHistory": [],' + #13#10 +
          '  "settings": {"currency": "EUR", "thousandsSeparator": ".", "language": "' + LangCode + '"}' + #13#10 +
          '}';
      end
      else
      begin
        JsonContent :=
          '{' + #13#10 +
          '  "transactions": [],' + #13#10 +
          '  "creditCardMovements": [],' + #13#10 +
          '  "categories": [],' + #13#10 +
          '  "accountingYears": [{"year": 2026, "status": "open"}, {"year": 2027, "status": "open"}],' + #13#10 +
          '  "bankAccounts": [],' + #13#10 +
          '  "creditCards": [],' + #13#10 +
          '  "autoRules": [],' + #13#10 +
          '  "importHistory": [],' + #13#10 +
          '  "settings": {"currency": "EUR", "thousandsSeparator": ".", "language": "' + LangCode + '"}' + #13#10 +
          '}';
      end;
      SaveStringToFile(DbFile, JsonContent, False);
    end;
  end;
end;
