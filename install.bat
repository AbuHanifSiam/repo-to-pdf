@echo off
echo ============================================
echo  repo-to-pdf  ^|  Installing dependencies
echo ============================================
echo.

REM Check Python
python --version >nul 2>&1
if %errorlevel% neq 0 (
    echo [ERROR] Python not found. Install from https://python.org
    pause & exit /b 1
)
echo [OK] Python found

REM Check Node.js
node --version >nul 2>&1
if %errorlevel% neq 0 (
    echo [ERROR] Node.js not found. Install from https://nodejs.org
    pause & exit /b 1
)
echo [OK] Node.js found

REM Check Git
git --version >nul 2>&1
if %errorlevel% neq 0 (
    echo [ERROR] Git not found. Install from https://git-scm.com
    pause & exit /b 1
)
echo [OK] Git found

echo.
echo [*] Installing Python dependencies...
pip install -r requirements.txt
if %errorlevel% neq 0 ( echo [ERROR] pip install failed & pause & exit /b 1 )

echo.
echo [*] Installing Node.js dependencies (this downloads Chromium, ~200MB)...
npm install
if %errorlevel% neq 0 ( echo [ERROR] npm install failed & pause & exit /b 1 )

echo.
echo ============================================
echo  [DONE] All dependencies installed!
echo.
echo  Usage:
echo    python repo_to_pdf.py ^<github-url^>
echo.
echo  Example:
echo    python repo_to_pdf.py https://github.com/btholt/complete-intro-to-product-management
echo ============================================
pause
