[Setup]
AppId=org.itrsnap.desktop
AppName=ITRSnap
AppVersion=0.5.1
AppPublisher=ITRSnap contributors
VersionInfoVersion=0.5.1.0
VersionInfoProductName=ITRSnap
VersionInfoProductVersion=0.5.1.0
VersionInfoProductTextVersion=0.5.1.0
DefaultDirName={localappdata}\Programs\ITRSnap
PrivilegesRequired=lowest
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
MinVersion=10.0
DisableProgramGroupPage=yes
DisableDirPage=yes
WizardStyle=modern
SetupIconFile=..\..\dist\ITRSnap.ico
UninstallDisplayIcon={app}\ITRSnap.exe
OutputDir=..\..\dist
OutputBaseFilename=ITRSnap-Windows-x64-Setup
Compression=lzma2/normal
SolidCompression=yes
CloseApplications=no
RestartApplications=no

[Tasks]
Name: "desktopicon"; Description: "{cm:CreateDesktopIcon}"; Flags: unchecked

[Files]
Source: "..\..\dist\stage\*"; Excludes: "ITRSnap.cmd"; DestDir: "{app}"; Flags: ignoreversion recursesubdirs
Source: "..\..\dist\ITRSnap.exe"; DestDir: "{app}"; Flags: ignoreversion

[Icons]
Name: "{userprograms}\ITRSnap"; Filename: "{app}\ITRSnap.exe"; WorkingDir: "{app}"
Name: "{userdesktop}\ITRSnap"; Filename: "{app}\ITRSnap.exe"; WorkingDir: "{app}"; Tasks: desktopicon

[Run]
Filename: "{app}\ITRSnap.exe"; Description: "Open ITRSnap"; Flags: nowait postinstall skipifsilent
