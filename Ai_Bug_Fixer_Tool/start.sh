#!/bin/bash
# AI Bug Fixer Tool - One-click start script
# Starts both backend (FastAPI) and frontend (Vite) together

ROOT_DIR="$(cd "$(dirname "$0")" && pwd)"

echo "🚀 Starting AI Bug Fixer Tool..."
echo "================================"

# Kill both on exit
cleanup() {
    echo ""
    echo "🛑 Shutting down..."
    kill $BACKEND_PID $FRONTEND_PID 2>/dev/null
    wait $BACKEND_PID $FRONTEND_PID 2>/dev/null
    echo "✅ Done."
    exit 0
}
trap cleanup SIGINT SIGTERM

# --- Backend ---
echo "⚙️  Starting Backend (http://localhost:8000)..."
cd "$ROOT_DIR/backend"

# Create venv if not exists
if [ ! -d "venv" ]; then
    echo "   Creating Python virtual environment..."
    python3 -m venv venv
fi

source venv/bin/activate

# Install deps if needed
if [ ! -f "venv/.deps_installed" ]; then
    echo "   Installing Python dependencies..."
    pip install -r requirements.txt -q
    pip install greenlet -q
    touch venv/.deps_installed
fi

python3 run.py &
BACKEND_PID=$!
echo "   Backend started (PID: $BACKEND_PID)"

# --- Frontend ---
echo "🎨 Starting Frontend (http://localhost:5173)..."
cd "$ROOT_DIR/frontend"

# Install deps if needed
if [ ! -d "node_modules" ]; then
    echo "   Installing Node dependencies..."
    npm install --silent
fi

npm run dev &
FRONTEND_PID=$!
echo "   Frontend started (PID: $FRONTEND_PID)"

echo ""
echo "================================"
echo "✅ AI Bug Fixer Tool is running!"
echo ""
echo "   🖥️  Frontend: http://localhost:5173"
echo "   🔌 Backend:  http://localhost:8000"
echo "   📚 API Docs: http://localhost:8000/docs"
echo ""
echo "Press Ctrl+C to stop both servers."
echo "================================"

# Wait for either to exit
wait
