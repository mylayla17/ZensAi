/**
 * Trac Network SC-Bridge Client
 * 
 * WebSocket client for connecting to Trac Intercom SC-Bridge
 * Enables P2P messaging, channel management, and CLI commands
 */

import { EventEmitter } from 'events'

// ============================================
// Types
// ============================================

export interface TracClientConfig {
  bridgeUrl: string      // e.g., ws://localhost:49222
  authToken: string      // Auth token for SC-Bridge
  autoReconnect?: boolean
  reconnectDelay?: number
  debug?: boolean
}

export interface TracMessage {
  type: string
  channel?: string
  from?: string
  fromAddress?: string
  message?: string | any
  ts?: number
  id?: string
  relayedBy?: string
  ttl?: number
}

export interface TracStats {
  channels: string[]
  connectionCount: number
  peerAddress?: string
  tracAddress?: string
}

export interface CLIResult {
  type: 'cli_result'
  command: string
  ok: boolean
  output?: string[]
  error?: string
  result?: any
}

export interface AuthResult {
  type: 'auth_ok' | 'error'
  peer?: string
  address?: string
  entryChannel?: string
  filter?: string
  error?: string
}

type MessageCallback = (message: TracMessage) => void
type ConnectionCallback = (connected: boolean) => void
type ErrorCallback = (error: Error) => void

// ============================================
// TracClient Class
// ============================================

export class TracClient extends EventEmitter {
  private config: Required<TracClientConfig>
  private ws: WebSocket | null = null
  private connected: boolean = false
  private authenticated: boolean = false
  private reconnectTimer: NodeJS.Timeout | null = null
  private messageQueue: string[] = []
  
  // Peer info
  private peerAddress: string | null = null
  private tracAddress: string | null = null
  private entryChannel: string = '0000intercom'
  
  constructor(config: TracClientConfig) {
    super()
    this.config = {
      autoReconnect: true,
      reconnectDelay: 3000,
      debug: false,
      ...config,
    }
  }
  
  // ============================================
  // Connection Management
  // ============================================
  
  /**
   * Connect to SC-Bridge WebSocket
   */
  async connect(): Promise<void> {
    return new Promise((resolve, reject) => {
      try {
        this.log(`Connecting to ${this.config.bridgeUrl}...`)
        
        this.ws = new WebSocket(this.config.bridgeUrl)
        
        this.ws.onopen = () => {
          this.log('WebSocket connected')
          this.connected = true
          this.emit('connected')
          
          // Process queued messages
          this.flushMessageQueue()
          
          resolve()
        }
        
        this.ws.onmessage = (event) => {
          this.handleMessage(event.data)
        }
        
        this.ws.onclose = (event) => {
          this.log(`WebSocket closed: ${event.code} ${event.reason}`)
          this.connected = false
          this.authenticated = false
          this.emit('disconnected')
          
          if (this.config.autoReconnect) {
            this.scheduleReconnect()
          }
        }
        
        this.ws.onerror = (error) => {
          this.log('WebSocket error:', error)
          this.emit('error', new Error('WebSocket connection error'))
          reject(error)
        }
        
      } catch (error) {
        reject(error)
      }
    })
  }
  
  /**
   * Disconnect from SC-Bridge
   */
  disconnect(): void {
    this.log('Disconnecting...')
    
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer)
      this.reconnectTimer = null
    }
    
    if (this.ws) {
      this.ws.close()
      this.ws = null
    }
    
    this.connected = false
    this.authenticated = false
  }
  
  /**
   * Check if connected and authenticated
   */
  isConnected(): boolean {
    return this.connected && this.authenticated
  }
  
  /**
   * Get peer info
   */
  getPeerInfo(): { peer: string | null; address: string | null } {
    return {
      peer: this.peerAddress,
      address: this.tracAddress,
    }
  }
  
  // ============================================
  // Authentication
  // ============================================
  
  /**
   * Authenticate with SC-Bridge
   */
  async authenticate(token?: string): Promise<AuthResult> {
    const authToken = token || this.config.authToken
    
    return new Promise((resolve, reject) => {
      if (!this.connected || !this.ws) {
        reject(new Error('Not connected'))
        return
      }
      
      const handler = (data: any) => {
        if (data.type === 'auth_ok' || data.type === 'error') {
          this.off('raw_message', handler)
          
          if (data.type === 'auth_ok') {
            this.authenticated = true
            this.peerAddress = data.peer || null
            this.tracAddress = data.address || null
            this.entryChannel = data.entryChannel || '0000intercom'
            this.emit('authenticated', data)
            resolve(data)
          } else {
            reject(new Error(data.error || 'Authentication failed'))
          }
        }
      }
      
      this.on('raw_message', handler)
      
      // Send auth message
      this.send({
        type: 'auth',
        token: authToken,
      })
      
      // Timeout after 10 seconds
      setTimeout(() => {
        this.off('raw_message', handler)
        reject(new Error('Authentication timeout'))
      }, 10000)
    })
  }
  
  // ============================================
  // Channel Operations
  // ============================================
  
  /**
   * Join a sidechannel
   */
  async joinChannel(channel: string): Promise<void> {
    this.send({ type: 'join', channel })
    this.log(`Joined channel: ${channel}`)
  }
  
  /**
   * Leave a sidechannel
   */
  async leaveChannel(channel: string): Promise<void> {
    this.send({ type: 'leave', channel })
    this.log(`Left channel: ${channel}`)
  }
  
  /**
   * Open a new channel (broadcasts request)
   */
  async openChannel(channel: string, via?: string): Promise<void> {
    this.send({
      type: 'open',
      channel,
      via: via || this.entryChannel,
    })
    this.log(`Opening channel: ${channel}`)
  }
  
  // ============================================
  // Messaging
  // ============================================
  
  /**
   * Send a message to a channel
   */
  async sendMessage(channel: string, message: string | object): Promise<void> {
    if (!this.authenticated) {
      throw new Error('Not authenticated')
    }
    
    const payload = typeof message === 'string' ? message : JSON.stringify(message)
    
    this.send({
      type: 'send',
      channel,
      message: payload,
    })
    
    this.log(`Sent message to ${channel}`)
  }
  
  /**
   * Subscribe to incoming messages
   */
  onMessage(callback: MessageCallback): () => void {
    this.on('message', callback)
    return () => this.off('message', callback)
  }
  
  // ============================================
  // CLI Commands
  // ============================================
  
  /**
   * Execute a CLI command (requires --sc-bridge-cli 1)
   */
  async executeCommand(command: string): Promise<CLIResult> {
    return new Promise((resolve, reject) => {
      if (!this.authenticated) {
        reject(new Error('Not authenticated'))
        return
      }
      
      const handler = (data: any) => {
        if (data.type === 'cli_result' && data.command === command) {
          this.off('raw_message', handler)
          resolve(data)
        }
      }
      
      this.on('raw_message', handler)
      
      this.send({
        type: 'cli',
        command,
      })
      
      // Timeout after 30 seconds
      setTimeout(() => {
        this.off('raw_message', handler)
        reject(new Error('CLI command timeout'))
      }, 30000)
    })
  }
  
  // ============================================
  // Stats
  // ============================================
  
  /**
   * Get connection stats
   */
  async getStats(): Promise<TracStats> {
    return new Promise((resolve, reject) => {
      if (!this.authenticated) {
        reject(new Error('Not authenticated'))
        return
      }
      
      const handler = (data: any) => {
        if (data.type === 'stats') {
          this.off('raw_message', handler)
          resolve(data)
        }
      }
      
      this.on('raw_message', handler)
      
      this.send({ type: 'stats' })
      
      setTimeout(() => {
        this.off('raw_message', handler)
        reject(new Error('Stats timeout'))
      }, 10000)
    })
  }
  
  // ============================================
  // Ping
  // ============================================
  
  /**
   * Send ping to keep connection alive
   */
  ping(): void {
    if (this.connected) {
      this.send({ type: 'ping' })
    }
  }
  
  // ============================================
  // Private Methods
  // ============================================
  
  private send(data: object): void {
    const message = JSON.stringify(data)
    
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(message)
    } else {
      // Queue message for later
      this.messageQueue.push(message)
      this.log('Queued message (not connected)')
    }
  }
  
  private flushMessageQueue(): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return
    
    while (this.messageQueue.length > 0) {
      const message = this.messageQueue.shift()!
      this.ws.send(message)
    }
  }
  
  private handleMessage(data: string): void {
    try {
      const message = JSON.parse(data)
      
      // Emit raw message for internal handlers
      this.emit('raw_message', message)
      
      // Handle specific message types
      switch (message.type) {
        case 'hello':
          this.peerAddress = message.peer
          this.tracAddress = message.address
          this.entryChannel = message.entryChannel || '0000intercom'
          this.log(`Hello received: peer=${this.peerAddress}`)
          break
          
        case 'sidechannel_message':
          this.emit('message', {
            type: 'message',
            channel: message.channel,
            from: message.from,
            message: message.message,
            ts: message.ts,
            id: message.id,
          })
          break
          
        case 'joined':
          this.log(`Joined channel: ${message.channel}`)
          this.emit('joined', message)
          break
          
        case 'sent':
          this.log(`Message sent to: ${message.channel}`)
          this.emit('sent', message)
          break
          
        case 'error':
          this.log(`Error: ${message.error}`)
          this.emit('error', new Error(message.error))
          break
          
        case 'auth_ok':
          // Handled in authenticate()
          break
          
        default:
          // Forward unknown messages
          this.emit('message', message)
      }
    } catch (error) {
      this.log('Failed to parse message:', error)
    }
  }
  
  private scheduleReconnect(): void {
    if (this.reconnectTimer) return
    
    this.log(`Reconnecting in ${this.config.reconnectDelay}ms...`)
    
    this.reconnectTimer = setTimeout(async () => {
      this.reconnectTimer = null
      
      try {
        await this.connect()
        await this.authenticate()
        this.log('Reconnected and authenticated')
      } catch (error) {
        this.log('Reconnect failed:', error)
      }
    }, this.config.reconnectDelay)
  }
  
  private log(...args: any[]): void {
    if (this.config.debug) {
      console.log('[TracClient]', ...args)
    }
  }
}

// ============================================
// Singleton Instance
// ============================================

let tracClientInstance: TracClient | null = null

export function getTracClient(): TracClient | null {
  return tracClientInstance
}

export function createTracClient(config: TracClientConfig): TracClient {
  if (tracClientInstance) {
    tracClientInstance.disconnect()
  }
  
  tracClientInstance = new TracClient(config)
  return tracClientInstance
}

export default TracClient
