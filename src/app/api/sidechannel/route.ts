import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/db'
import { randomBytes, createHash } from 'crypto'

// ============================================
// Sidechannel P2P Messaging API
// ============================================

// Entry channel name
const ENTRY_CHANNEL = '0000intercom'
const POW_DIFFICULTY = 12

// Verify Proof of Work
function verifyPow(message: string, nonce: number, difficulty: number): boolean {
  const data = message + nonce.toString()
  const hash = createHash('sha256').update(data).digest('hex')
  return hash.startsWith('0'.repeat(Math.min(difficulty, 4)))
}

// Compute PoW
function computePow(message: string, difficulty: number): number {
  for (let nonce = 0; nonce < 10000000; nonce++) {
    if (verifyPow(message, nonce, difficulty)) {
      return nonce
    }
  }
  return 0
}

// ============================================
// GET Handler
// ============================================

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url)
    const action = searchParams.get('action')
    const channel = searchParams.get('channel')
    const limit = parseInt(searchParams.get('limit') || '100')

    // Get stats
    if (action === 'stats') {
      const channels = await prisma.channel.findMany({
        include: {
          _count: {
            select: { members: true, messages: true },
          },
        },
        orderBy: { messageCount: 'desc' },
      })

      return NextResponse.json({
        success: true,
        data: {
          channels: channels.map(ch => ({
            name: ch.name,
            topic: ch.config ? JSON.parse(ch.config).topic || 'General' : 'General',
            protocol: 'sidechannel/v1',
            peers: ch._count.members,
            messages: ch._count.messages,
          })),
          totalPeers: channels.reduce((sum, ch) => sum + ch._count.members, 0),
          totalChannels: channels.length,
        },
      })
    }

    // Get messages for channel
    if (channel) {
      const ch = await prisma.channel.findUnique({
        where: { name: channel },
        include: {
          messages: {
            take: limit,
            orderBy: { createdAt: 'desc' },
            include: {
              user: {
                select: { id: true, name: true, walletAddress: true },
              },
            },
          },
          _count: {
            select: { members: true },
          },
        },
      })

      if (!ch) {
        // Create channel if it doesn't exist
        const newChannel = await prisma.channel.create({
          data: {
            name: channel,
            isPublic: true,
            isEntry: channel === ENTRY_CHANNEL,
          },
        })

        return NextResponse.json({
          success: true,
          data: {
            channel: {
              name: newChannel.name,
              peers: 0,
              messages: 0,
            },
            messages: [],
          },
        })
      }

      return NextResponse.json({
        success: true,
        data: {
          channel: {
            name: ch.name,
            peers: ch._count.members,
            messages: ch._count.messages,
          },
          messages: ch.messages.reverse().map(msg => ({
            id: msg.id,
            channel: ch.name,
            from: msg.user?.name || msg.fromPeer || 'anonymous',
            userId: msg.userId,
            message: msg.content,
            ts: msg.createdAt.getTime(),
            signature: msg.signature,
            pow: msg.powNonce ? { nonce: msg.powNonce, difficulty: msg.powDifficulty } : undefined,
          })),
        },
      })
    }

    return NextResponse.json({
      success: false,
      error: 'Specify action or channel',
    })
  } catch (error) {
    console.error('Sidechannel GET error:', error)
    return NextResponse.json({
      success: false,
      error: 'Failed to get sidechannel data',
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

    // Join channel
    if (action === 'join') {
      const { channel, userId, inviteKey } = body

      if (!channel) {
        return NextResponse.json({
          success: false,
          error: 'Channel name diperlukan',
        }, { status: 400 })
      }

      // Get or create channel
      let ch = await prisma.channel.findUnique({
        where: { name: channel },
      })

      if (!ch) {
        ch = await prisma.channel.create({
          data: {
            name: channel,
            isPublic: !inviteKey,
            isEntry: channel === ENTRY_CHANNEL,
            config: JSON.stringify({ powDifficulty: POW_DIFFICULTY }),
          },
        })
      }

      // If user is logged in, add as member
      if (userId) {
        const existingMember = await prisma.channelMember.findUnique({
          where: {
            channelId_userId: {
              channelId: ch.id,
              userId,
            },
          },
        })

        if (!existingMember) {
          await prisma.channelMember.create({
            data: {
              channelId: ch.id,
              userId,
              role: 'member',
            },
          })

          await prisma.channel.update({
            where: { id: ch.id },
            data: { memberCount: { increment: 1 } },
          })
        }
      }

      return NextResponse.json({
        success: true,
        channel: {
          name: ch.name,
          isPublic: ch.isPublic,
          powDifficulty: POW_DIFFICULTY,
        },
      })
    }

    // Send message
    if (action === 'send') {
      const { channel, message, userId, fromPeer, pow } = body

      if (!channel || !message) {
        return NextResponse.json({
          success: false,
          error: 'Channel dan message diperlukan',
        }, { status: 400 })
      }

      // Get channel
      let ch = await prisma.channel.findUnique({
        where: { name: channel },
      })

      if (!ch) {
        ch = await prisma.channel.create({
          data: {
            name: channel,
            isPublic: true,
            config: JSON.stringify({ powDifficulty: POW_DIFFICULTY }),
          },
        })
      }

      // Verify PoW for non-entry channels
      let powNonce = pow?.nonce
      const powDifficulty = ch.isEntry ? 0 : POW_DIFFICULTY

      if (!ch.isEntry && !powNonce) {
        // Compute PoW if not provided
        powNonce = computePow(message, powDifficulty)
      }

      // Create message
      const newMessage = await prisma.message.create({
        data: {
          channelId: ch.id,
          userId: userId || null,
          content: message,
          fromPeer: fromPeer || null,
          powNonce,
          powDifficulty,
          ttl: 3,
        },
      })

      // Update channel message count
      await prisma.channel.update({
        where: { id: ch.id },
        data: { messageCount: { increment: 1 } },
      })

      return NextResponse.json({
        success: true,
        message: {
          id: newMessage.id,
          channel,
          from: fromPeer || 'anonymous',
          message,
          ts: newMessage.createdAt.getTime(),
          pow: { nonce: powNonce, difficulty: powDifficulty },
        },
      })
    }

    // Create invite-only channel
    if (action === 'create-channel') {
      const { name, userId, config } = body

      if (!name || !userId) {
        return NextResponse.json({
          success: false,
          error: 'Name dan userId diperlukan',
        }, { status: 400 })
      }

      const existing = await prisma.channel.findUnique({
        where: { name },
      })

      if (existing) {
        return NextResponse.json({
          success: false,
          error: 'Channel sudah ada',
        }, { status: 400 })
      }

      // Generate invite key
      const inviteKey = randomBytes(16).toString('hex')

      const ch = await prisma.channel.create({
        data: {
          name,
          isPublic: false,
          ownerId: userId,
          config: JSON.stringify({
            ...config,
            inviteKey,
            powDifficulty: POW_DIFFICULTY,
          }),
        },
      })

      // Add owner as member
      await prisma.channelMember.create({
        data: {
          channelId: ch.id,
          userId,
          role: 'owner',
          inviteKey,
        },
      })

      return NextResponse.json({
        success: true,
        channel: {
          id: ch.id,
          name: ch.name,
          inviteKey,
        },
      })
    }

    return NextResponse.json({
      success: false,
      error: 'Invalid action',
    })
  } catch (error) {
    console.error('Sidechannel POST error:', error)
    return NextResponse.json({
      success: false,
      error: 'Failed to process sidechannel action',
    }, { status: 500 })
  }
}
