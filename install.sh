#!/bin/bash
set -e

echo "============================================"
echo " repo-to-pdf  |  Installing dependencies"
echo "============================================"
echo ""

# Check Python
if ! command -v python3 &>/dev/null; then
  echo "[ERROR] Python 3 not found. Install from https://python.org"
  exit 1
fi
echo "[OK] $(python3 --version)"

# Check Node.js
if ! command -v node &>/dev/null; then
  echo "[ERROR] Node.js not found. Install from https://nodejs.org"
  exit 1
fi
echo "[OK] $(node --version)"

# Check Git
if ! command -v git &>/dev/null; then
  echo "[ERROR] Git not found. Install from https://git-scm.com"
  exit 1
fi
echo "[OK] $(git --version)"

echo ""
echo "[*] Installing Python dependencies..."
pip3 install -r requirements.txt

echo ""
echo "[*] Installing Node.js dependencies (downloads Chromium ~200MB)..."
npm install

echo ""
echo "============================================"
echo " [DONE] All dependencies installed!"
echo ""
echo " Usage:"
echo "   python3 repo_to_pdf.py <github-url>"
echo ""
echo " Example:"
echo "   python3 repo_to_pdf.py https://github.com/btholt/complete-intro-to-product-management"
echo "============================================"
