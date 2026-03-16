#!/usr/bin/env node

/**
 * AgentMesh WebSocket Server
 * 
 * Standalone WebSocket server for P2P messaging
 * Run with: npx tsx scripts/ws-server.ts
 * 
 * Port: 3003 (default)
 */

import { startWebSocketServer } from '../src/lib/websocket-server'

const PORT = parseInt(process.env.WS_PORT || '3003', 10)

console.log('═══════════════════════════════════════════════════════════')
console.log('   AgentMesh P2P WebSocket Server')
console.log('   Tether Hackathon - Galáctica WDK Edition 1')
console.log('═══════════════════════════════════════════════════════════')
console.log('')

const server = startWebSocketServer(PORT)

// Graceful shutdown
process.on('SIGINT', () => {
  console.log('\n🛑 Received SIGINT, shutting down gracefully...')
  server.close()
  process.exit(0)
})

process.on('SIGTERM', () => {
  console.log('\n🛑 Received SIGTERM, shutting down gracefully...')
  server.close()
  process.exit(0)
})

// Log stats every minute
setInterval(() => {
  const stats = server.getStats()
  console.log(`📊 Stats: ${stats.totalClients} clients, ${stats.channels.length} channels`)
}, 60000)
