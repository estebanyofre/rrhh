@echo off
cd /d "%~dp0" || exit /b 1
call npm run db:local:habilitar-login
npm start
