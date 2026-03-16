#!/usr/bin/env node

/**
 * Trac Peer Manager Script
 * 
 * Manages the Trac Intercom peer process
 * Start, stop, restart, and monitor the peer
 * 
 * Usage:
 *   npx tsx scripts/trac-peer.ts start
 *   npx tsx scripts/trac-peer.ts stop
 *   npx tsx scripts/trac-peer.ts status
 */

import { spawn, ChildProcess } from 'child_process'
import { existsSync, readFileSync, writeFileSync, unlinkSync } from 'fs'
import { join } from 'path'

// ============================================
// Configuration
// ============================================

const TRAC_DIR = join(process.cwd(), 'trac-config', 'intercom')
const STORES_DIR = join(process.cwd(), 'trac-config', 'stores')
const PID_FILE = join(STORES_DIR, 'trac-peer.pid')
const LOG_FILE = join(STORES_DIR, 'trac-peer.log')

const CONFIG = {
  peerStoreName: 'agentmesh',
  msbStoreName: 'agentmesh-msb',
  subnetChannel: process.env.TRAC_SUBNET_CHANNEL || 'agentmesh',
  scBridgePort: parseInt(process.env.TRAC_BRIDGE_PORT || '49222'),
  scBridgeToken: process.env.TRAC_BRIDGE_TOKEN || '751d15a9702a101e3c9661fabb3104240fca88a3e4c8d51fe98ab60d80c26619',
  scBridgeHost: process.env.TRAC_BRIDGE_HOST || '127.0.0.1',
  entryChannel: '0000intercom',
}

// ============================================
// Process Management
// ============================================

function ensureStoresDir() {
  if (!existsSync(STORES_DIR)) {
    const { mkdirSync } = require('fs')
    mkdirSync(STORES_DIR, { recursive: true })
  }
}

function getPid(): number | null {
  if (!existsSync(PID_FILE)) return null
  try {
    const pid = parseInt(readFileSync(PID_FILE, 'utf8').trim())
    return isNaN(pid) ? null : pid
  } catch {
    return null
  }
}

function setPid(pid: number) {
  ensureStoresDir()
  writeFileSync(PID_FILE, pid.toString())
}

function clearPid() {
  if (existsSync(PID_FILE)) {
    unlinkSync(PID_FILE)
  }
}

function isProcessRunning(pid: number): boolean {
  try {
    process.kill(pid, 0)
    return true
  } catch {
    return false
  }
}

// ============================================
// Start Peer
// ============================================

function startPeer(): void {
  const pid = getPid()
  if (pid && isProcessRunning(pid)) {
    console.log(`⚠️  Trac peer already running (PID: ${pid})`)
    return
  }
  
  console.log('🚀 Starting Trac peer...')
  console.log(`   Subnet: ${CONFIG.subnetChannel}`)
  console.log(`   SC-Bridge Port: ${CONFIG.scBridgePort}`)
  
  // Build Pear command
  const args = [
    'run', TRAC_DIR,
    '--peer-store-name', CONFIG.peerStoreName,
    '--msb-store-name', CONFIG.msbStoreName,
    '--subnet-channel', CONFIG.subnetChannel,
    '--sc-bridge', '1',
    '--sc-bridge-host', CONFIG.scBridgeHost,
    '--sc-bridge-port', CONFIG.scBridgePort.toString(),
    '--sc-bridge-token', CONFIG.scBridgeToken,
    '--sc-bridge-cli', '1',
    '--sidechannel-auto-join', '1',
    '--sidechannels', CONFIG.entryChannel,
  ]
  
  console.log(`   Command: pear ${args.join(' ')}`)
  
  // Spawn the process
  const child = spawn('pear', args, {
    detached: true,
    stdio: ['ignore', 'pipe', 'pipe'],
    env: {
      ...process.env,
      PATH: `${process.env.HOME}/.config/pear/bin:${process.env.PATH}`,
    },
  })
  
  // Handle output
  ensureStoresDir()
  const logStream = require('fs').createWriteStream(LOG_FILE, { flags: 'a' })
  
  child.stdout?.on('data', (data: Buffer) => {
    const msg = data.toString()
    console.log('[TRAC]', msg.trim())
    logStream.write(`[STDOUT] ${msg}`)
  })
  
  child.stderr?.on('data', (data: Buffer) => {
    const msg = data.toString()
    console.error('[TRAC ERR]', msg.trim())
    logStream.write(`[STDERR] ${msg}`)
  })
  
  child.on('error', (err) => {
    console.error('❌ Failed to start Trac peer:', err.message)
    clearPid()
  })
  
  child.on('exit', (code, signal) => {
    console.log(`🔴 Trac peer exited: code=${code}, signal=${signal}`)
    clearPid()
  })
  
  // Detach and save PID
  child.unref()
  setPid(child.pid!)
  
  console.log(`✅ Trac peer started (PID: ${child.pid})`)
  console.log(`📝 Logs: ${LOG_FILE}`)
}

// ============================================
// Stop Peer
// ============================================

function stopPeer(): void {
  const pid = getPid()
  
  if (!pid) {
    console.log('⚠️  No Trac peer running')
    return
  }
  
  if (!isProcessRunning(pid)) {
    console.log('⚠️  Trac peer not running (stale PID file)')
    clearPid()
    return
  }
  
  console.log(`🛑 Stopping Trac peer (PID: ${pid})...`)
  
  try {
    process.kill(pid, 'SIGTERM')
    
    // Wait for process to exit
    let attempts = 0
    const maxAttempts = 10
    
    const checkInterval = setInterval(() => {
      attempts++
      
      if (!isProcessRunning(pid)) {
        clearInterval(checkInterval)
        clearPid()
        console.log('✅ Trac peer stopped')
      } else if (attempts >= maxAttempts) {
        clearInterval(checkInterval)
        console.log('⚠️  Process still running, sending SIGKILL...')
        try {
          process.kill(pid, 'SIGKILL')
        } catch (e) {
          // Ignore
        }
        clearPid()
        console.log('✅ Trac peer killed')
      }
    }, 500)
    
  } catch (err) {
    console.error('❌ Failed to stop Trac peer:', err)
    clearPid()
  }
}

// ============================================
// Status
// ============================================

function statusPeer(): void {
  const pid = getPid()
  
  console.log('📊 Trac Peer Status')
  console.log('─'.repeat(40))
  
  if (!pid) {
    console.log('Status: ❌ STOPPED')
    console.log('PID: None')
    return
  }
  
  const running = isProcessRunning(pid)
  
  console.log(`Status: ${running ? '✅ RUNNING' : '❌ STOPPED (stale PID)'}`)
  console.log(`PID: ${pid}`)
  console.log(`Subnet: ${CONFIG.subnetChannel}`)
  console.log(`SC-Bridge Port: ${CONFIG.scBridgePort}`)
  console.log(`Log file: ${LOG_FILE}`)
  
  if (!running) {
    console.log('\n⚠️  Stale PID file detected. Run "stop" to clean up.')
  }
}

// ============================================
// Restart
// ============================================

function restartPeer(): void {
  console.log('🔄 Restarting Trac peer...')
  stopPeer()
  
  setTimeout(() => {
    startPeer()
  }, 2000)
}

// ============================================
// Main CLI
// ============================================

const [,, command] = process.argv

switch (command) {
  case 'start':
    startPeer()
    break
  case 'stop':
    stopPeer()
    break
  case 'restart':
    restartPeer()
    break
  case 'status':
    statusPeer()
    break
  default:
    console.log(`
Trac Peer Manager

Usage:
  npx tsx scripts/trac-peer.ts <command>

Commands:
  start     Start the Trac peer
  stop      Stop the Trac peer
  restart   Restart the Trac peer
  status    Check peer status

Environment Variables:
  TRAC_SUBNET_CHANNEL   Subnet name (default: agentmesh)
  TRAC_BRIDGE_PORT      SC-Bridge port (default: 49222)
  TRAC_BRIDGE_TOKEN     Auth token for SC-Bridge
`)
    process.exit(1)
}
