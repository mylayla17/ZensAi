import { WebSocketServer, WebSocket } from 'ws'
import { createClient } from 'redis'
import { prisma } from './db'

// ============================================
// Types
// ============================================

interface ClientInfo {
  id: string
  userId?: string
  walletAddress?: string
  channels: Set<string>
  lastPing: number
  isAlive: boolean
}

interface WSMessage {
  type: 'join' | 'leave' | 'message' | 'ping' | 'pong' | 'history'
  channel?: string
  userId?: string
  walletAddress?: string
  message?: string
  from?: string
  timestamp?: number
}

interface BroadcastMessage {
  type: 'message' | 'peer_count' | 'channel_update' | 'history' | 'user_joined' | 'user_left'
  channel?: string
  from?: string
  message?: string
  ts?: number
  count?: number
  userId?: string
  messages?: Array<{
    id: string
    channel: string
    from: string
    message: string
    ts: number
  }>
}

// ============================================
// AgentMesh WebSocket Server
// ============================================

export class AgentMeshWebSocketServer {
  private wss: WebSocketServer
  private clients: Map<WebSocket, ClientInfo>
  private channels: Map<string, Set<WebSocket>>
  private port: number
  private heartbeatInterval: NodeJS.Timeout | null = null
  private redisClient: ReturnType<typeof createClient> | null = null

  constructor(port: number = 3003) {
    this.port = port
    this.clients = new Map()
    this.channels = new Map()
    this.wss = new WebSocketServer({ port })

    this.setupServer()
    this.startHeartbeat()
    this.setupRedis()
  }

  private setupServer() {
    console.log(`🚀 WebSocket Server starting on port ${this.port}`)

    this.wss.on('connection', (ws, req) => {
      const clientId = this.generateId()
      const clientInfo: ClientInfo = {
        id: clientId,
        channels: new Set(),
        lastPing: Date.now(),
        isAlive: true,
      }

      this.clients.set(ws, clientInfo)
      console.log(`📱 Client connected: ${clientId} (${this.clients.size} total)`)

      // Send welcome message
      this.send(ws, {
        type: 'channel_update',
        channel: 'system',
        message: 'Connected to AgentMesh P2P Network',
        ts: Date.now(),
      })

      ws.on('message', (data: Buffer) => {
        this.handleMessage(ws, data)
      })

      ws.on('close', () => {
        this.handleDisconnect(ws)
      })

      ws.on('error', (error) => {
        console.error(`❌ WebSocket error for ${clientId}:`, error.message)
        this.handleDisconnect(ws)
      })

      ws.on('pong', () => {
        const client = this.clients.get(ws)
        if (client) {
          client.isAlive = true
          client.lastPing = Date.now()
        }
      })
    })

    this.wss.on('error', (error) => {
      console.error('❌ WebSocket Server error:', error.message)
    })

    console.log(`✅ WebSocket Server ready on ws://localhost:${this.port}`)
  }

  private async setupRedis() {
    try {
      // Try to connect to Redis for pub/sub (optional)
      // Falls back to in-memory if Redis not available
      console.log('📡 Redis pub/sub disabled (using in-memory)')
    } catch (error) {
      console.log('📡 Running in standalone mode (no Redis)')
    }
  }

  private handleMessage(ws: WebSocket, data: Buffer) {
    const client = this.clients.get(ws)
    if (!client) return

    try {
      const msg: WSMessage = JSON.parse(data.toString())
      
      switch (msg.type) {
        case 'join':
          this.joinChannel(ws, msg.channel || '0000intercom', msg.userId, msg.walletAddress)
          break
        case 'leave':
          this.leaveChannel(ws, msg.channel || '0000intercom')
          break
        case 'message':
          this.handleChatMessage(ws, msg)
          break
        case 'ping':
          this.send(ws, { type: 'pong', ts: Date.now() })
          break
        case 'history':
          this.sendHistory(ws, msg.channel || '0000intercom')
          break
        default:
          console.log(`❓ Unknown message type: ${msg.type}`)
      }
    } catch (error) {
      console.error('❌ Failed to parse message:', error)
    }
  }

  private async joinChannel(
    ws: WebSocket, 
    channel: string, 
    userId?: string, 
    walletAddress?: string
  ) {
    const client = this.clients.get(ws)
    if (!client) return

    // Update client info
    if (userId) client.userId = userId
    if (walletAddress) client.walletAddress = walletAddress

    // Add to channel
    if (!this.channels.has(channel)) {
      this.channels.set(channel, new Set())
    }
    this.channels.get(channel)!.add(ws)
    client.channels.add(channel)

    console.log(`📥 Client ${client.id} joined channel: ${channel}`)

    // Get channel stats from database
    try {
      let ch = await prisma.channel.findUnique({
        where: { name: channel },
        include: {
          _count: {
            select: { members: true, messages: true },
          },
        },
      })

      if (!ch) {
        ch = await prisma.channel.create({
          data: {
            name: channel,
            isPublic: true,
            isEntry: channel === '0000intercom',
          },
          include: {
            _count: {
              select: { members: true, messages: true },
            },
          },
        })
      }

      // Send channel info
      this.send(ws, {
        type: 'channel_update',
        channel: ch.name,
        count: this.channels.get(channel)?.size || 0,
        ts: Date.now(),
      })

      // Send recent messages
      const messages = await prisma.message.findMany({
        where: { channelId: ch.id },
        take: 50,
        orderBy: { createdAt: 'desc' },
        include: {
          user: {
            select: { name: true, walletAddress: true },
          },
        },
      })

      if (messages.length > 0) {
        this.send(ws, {
          type: 'history',
          channel,
          messages: messages.reverse().map(m => ({
            id: m.id,
            channel,
            from: m.user?.name || m.fromPeer || 'anonymous',
            message: m.content,
            ts: m.createdAt.getTime(),
          })),
        })
      }

      // Broadcast user joined
      this.broadcastToChannel(channel, {
        type: 'user_joined',
        channel,
        userId: client.walletAddress || client.id,
        count: this.channels.get(channel)?.size || 0,
      }, ws)

    } catch (error) {
      console.error('❌ Failed to join channel:', error)
    }
  }

  private leaveChannel(ws: WebSocket, channel: string) {
    const client = this.clients.get(ws)
    if (!client) return

    const channelClients = this.channels.get(channel)
    if (channelClients) {
      channelClients.delete(ws)
      if (channelClients.size === 0) {
        this.channels.delete(channel)
      }
    }

    client.channels.delete(channel)
    console.log(`📤 Client ${client.id} left channel: ${channel}`)

    // Broadcast user left
    this.broadcastToChannel(channel, {
      type: 'user_left',
      channel,
      userId: client.walletAddress || client.id,
      count: this.channels.get(channel)?.size || 0,
    })
  }

  private async handleChatMessage(ws: WebSocket, msg: WSMessage) {
    const client = this.clients.get(ws)
    if (!client || !msg.channel || !msg.message) return

    console.log(`💬 [${msg.channel}] ${client.walletAddress || client.id}: ${msg.message}`)

    try {
      // Get or create channel
      let ch = await prisma.channel.findUnique({
        where: { name: msg.channel },
      })

      if (!ch) {
        ch = await prisma.channel.create({
          data: {
            name: msg.channel,
            isPublic: true,
            isEntry: msg.channel === '0000intercom',
          },
        })
      }

      // Store message in database
      const savedMessage = await prisma.message.create({
        data: {
          channelId: ch.id,
          userId: client.userId,
          content: msg.message,
          fromPeer: client.walletAddress || client.id,
          ttl: 3,
        },
      })

      // Update channel message count
      await prisma.channel.update({
        where: { id: ch.id },
        data: { messageCount: { increment: 1 } },
      })

      // Broadcast to all clients in channel
      const broadcastMsg: BroadcastMessage = {
        type: 'message',
        channel: msg.channel,
        from: client.walletAddress || client.id,
        message: msg.message,
        ts: savedMessage.createdAt.getTime(),
      }

      this.broadcastToChannel(msg.channel, broadcastMsg)

    } catch (error) {
      console.error('❌ Failed to save message:', error)
    }
  }

  private async sendHistory(ws: WebSocket, channel: string) {
    try {
      const ch = await prisma.channel.findUnique({
        where: { name: channel },
      })

      if (!ch) return

      const messages = await prisma.message.findMany({
        where: { channelId: ch.id },
        take: 50,
        orderBy: { createdAt: 'desc' },
        include: {
          user: {
            select: { name: true, walletAddress: true },
          },
        },
      })

      this.send(ws, {
        type: 'history',
        channel,
        messages: messages.reverse().map(m => ({
          id: m.id,
          channel,
          from: m.user?.name || m.fromPeer || 'anonymous',
          message: m.content,
          ts: m.createdAt.getTime(),
        })),
      })
    } catch (error) {
      console.error('❌ Failed to send history:', error)
    }
  }

  private broadcastToChannel(channel: string, message: BroadcastMessage, exclude?: WebSocket) {
    const channelClients = this.channels.get(channel)
    if (!channelClients) return

    const messageStr = JSON.stringify(message)

    channelClients.forEach(client => {
      if (client !== exclude && client.readyState === WebSocket.OPEN) {
        client.send(messageStr)
      }
    })
  }

  private send(ws: WebSocket, message: BroadcastMessage) {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(message))
    }
  }

  private handleDisconnect(ws: WebSocket) {
    const client = this.clients.get(ws)
    if (!client) return

    console.log(`📴 Client disconnected: ${client.id}`)

    // Leave all channels
    client.channels.forEach(channel => {
      const channelClients = this.channels.get(channel)
      if (channelClients) {
        channelClients.delete(ws)
        if (channelClients.size === 0) {
          this.channels.delete(channel)
        } else {
          // Broadcast user left
          this.broadcastToChannel(channel, {
            type: 'user_left',
            channel,
            userId: client.walletAddress || client.id,
            count: channelClients.size,
          })
        }
      }
    })

    this.clients.delete(ws)
  }

  private startHeartbeat() {
    this.heartbeatInterval = setInterval(() => {
      this.wss.clients.forEach(ws => {
        const client = this.clients.get(ws)
        if (!client) return

        if (!client.isAlive) {
          console.log(`💀 Terminating inactive client: ${client.id}`)
          ws.terminate()
          this.handleDisconnect(ws)
          return
        }

        client.isAlive = false
        ws.ping()
      })
    }, 30000) // 30 seconds
  }

  private generateId(): string {
    return Math.random().toString(36).substring(2, 15) + 
           Math.random().toString(36).substring(2, 15)
  }

  // Public methods
  getStats() {
    return {
      totalClients: this.clients.size,
      channels: Array.from(this.channels.entries()).map(([name, clients]) => ({
        name,
        clients: clients.size,
      })),
    }
  }

  close() {
    if (this.heartbeatInterval) {
      clearInterval(this.heartbeatInterval)
    }
    
    this.wss.clients.forEach(ws => {
      ws.close()
    })
    
    this.wss.close(() => {
      console.log('🔴 WebSocket Server closed')
    })
  }
}

// ============================================
// Singleton Export
// ============================================

let serverInstance: AgentMeshWebSocketServer | null = null

export function startWebSocketServer(port: number = 3003): AgentMeshWebSocketServer {
  if (!serverInstance) {
    serverInstance = new AgentMeshWebSocketServer(port)
  }
  return serverInstance
}

export function getWebSocketServer(): AgentMeshWebSocketServer | null {
  return serverInstance
}
