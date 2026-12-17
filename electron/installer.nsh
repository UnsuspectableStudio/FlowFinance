!define MUI_FINISHPAGE_SHOWREADME "$INSTDIR\resources\docs\RELEASE_NOTES.md"
!define MUI_FINISHPAGE_SHOWREADME_TEXT "Mostra Note di Rilascio (Release Notes)"

!macro customInit
  IfFileExists "$INSTDIR\FlowFinance.exe" 0 done_check_existing
    ReadRegStr $0 HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\local.flowfinance.desktop" "DisplayVersion"
    StrCmp $0 "" 0 +2
      StrCpy $0 "precedente"
    ${If} $LANGUAGE == 1040
      MessageBox MB_YESNOCANCEL|MB_ICONQUESTION "È già presente FlowFinance (versione $0) in:$\r$\n$INSTDIR$\r$\n$\r$\n• SÌ = Aggiorna alla nuova versione (${VERSION}) mantenendo invariati tutti i dati utente e i backup.$\r$\n• NO = Nuova installazione da zero (rimuove il database esistente)." IDYES done_check_existing IDNO clean_install
      Abort
    ${Else}
      MessageBox MB_YESNOCANCEL|MB_ICONQUESTION "FlowFinance (version $0) is already installed in:$\r$\n$INSTDIR$\r$\n$\r$\n• YES = Upgrade to ${VERSION} keeping all user data and backups intact.$\r$\n• NO = Fresh install from scratch (removes existing database)." IDYES done_check_existing IDNO clean_install
      Abort
    ${EndIf}
    clean_install:
      Delete "$INSTDIR\data\finance.db"
      Delete "$INSTDIR\data\finance-db.json"
  done_check_existing:
!macroend
