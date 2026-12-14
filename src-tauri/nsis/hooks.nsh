; FilmLogPro NSIS installer hooks (canonical Tauri Windows installer template).
;
; This file is included by Tauri before the generated product defines, so
; functions below use literal product/publisher names and TAURIDIR only.
;
; It provides:
;   - legacy publisher (v1.0.x, publisher "pano") registry compatibility
;   - clean shutdown of FilmLogPro before install/uninstall
;   - Start Menu folder shortcuts (app + Uninstall)
;   - removal of legacy <=1.0.1 shortcuts and registry keys

Var FilmLogProLegacyInstallDir

; Called from installer.nsi .onInit before RestorePreviousInstallLocation.
; Copies the previous install directory from the legacy publisher key into the
; new publisher key so Tauri's reinstall/uninstall flow sees the same path.
Function FilmLogProMigrateLegacyRegistry
  ReadRegStr $0 HKCU "Software\Panagiotis Smponias\FilmLogPro" ""
  ${If} $0 != ""
    Return
  ${EndIf}

  ; Only NSIS installs store the install directory in the key's default
  ; value. Legacy MSI installs used the "InstallDir" value pointing at
  ; Program Files; those are uninstalled as MSI and the new per-user install
  ; must stay in %LOCALAPPDATA%\FilmLogPro.
  ReadRegStr $0 HKCU "Software\pano\FilmLogPro" ""
  ${If} $0 == ""
    Return
  ${EndIf}

  WriteRegStr HKCU "Software\Panagiotis Smponias\FilmLogPro" "" $0

  ReadRegStr $1 HKCU "Software\pano\FilmLogPro" "Installer Language"
  ${If} $1 != ""
    WriteRegStr HKCU "Software\Panagiotis Smponias\FilmLogPro" "Installer Language" $1
  ${EndIf}
FunctionEnd

!macro NSIS_HOOK_PREINSTALL
  ; Close the app first so its executable and resources are not locked.
  !insertmacro CheckIfAppIsRunning "$INSTDIR\${MAINBINARYNAME}.exe" "${PRODUCTNAME}"
!macroend

!macro NSIS_HOOK_POSTINSTALL
  ; Standard Start Menu layout: Programs\FilmLogPro\FilmLogPro.lnk and
  ; Programs\FilmLogPro\Uninstall FilmLogPro.lnk.
  ${If} $AppStartMenuFolder != ""
    StrCpy $0 $AppStartMenuFolder 1
    ${If} $0 != ">"
      CreateDirectory "$SMPROGRAMS\$AppStartMenuFolder"
      CreateShortcut "$SMPROGRAMS\$AppStartMenuFolder\Uninstall ${PRODUCTNAME}.lnk" "$INSTDIR\uninstall.exe" "" "$INSTDIR\uninstall.exe" 0
    ${EndIf}
  ${EndIf}

  ; Remove the old <=1.0.1 root Start Menu shortcut if it points at this app.
  !insertmacro IsShortcutTarget "$SMPROGRAMS\${PRODUCTNAME}.lnk" "$INSTDIR\${MAINBINARYNAME}.exe"
  Pop $0
  ${If} $0 = 1
    !insertmacro UnpinShortcut "$SMPROGRAMS\${PRODUCTNAME}.lnk"
    Delete "$SMPROGRAMS\${PRODUCTNAME}.lnk"
  ${EndIf}

  ; Remove the legacy publisher registry key. Its install location and
  ; installer language were already migrated in .onInit.
  DeleteRegKey HKCU "Software\pano\FilmLogPro"
  DeleteRegKey /ifempty HKCU "Software\pano"
!macroend

!macro NSIS_HOOK_POSTUNINSTALL
  ${If} $UpdateMode <> 1
    ${If} $AppStartMenuFolder == ""
      !insertmacro MUI_STARTMENU_GETFOLDER Application $AppStartMenuFolder
    ${EndIf}
    ${If} $AppStartMenuFolder != ""
      Delete "$SMPROGRAMS\$AppStartMenuFolder\Uninstall ${PRODUCTNAME}.lnk"
      RMDir "$SMPROGRAMS\$AppStartMenuFolder"
    ${EndIf}
    Delete "$SMPROGRAMS\${PRODUCTNAME}.lnk"
  ${EndIf}
  DeleteRegKey HKCU "Software\pano\FilmLogPro"
  DeleteRegKey /ifempty HKCU "Software\pano"
!macroend
