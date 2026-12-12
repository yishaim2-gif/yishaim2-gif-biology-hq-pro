#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")"

echo "========================================================"
echo "  מפקדת הביולוגיה PRO - הפעלה מהירה (שאלון 043381)"
echo "========================================================"

if [ ! -d "node_modules" ]; then
  echo "[1/3] מתקין תלויות בפעם הראשונה (npm install)..."
  npm install
else
  echo "[1/3] התלויות כבר מותקנות."
fi

if [ ! -f ".env.local" ] && [ -f ".env.local.example" ]; then
  cp .env.local.example .env.local
fi

echo "[2/3] מפעיל את שרת המערכת המקומי (http://localhost:3000)..."

(
  sleep 4
  if command -v open >/dev/null 2>&1; then
    open "http://localhost:3000"
  elif command -v xdg-open >/dev/null 2>&1; then
    xdg-open "http://localhost:3000"
  fi
) &

echo "[3/3] המערכת רצה! להפסקה לחץ Ctrl+C."
npm run dev
