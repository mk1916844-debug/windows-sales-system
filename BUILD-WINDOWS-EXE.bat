@echo off
chcp 65001 >nul
cd /d "%~dp0"
setlocal EnableDelayedExpansion

echo ========================================================
echo    Bunn Esketo POS - Windows EXE Installer Builder
echo ========================================================
echo.

where node >nul 2>nul
if %errorlevel% neq 0 (
  echo [ERROR] Node.js is not installed on this Windows PC.
  echo Please download and install Node.js LTS from: https://nodejs.org
  echo After installing Node.js, open this file again.
  echo.
  pause
  exit /b 1
)

echo Detected Node.js:
node -v
echo.

if exist "electron\app-dist\index.html" (
  echo [1/2] Pre-built offline app bundle detected! Skipping slow web build step...
) else (
  echo [1/3] Installing web dependencies and building offline bundle...
  call npm install --legacy-peer-deps --no-audit --no-fund
  if %errorlevel% neq 0 (
    echo [ERROR] Failed to install project dependencies.
    pause
    exit /b 1
  )
  if exist "dist" rmdir /s /q "dist"
  call npm run build
  if %errorlevel% neq 0 (
    echo [ERROR] Failed to build web bundle.
    pause
    exit /b 1
  )
  if exist "electron\app-dist" rmdir /s /q "electron\app-dist"
  mkdir "electron\app-dist"
  xcopy /E /I /Y /Q "dist\*" "electron\app-dist\" >nul
)

echo.
echo [2/2] Packaging standalone Windows .exe ^(first time takes 1-2 minutes^)...
pushd electron
call npm install --legacy-peer-deps --no-audit --no-fund
if %errorlevel% neq 0 (
  popd
  echo.
  echo [ERROR] Failed to download Electron packager.
  echo Check your internet connection for this one-time packaging step.
  echo.
  pause
  exit /b 1
)

set CSC_IDENTITY_AUTO_DISCOVERY=false
set WIN_CSC_LINK=
set ELECTRON_BUILDER_ALLOW_UNRESOLVED_DEPENDENCIES=true

if exist "release" rmdir /s /q "release"
call npm run dist:win

if exist "release\Bunn-Esketo-Setup.exe" (
  popd
  echo.
  echo ========================================================
  echo   SUCCESS! Your Windows installer is ready:
  echo   electron\release\Bunn-Esketo-Setup.exe
  echo ========================================================
  echo.
  start "" explorer "electron\release"
  pause
  exit /b 0
)

echo.
echo [INFO] Switching to direct unpacked Windows EXE...
call npm run dist:dir
if exist "release\win-unpacked\Bunn Esketo POS.exe" (
  powershell -NoProfile -Command "$s=(New-Object -COM WScript.Shell).CreateShortcut([Environment]::GetFolderPath('Desktop')+'\Bunn Esketo POS.lnk'); $s.TargetPath='%CD%\release\win-unpacked\Bunn Esketo POS.exe'; $s.IconLocation='%CD%\icon.ico'; $s.Save()" >nul 2>nul
  popd
  echo.
  echo ========================================================
  echo   SUCCESS! Ready-to-run Windows EXE created at:
  echo   electron\release\win-unpacked\Bunn Esketo POS.exe
  echo   A Desktop shortcut has also been created automatically!
  echo ========================================================
  echo.
  start "" explorer "electron\release\win-unpacked"
  pause
  exit /b 0
)

popd
echo.
echo [ERROR] Could not create the Windows EXE.
echo Try moving this folder to C:\bunn-pos ^(short English path^) and run again.
echo.
pause
exit /b 1
