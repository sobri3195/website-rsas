@echo off
setlocal

set "PROJECT_DIR=%~dp0"
set "SSH_TARGET=rsauprofabd@10.35.81.101"
set "REMOTE_DIR=/var/www/rsau/public"
set "REMOTE_BACKUP=/var/www/rsau/backups/public-%RANDOM%-%RANDOM%"
set "SOURCE_MODE=0"
set "RUN_ID=%RANDOM%-%RANDOM%"
set "ARCHIVE_NAME=website-rsas-%RUN_ID%.zip"
set "ARCHIVE_PATH=%TEMP%\%ARCHIVE_NAME%"
set "REMOTE_ARCHIVE=/tmp/%ARCHIVE_NAME%"

if exist "%PROJECT_DIR%package.json" if exist "%PROJECT_DIR%vite.config.js" if exist "%PROJECT_DIR%src\main.jsx" set "SOURCE_MODE=1"
if "%SOURCE_MODE%"=="0" if not exist "%PROJECT_DIR%website-rsas-deploy.zip" goto :missing_package

where ssh >nul 2>&1
if errorlevel 1 goto :missing_ssh
where scp >nul 2>&1
if errorlevel 1 goto :missing_ssh

if "%SOURCE_MODE%"=="1" goto :build_source
set "ARCHIVE_NAME=website-rsas-deploy.zip"
set "ARCHIVE_PATH=%PROJECT_DIR%website-rsas-deploy.zip"
set "REMOTE_ARCHIVE=/tmp/website-rsas-deploy.zip"
goto :deploy

:build_source
where tar >nul 2>&1
if errorlevel 1 goto :missing_tar
where bun >nul 2>&1
if errorlevel 1 (
  echo Bun belum terpasang. Memasang Bun dari installer resmi...
  powershell -NoProfile -ExecutionPolicy Bypass -Command "irm https://bun.sh/install.ps1 | iex"
  if errorlevel 1 goto :error
  set "PATH=%USERPROFILE%\.bun\bin;%PATH%"
)
where bun >nul 2>&1
if errorlevel 1 goto :error

echo Memasang dependensi...
bun install
if errorlevel 1 goto :error
echo Build website...
bun run build
if errorlevel 1 goto :error
echo Menyiapkan paket produksi...
bun scripts/package-shared-hosting.mjs
if errorlevel 1 goto :error
if not exist "%PROJECT_DIR%upload-subdomain\index.html" goto :error
tar -a -c -f "%ARCHIVE_PATH%" -C "%PROJECT_DIR%upload-subdomain" .
if errorlevel 1 goto :cleanup_error

:deploy
echo Target VPS: %SSH_TARGET%
echo Folder tujuan: %REMOTE_DIR%
echo Password tidak disimpan di BAT.
echo Memeriksa SSH dan unzip di VPS...
ssh -T "%SSH_TARGET%" "command -v unzip >/dev/null 2>&1"
if errorlevel 1 goto :cleanup_error

echo Mengirim paket...
scp "%ARCHIVE_PATH%" "%SSH_TARGET%:%REMOTE_ARCHIVE%"
if errorlevel 1 goto :cleanup_error

echo Memasang paket...
ssh -t "%SSH_TARGET%" "sudo mkdir -p '%REMOTE_BACKUP%' && sudo cp -a '%REMOTE_DIR%/.' '%REMOTE_BACKUP%/' && sudo find '%REMOTE_DIR%' -mindepth 1 -maxdepth 1 -exec rm -rf -- {} + && if sudo unzip -oq '%REMOTE_ARCHIVE%' -d '%REMOTE_DIR%'; then sudo rm -f '%REMOTE_ARCHIVE%'; echo Backup: '%REMOTE_BACKUP%'; else sudo find '%REMOTE_DIR%' -mindepth 1 -maxdepth 1 -exec rm -rf -- {} + && sudo cp -a '%REMOTE_BACKUP%/.' '%REMOTE_DIR%/' && exit 1; fi"
if errorlevel 1 goto :cleanup_error

if "%SOURCE_MODE%"=="1" del /q "%ARCHIVE_PATH%" >nul 2>&1
echo Deploy selesai di %REMOTE_DIR%.
echo Backup lama: %REMOTE_BACKUP%
pause
exit /b 0

:cleanup_error
if "%SOURCE_MODE%"=="1" if defined ARCHIVE_PATH del /q "%ARCHIVE_PATH%" >nul 2>&1
goto :error

:missing_package
echo ERROR: Letakkan BAT di folder proyek atau di sebelah website-rsas-deploy.zip.
pause
exit /b 1

:missing_ssh
echo ERROR: OpenSSH Client dengan ssh dan scp harus terpasang.
pause
exit /b 1

:missing_tar
echo ERROR: tar tidak ditemukan. Gunakan Windows 10 atau lebih baru.
pause
exit /b 1

:error
echo ERROR: Build atau deploy gagal. Periksa jaringan, autentikasi SSH, dan akses sudo.
pause
exit /b 1

