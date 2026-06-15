; ── Doc. NSIS installer custom script ──
; Registers right-click menu entries for Markdown files and folders
; under HKCU so no admin rights are required.
; All entries are removed on uninstall.

!macro docRegContextMenu
  ; --- Markdown file associations (.md, .markdown, .mdx) ---
  WriteRegStr HKCU "Software\Classes\SystemFileAssociations\.md\shell\OpenWithDoc"   "" "Open with Doc."
  WriteRegStr HKCU "Software\Classes\SystemFileAssociations\.md\shell\OpenWithDoc"   "Icon" '"$INSTDIR\Doc..exe",0'
  WriteRegStr HKCU "Software\Classes\SystemFileAssociations\.md\shell\OpenWithDoc\command" "" '"$INSTDIR\Doc..exe" "%1"'

  WriteRegStr HKCU "Software\Classes\SystemFileAssociations\.markdown\shell\OpenWithDoc"   "" "Open with Doc."
  WriteRegStr HKCU "Software\Classes\SystemFileAssociations\.markdown\shell\OpenWithDoc"   "Icon" '"$INSTDIR\Doc..exe",0'
  WriteRegStr HKCU "Software\Classes\SystemFileAssociations\.markdown\shell\OpenWithDoc\command" "" '"$INSTDIR\Doc..exe" "%1"'

  WriteRegStr HKCU "Software\Classes\SystemFileAssociations\.mdx\shell\OpenWithDoc"   "" "Open with Doc."
  WriteRegStr HKCU "Software\Classes\SystemFileAssociations\.mdx\shell\OpenWithDoc"   "Icon" '"$INSTDIR\Doc..exe",0'
  WriteRegStr HKCU "Software\Classes\SystemFileAssociations\.mdx\shell\OpenWithDoc\command" "" '"$INSTDIR\Doc..exe" "%1"'

  ; --- Folder right-click ---
  WriteRegStr HKCU "Software\Classes\Directory\shell\OpenWithDoc"   "" "Open as Doc Workspace"
  WriteRegStr HKCU "Software\Classes\Directory\shell\OpenWithDoc"   "Icon" '"$INSTDIR\Doc..exe",0'
  WriteRegStr HKCU "Software\Classes\Directory\shell\OpenWithDoc\command" "" '"$INSTDIR\Doc..exe" "%1"'

  ; --- Folder background (empty area inside a folder) ---
  WriteRegStr HKCU "Software\Classes\Directory\Background\shell\OpenWithDoc"   "" "Open as Doc Workspace"
  WriteRegStr HKCU "Software\Classes\Directory\Background\shell\OpenWithDoc"   "Icon" '"$INSTDIR\Doc..exe",0'
  WriteRegStr HKCU "Software\Classes\Directory\Background\shell\OpenWithDoc\command" "" '"$INSTDIR\Doc..exe" "%V"'
!macroend

!macro docUnregContextMenu
  DeleteRegKey HKCU "Software\Classes\SystemFileAssociations\.md\shell\OpenWithDoc"
  DeleteRegKey HKCU "Software\Classes\SystemFileAssociations\.markdown\shell\OpenWithDoc"
  DeleteRegKey HKCU "Software\Classes\SystemFileAssociations\.mdx\shell\OpenWithDoc"
  DeleteRegKey HKCU "Software\Classes\Directory\shell\OpenWithDoc"
  DeleteRegKey HKCU "Software\Classes\Directory\Background\shell\OpenWithDoc"
!macroend

!macro customInstall
  !insertmacro docRegContextMenu
!macroend

!macro customUninstall
  !insertmacro docUnregContextMenu
!macroend
