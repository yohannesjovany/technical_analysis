#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

echo "Starting CourtSense FastAPI backend on http://localhost:8000 ..."
cd "$ROOT_DIR/backend"
.venv/bin/uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload &
BACK_PID=$!

echo "Starting CourtSense React frontend on http://localhost:5173 ..."
cd "$ROOT_DIR/frontend"
npm run dev -- --host &
FRONT_PID=$!

cleanup() {
  echo ""
  echo "Shutting down CourtSense..."
  kill "$BACK_PID" "$FRONT_PID" 2>/dev/null || true
}
trap cleanup INT TERM

wait "$BACK_PID" "$FRONT_PID"
