/**
 * Trac Network API Routes
 * 
 * Endpoints for Trac Network integration:
 * - Status, balance, channels, messages
 * - Send messages, join channels
 * - CLI command execution
 */

import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/db'
import { getTracClient, createTracClient, TracClientConfig } from '@/lib/trac-client'

// ============================================
// Configuration
// ============================================

const TRAC_BRIDGE_URL = process.env.TRAC_BRIDGE_URL || 'ws://localhost:49222'
const TRAC_BRIDGE_TOKEN = process.env.TRAC_BRIDGE_TOKEN || '751d15a9702a101e3c9661fabb3104240fca88a3e4c8d51fe98ab60d80c26619'
const TRAC_SUBNET_CHANNEL = process.env.TRAC_SUBNET_CHANNEL || 'agentmesh'

// ============================================
// Helper: Get or Create TracClient
// ============================================

async function getAuthenticatedClient() {
  let client = getTracClient()
  
  if (!client || !client.isConnected()) {
    const config: TracClientConfig = {
      bridgeUrl: TRAC_BRIDGE_URL,
      authToken: TRAC_BRIDGE_TOKEN,
      autoReconnect: true,
      debug: process.env.NODE_ENV === 'development',
    }
    
    client = createTracClient(config)
    await client.connect()
    await client.authenticate()
  }
  
  return client
}

// ============================================
// GET Handler
// ============================================

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url)
    const action = searchParams.get('action')
    const channel = searchParams.get('channel')
    const limit = parseInt(searchParams.get('limit') || '50')

    switch (action) {
      case 'status': {
        // Get Trac peer status
        const client = await getAuthenticatedClient()
        const stats = await client.getStats()
        const peerInfo = client.getPeerInfo()
        
        return NextResponse.json({
          success: true,
          data: {
            connected: client.isConnected(),
            peer: peerInfo.peer,
            address: peerInfo.address,
            subnet: TRAC_SUBNET_CHANNEL,
            channels: stats.channels,
            connectionCount: stats.connectionCount,
          },
        })
      }

      case 'balance': {
        // Get TNK balance from database
        const userId = request.headers.get('x-user-id')
        
        if (!userId) {
          return NextResponse.json(
            { success: false, error: 'Not authenticated' },
            { status: 401 }
          )
        }
        
        const wallet = await prisma.wallet.findUnique({
          where: { userId },
          include: { tracWallet: true },
        })
        
        if (!wallet?.tracWallet) {
          return NextResponse.json({
            success: true,
            data: {
              address: null,
              balance: 0,
              symbol: 'TNK',
            },
          })
        }
        
        return NextResponse.json({
          success: true,
          data: {
            address: wallet.tracWallet.tracAddress,
            balance: wallet.tracWallet.tnkBalance,
            symbol: 'TNK',
            lastUpdated: wallet.tracWallet.balanceUpdated,
          },
        })
      }

      case 'channels': {
        // List channels from database
        const channels = await prisma.channel.findMany({
          include: {
            _count: {
              select: { members: true, messages: true },
            },
          },
          orderBy: { messageCount: 'desc' },
          take: limit,
        })
        
        return NextResponse.json({
          success: true,
          data: {
            channels: channels.map(ch => ({
              name: ch.name,
              isPublic: ch.isPublic,
              isEntry: ch.isEntry,
              members: ch._count.members,
              messages: ch._count.messages,
            })),
          },
        })
      }

      case 'messages': {
        // Get messages from database
        const channelName = channel || '0000intercom'
        
        const ch = await prisma.channel.findUnique({
          where: { name: channelName },
          include: {
            messages: {
              take: limit,
              orderBy: { createdAt: 'desc' },
              include: {
                user: {
                  select: { id: true, name: true },
                },
              },
            },
            _count: {
              select: { members: true },
            },
          },
        })
        
        if (!ch) {
          return NextResponse.json({
            success: true,
            data: {
              channel: channelName,
              messages: [],
              peers: 0,
            },
          })
        }
        
        return NextResponse.json({
          success: true,
          data: {
            channel: channelName,
            peers: ch._count.members,
            messages: ch.messages.reverse().map(msg => ({
              id: msg.id,
              channel: channelName,
              from: msg.user?.name || msg.fromPeer || 'anonymous',
              fromPeer: msg.fromPeer,
              userId: msg.userId,
              message: msg.content,
              ts: msg.createdAt.getTime(),
              signature: msg.signature,
            })),
          },
        })
      }

      default:
        return NextResponse.json({
          success: false,
          error: 'Invalid action. Use: status, balance, channels, messages',
        }, { status: 400 })
    }
  } catch (error) {
    console.error('Trac GET error:', error)
    return NextResponse.json({
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error',
    }, { status: 500 })
  }
}

// ============================================
// POST Handler
// ============================================

export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const { action } = body

    switch (action) {
      case 'send': {
        const { channel, message } = body
        
        if (!channel || !message) {
          return NextResponse.json({
            success: false,
            error: 'channel and message are required',
          }, { status: 400 })
        }
        
        const client = await getAuthenticatedClient()
        await client.sendMessage(channel, message)
        
        return NextResponse.json({
          success: true,
          message: 'Message sent',
          channel,
        })
      }

      case 'join': {
        const { channel } = body
        
        if (!channel) {
          return NextResponse.json({
            success: false,
            error: 'channel is required',
          }, { status: 400 })
        }
        
        const client = await getAuthenticatedClient()
        await client.joinChannel(channel)
        
        // Update database
        const userId = request.headers.get('x-user-id')
        if (userId) {
          const ch = await prisma.channel.upsert({
            where: { name: channel },
            create: {
              name: channel,
              isPublic: true,
              isEntry: channel === '0000intercom',
            },
            update: {},
          })
          
          await prisma.channelMember.upsert({
            where: {
              channelId_userId: {
                channelId: ch.id,
                userId,
              },
            },
            create: {
              channelId: ch.id,
              userId,
            },
            update: {},
          })
        }
        
        return NextResponse.json({
          success: true,
          message: `Joined channel: ${channel}`,
        })
      }

      case 'leave': {
        const { channel } = body
        
        if (!channel) {
          return NextResponse.json({
            success: false,
            error: 'channel is required',
          }, { status: 400 })
        }
        
        const client = await getAuthenticatedClient()
        await client.leaveChannel(channel)
        
        // Update database
        const userId = request.headers.get('x-user-id')
        if (userId) {
          const ch = await prisma.channel.findUnique({
            where: { name: channel },
          })
          
          if (ch) {
            await prisma.channelMember.deleteMany({
              where: {
                channelId: ch.id,
                userId,
              },
            })
          }
        }
        
        return NextResponse.json({
          success: true,
          message: `Left channel: ${channel}`,
        })
      }

      case 'open': {
        const { channel, via } = body
        
        if (!channel) {
          return NextResponse.json({
            success: false,
            error: 'channel is required',
          }, { status: 400 })
        }
        
        const client = await getAuthenticatedClient()
        await client.openChannel(channel, via)
        
        return NextResponse.json({
          success: true,
          message: `Channel open request sent: ${channel}`,
        })
      }

      case 'cli': {
        const { command } = body
        
        if (!command) {
          return NextResponse.json({
            success: false,
            error: 'command is required',
          }, { status: 400 })
        }
        
        const client = await getAuthenticatedClient()
        const result = await client.executeCommand(command)
        
        return NextResponse.json({
          success: result.ok,
          data: {
            command: result.command,
            output: result.output,
            error: result.error,
            result: result.result,
          },
        })
      }

      default:
        return NextResponse.json({
          success: false,
          error: 'Invalid action. Use: send, join, leave, open, cli',
        }, { status: 400 })
    }
  } catch (error) {
    console.error('Trac POST error:', error)
    return NextResponse.json({
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error',
    }, { status: 500 })
  }
}
