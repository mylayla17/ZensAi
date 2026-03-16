#!/bin/bash

# ============================================
# Trac Network Setup Script
# ============================================

set -e

echo "═══════════════════════════════════════════════════════════"
echo "   AgentMesh - Trac Network Setup"
echo "═══════════════════════════════════════════════════════════"
echo ""

# Check Node.js version
NODE_VERSION=$(node -v)
if [[ ! $NODE_VERSION == v22* ]]; then
    echo "❌ Node.js 22.x is required. Current version: $NODE_VERSION"
    echo "   Install with: nvm install 22 && nvm use 22"
    exit 1
fi
echo "✅ Node.js version: $NODE_VERSION"

# Check Pear runtime
export PATH="$HOME/.config/pear/bin:$PATH"
if ! command -v pear &> /dev/null; then
    echo "❌ Pear runtime not found. Installing..."
    npm install -g pear
fi
echo "✅ Pear runtime: $(pear -v | head -1)"

# Create directories
echo ""
echo "📁 Creating directories..."
mkdir -p trac-config/stores/agentmesh
mkdir -p trac-config/stores/agentmesh-msb

# Clone Intercom repo if not exists
if [ ! -d "trac-config/intercom" ]; then
    echo ""
    echo "📥 Cloning Trac Intercom..."
    git clone https://github.com/Trac-Systems/intercom trac-config/intercom
fi
echo "✅ Trac Intercom ready"

# Install dependencies
echo ""
echo "📦 Installing dependencies..."
cd trac-config/intercom
npm install
echo "✅ Dependencies installed"

# Generate auth token if not set
if [ -z "$TRAC_BRIDGE_TOKEN" ]; then
    echo ""
    echo "🔑 Generating SC-Bridge auth token..."
    TOKEN=$(openssl rand -hex 32)
    echo "   Token: $TOKEN"
    echo ""
    echo "   Add to your .env file:"
    echo "   TRAC_BRIDGE_TOKEN=$TOKEN"
fi

echo ""
echo "═══════════════════════════════════════════════════════════"
echo "   ✅ Setup Complete!"
echo "═══════════════════════════════════════════════════════════"
echo ""
echo "Next steps:"
echo "  1. Add environment variables to .env:"
echo "     TRAC_BRIDGE_TOKEN=<your-token>"
echo "     TRAC_SUBNET_CHANNEL=agentmesh"
echo "     TRAC_BRIDGE_PORT=49222"
echo ""
echo "  2. Start the Trac peer:"
echo "     npm run trac:start"
echo ""
echo "  3. Start the Next.js app:"
echo "     npm run dev"
echo ""
echo "  4. Or run both together:"
echo "     npm run trac:dev"
echo ""
