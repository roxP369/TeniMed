@echo off
setlocal
cd /d "%~dp0"
set "PORT=4317"
set "TENIMED_DATABASE_URL="
set "TENIMED_DATA=.local"
if not exist "node_modules\@nestjs\core\package.json" (
  echo Instalando dependencias de TeniMed...
  call npm.cmd ci --ignore-scripts --no-audit --no-fund
  if errorlevel 1 goto fallo
)
if not exist "apps\web\dist\index.html" (
  call npm.cmd run build
  if errorlevel 1 goto fallo
)
echo Abriendo TeniMed en este equipo. Para salir usa Ctrl+C.
node apps/api/server.mts --abrir
if not errorlevel 1 exit /b 0
:fallo
echo No se pudo iniciar. Revisa el mensaje anterior.
pause
