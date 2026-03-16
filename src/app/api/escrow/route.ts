/**
 * Escrow API Route
 * 
 * Decentralized escrow system for secure agent transactions:
 * - Create escrow for paid agent services
 * - Fund escrow with USDT
 * - Release funds on completion
 * - Dispute resolution
 * - Auto-expire and refund
 */

import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/db'
import { Prisma } from '@prisma/client'

// ============================================
// Types
// ============================================

interface EscrowCreate {
  buyerId: string
  sellerId: string
  amount: number
  chain: string
  tokenSymbol?: string
  agentId?: string
  duration?: number // days
}

interface EscrowDetails {
  id: string
  buyer: { id: string; name?: string; walletAddress?: string }
  seller: { id: string; name?: string; walletAddress?: string }
  amount: number
  chain: string
  tokenSymbol: string
  status: string
  agentId?: string
  escrowAddress?: string
  expiresAt: string
  createdAt: string
}

// ============================================
// Escrow Status Configuration
// ============================================

const STATUS_CONFIG = {
  CREATED: { label: 'Created', color: 'blue', description: 'Escrow created, waiting for funding' },
  FUNDED: { label: 'Funded', color: 'green', description: 'Escrow funded, service in progress' },
  RELEASED: { label: 'Released', color: 'purple', description: 'Funds released to seller' },
  DISPUTED: { label: 'Disputed', color: 'orange', description: 'Dispute opened, under review' },
  CANCELLED: { label: 'Cancelled', color: 'red', description: 'Escrow cancelled' },
  REFUNDED: { label: 'Refunded', color: 'gray', description: 'Funds refunded to buyer' },
}

// ============================================
// Helper Functions
// ============================================

function formatEscrow(escrow: any): EscrowDetails {
  return {
    id: escrow.id,
    buyer: {
      id: escrow.buyer.id,
      name: escrow.buyer.name,
      walletAddress: escrow.buyer.walletAddress,
    },
    seller: {
      id: escrow.seller.id,
      name: escrow.seller.name,
      walletAddress: escrow.seller.walletAddress,
    },
    amount: escrow.amount,
    chain: escrow.chain,
    tokenSymbol: escrow.tokenSymbol,
    status: escrow.status,
    agentId: escrow.agentId,
    escrowAddress: escrow.escrowAddress,
    expiresAt: escrow.expiresAt.toISOString(),
    createdAt: escrow.createdAt.toISOString(),
  }
}

// ============================================
// GET Handler - List/Get Escrows
// ============================================

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url)
    const action = searchParams.get('action')
    const escrowId = searchParams.get('id')
    const userId = searchParams.get('userId')
    const status = searchParams.get('status')

    // Get specific escrow
    if (escrowId) {
      const escrow = await prisma.escrow.findUnique({
        where: { id: escrowId },
        include: {
          buyer: { select: { id: true, name: true, walletAddress: true } },
          seller: { select: { id: true, name: true, walletAddress: true } },
        },
      })

      if (!escrow) {
        return NextResponse.json({
          success: false,
          error: 'Escrow not found',
        }, { status: 404 })
      }

      return NextResponse.json({
        success: true,
        escrow: formatEscrow(escrow),
        statusConfig: STATUS_CONFIG[escrow.status as keyof typeof STATUS_CONFIG],
      })
    }

    // List user's escrows
    if (userId) {
      const where: Prisma.EscrowWhereInput = {
        OR: [
          { buyerId: userId },
          { sellerId: userId },
        ],
      }

      if (status) {
        where.status = status as any
      }

      const escrows = await prisma.escrow.findMany({
        where,
        include: {
          buyer: { select: { id: true, name: true, walletAddress: true } },
          seller: { select: { id: true, name: true, walletAddress: true } },
        },
        orderBy: { createdAt: 'desc' },
        take: 50,
      })

      // Separate by role
      const asBuyer = escrows.filter(e => e.buyerId === userId)
      const asSeller = escrows.filter(e => e.sellerId === userId)

      return NextResponse.json({
        success: true,
        escrows: escrows.map(formatEscrow),
        asBuyer: asBuyer.map(formatEscrow),
        asSeller: asSeller.map(formatEscrow),
        stats: {
          total: escrows.length,
          active: escrows.filter(e => e.status === 'FUNDED' || e.status === 'CREATED').length,
          completed: escrows.filter(e => e.status === 'RELEASED').length,
          disputed: escrows.filter(e => e.status === 'DISPUTED').length,
        },
      })
    }

    // Get stats
    if (action === 'stats') {
      const stats = await prisma.escrow.groupBy({
        by: ['status'],
        _count: { id: true },
        _sum: { amount: true },
      })

      return NextResponse.json({
        success: true,
        stats: stats.map(s => ({
          status: s.status,
          count: s._count.id,
          totalAmount: s._sum.amount || 0,
          config: STATUS_CONFIG[s.status as keyof typeof STATUS_CONFIG],
        })),
      })
    }

    // Default: return status config
    return NextResponse.json({
      success: true,
      statusConfig: STATUS_CONFIG,
    })
  } catch (error) {
    console.error('Escrow GET error:', error)
    return NextResponse.json({
      success: false,
      error: 'Failed to fetch escrow data',
    }, { status: 500 })
  }
}

// ============================================
// POST Handler - Create/Manage Escrow
// ============================================

export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const { action } = body

    // Create new escrow
    if (action === 'create') {
      const { buyerId, sellerId, amount, chain, tokenSymbol, agentId, duration } = body as EscrowCreate

      if (!buyerId || !sellerId || !amount || !chain) {
        return NextResponse.json({
          success: false,
          error: 'buyerId, sellerId, amount, dan chain diperlukan',
        }, { status: 400 })
      }

      if (amount <= 0) {
        return NextResponse.json({
          success: false,
          error: 'Amount harus lebih dari 0',
        }, { status: 400 })
      }

      // Verify buyer and seller exist
      const [buyer, seller] = await Promise.all([
        prisma.user.findUnique({ where: { id: buyerId } }),
        prisma.user.findUnique({ where: { id: sellerId } }),
      ])

      if (!buyer || !seller) {
        return NextResponse.json({
          success: false,
          error: 'Buyer atau seller tidak ditemukan',
        }, { status: 404 })
      }

      // Create escrow
      const escrowDuration = duration || 7 // Default 7 days
      const escrow = await prisma.escrow.create({
        data: {
          buyerId,
          sellerId,
          amount,
          chain: chain as any,
          tokenSymbol: tokenSymbol || 'USDT',
          agentId,
          status: 'CREATED',
          expiresAt: new Date(Date.now() + escrowDuration * 24 * 60 * 60 * 1000),
        },
        include: {
          buyer: { select: { id: true, name: true, walletAddress: true } },
          seller: { select: { id: true, name: true, walletAddress: true } },
        },
      })

      return NextResponse.json({
        success: true,
        escrow: formatEscrow(escrow),
        message: 'Escrow created successfully',
      })
    }

    // Fund escrow
    if (action === 'fund') {
      const { escrowId, userId, txHash } = body

      if (!escrowId || !userId || !txHash) {
        return NextResponse.json({
          success: false,
          error: 'escrowId, userId, dan txHash diperlukan',
        }, { status: 400 })
      }

      const escrow = await prisma.escrow.findUnique({
        where: { id: escrowId },
      })

      if (!escrow) {
        return NextResponse.json({
          success: false,
          error: 'Escrow tidak ditemukan',
        }, { status: 404 })
      }

      if (escrow.buyerId !== userId) {
        return NextResponse.json({
          success: false,
          error: 'Hanya buyer yang dapat mendanai escrow',
        }, { status: 403 })
      }

      if (escrow.status !== 'CREATED') {
        return NextResponse.json({
          success: false,
          error: `Escrow sudah ${escrow.status.toLowerCase()}`,
        }, { status: 400 })
      }

      // Update escrow status
      const updated = await prisma.escrow.update({
        where: { id: escrowId },
        data: {
          status: 'FUNDED',
          txHashDeposit: txHash,
        },
        include: {
          buyer: { select: { id: true, name: true, walletAddress: true } },
          seller: { select: { id: true, name: true, walletAddress: true } },
        },
      })

      // Create transaction record
      await prisma.transaction.create({
        data: {
          userId,
          type: 'ESCROW_DEPOSIT',
          chain: escrow.chain,
          amount: escrow.amount,
          fromAddress: updated.buyer.walletAddress || '',
          toAddress: escrow.escrowAddress || `escrow-${escrow.id}`,
          txHash,
          metadata: JSON.stringify({ escrowId }),
        },
      })

      return NextResponse.json({
        success: true,
        escrow: formatEscrow(updated),
        message: 'Escrow funded successfully',
      })
    }

    // Release escrow (buyer confirms completion)
    if (action === 'release') {
      const { escrowId, userId } = body

      if (!escrowId || !userId) {
        return NextResponse.json({
          success: false,
          error: 'escrowId dan userId diperlukan',
        }, { status: 400 })
      }

      const escrow = await prisma.escrow.findUnique({
        where: { id: escrowId },
        include: {
          buyer: { select: { id: true, name: true, walletAddress: true } },
          seller: { select: { id: true, name: true, walletAddress: true } },
        },
      })

      if (!escrow) {
        return NextResponse.json({
          success: false,
          error: 'Escrow tidak ditemukan',
        }, { status: 404 })
      }

      if (escrow.buyerId !== userId) {
        return NextResponse.json({
          success: false,
          error: 'Hanya buyer yang dapat merilis escrow',
        }, { status: 403 })
      }

      if (escrow.status !== 'FUNDED') {
        return NextResponse.json({
          success: false,
          error: `Escrow harus dalam status FUNDED, saat ini: ${escrow.status}`,
        }, { status: 400 })
      }

      // Update escrow status
      const updated = await prisma.escrow.update({
        where: { id: escrowId },
        data: {
          status: 'RELEASED',
        },
        include: {
          buyer: { select: { id: true, name: true, walletAddress: true } },
          seller: { select: { id: true, name: true, walletAddress: true } },
        },
      })

      // Update reputation for seller
      await prisma.reputation.upsert({
        where: { userId: escrow.sellerId },
        create: {
          userId: escrow.sellerId,
          totalTransactions: 1,
          successfulTransactions: 1,
        },
        update: {
          totalTransactions: { increment: 1 },
          successfulTransactions: { increment: 1 },
        },
      })

      return NextResponse.json({
        success: true,
        escrow: formatEscrow(updated),
        message: 'Escrow released successfully',
      })
    }

    // Open dispute
    if (action === 'dispute') {
      const { escrowId, userId, reason } = body

      if (!escrowId || !userId || !reason) {
        return NextResponse.json({
          success: false,
          error: 'escrowId, userId, dan reason diperlukan',
        }, { status: 400 })
      }

      const escrow = await prisma.escrow.findUnique({
        where: { id: escrowId },
      })

      if (!escrow) {
        return NextResponse.json({
          success: false,
          error: 'Escrow tidak ditemukan',
        }, { status: 404 })
      }

      if (escrow.buyerId !== userId && escrow.sellerId !== userId) {
        return NextResponse.json({
          success: false,
          error: 'Hanya buyer atau seller yang dapat membuka dispute',
        }, { status: 403 })
      }

      if (escrow.status !== 'FUNDED') {
        return NextResponse.json({
          success: false,
          error: 'Hanya escrow FUNDED yang dapat di-dispute',
        }, { status: 400 })
      }

      // Update escrow status
      const updated = await prisma.escrow.update({
        where: { id: escrowId },
        data: {
          status: 'DISPUTED',
          disputeReason: reason,
        },
        include: {
          buyer: { select: { id: true, name: true, walletAddress: true } },
          seller: { select: { id: true, name: true, walletAddress: true } },
        },
      })

      // Update dispute stats for both parties
      await Promise.all([
        prisma.reputation.upsert({
          where: { userId: escrow.buyerId },
          create: { userId: escrow.buyerId, disputes: 1 },
          update: { disputes: { increment: 1 } },
        }),
        prisma.reputation.upsert({
          where: { userId: escrow.sellerId },
          create: { userId: escrow.sellerId, disputes: 1 },
          update: { disputes: { increment: 1 } },
        }),
      ])

      return NextResponse.json({
        success: true,
        escrow: formatEscrow(updated),
        message: 'Dispute opened successfully',
      })
    }

    // Resolve dispute
    if (action === 'resolve') {
      const { escrowId, userId, resolution, winnerId } = body

      if (!escrowId || !userId || !resolution || !winnerId) {
        return NextResponse.json({
          success: false,
          error: 'escrowId, userId, resolution, dan winnerId diperlukan',
        }, { status: 400 })
      }

      const escrow = await prisma.escrow.findUnique({
        where: { id: escrowId },
      })

      if (!escrow) {
        return NextResponse.json({
          success: false,
          error: 'Escrow tidak ditemukan',
        }, { status: 404 })
      }

      if (escrow.status !== 'DISPUTED') {
        return NextResponse.json({
          success: false,
          error: 'Escrow tidak dalam status DISPUTED',
        }, { status: 400 })
      }

      // Determine final status
      const finalStatus = winnerId === escrow.sellerId ? 'RELEASED' : 'REFUNDED'

      // Update escrow
      const updated = await prisma.escrow.update({
        where: { id: escrowId },
        data: {
          status: finalStatus,
          disputeResolvedAt: new Date(),
        },
        include: {
          buyer: { select: { id: true, name: true, walletAddress: true } },
          seller: { select: { id: true, name: true, walletAddress: true } },
        },
      })

      // Update reputation for winner
      await prisma.reputation.upsert({
        where: { userId: winnerId },
        create: {
          userId: winnerId,
          disputes: 1,
          disputesWon: 1,
        },
        update: {
          disputesWon: { increment: 1 },
        },
      })

      return NextResponse.json({
        success: true,
        escrow: formatEscrow(updated),
        message: `Dispute resolved, funds ${finalStatus === 'RELEASED' ? 'released to seller' : 'refunded to buyer'}`,
      })
    }

    // Cancel escrow
    if (action === 'cancel') {
      const { escrowId, userId } = body

      if (!escrowId || !userId) {
        return NextResponse.json({
          success: false,
          error: 'escrowId dan userId diperlukan',
        }, { status: 400 })
      }

      const escrow = await prisma.escrow.findUnique({
        where: { id: escrowId },
      })

      if (!escrow) {
        return NextResponse.json({
          success: false,
          error: 'Escrow tidak ditemukan',
        }, { status: 404 })
      }

      if (escrow.buyerId !== userId) {
        return NextResponse.json({
          success: false,
          error: 'Hanya buyer yang dapat membatalkan escrow',
        }, { status: 403 })
      }

      if (!['CREATED', 'FUNDED'].includes(escrow.status)) {
        return NextResponse.json({
          success: false,
          error: 'Escrow tidak dapat dibatalkan',
        }, { status: 400 })
      }

      const finalStatus = escrow.status === 'FUNDED' ? 'REFUNDED' : 'CANCELLED'

      const updated = await prisma.escrow.update({
        where: { id: escrowId },
        data: { status: finalStatus },
        include: {
          buyer: { select: { id: true, name: true, walletAddress: true } },
          seller: { select: { id: true, name: true, walletAddress: true } },
        },
      })

      return NextResponse.json({
        success: true,
        escrow: formatEscrow(updated),
        message: finalStatus === 'REFUNDED' ? 'Escrow cancelled, funds will be refunded' : 'Escrow cancelled',
      })
    }

    // Check expired escrows
    if (action === 'check-expired') {
      const now = new Date()
      
      const expiredEscrows = await prisma.escrow.findMany({
        where: {
          status: { in: ['CREATED', 'FUNDED'] },
          expiresAt: { lt: now },
        },
      })

      // Auto-refund expired escrows
      for (const escrow of expiredEscrows) {
        await prisma.escrow.update({
          where: { id: escrow.id },
          data: { status: 'REFUNDED' },
        })
      }

      return NextResponse.json({
        success: true,
        processed: expiredEscrows.length,
        escrowIds: expiredEscrows.map(e => e.id),
      })
    }

    return NextResponse.json({
      success: false,
      error: 'Invalid action',
    })
  } catch (error) {
    console.error('Escrow POST error:', error)
    return NextResponse.json({
      success: false,
      error: 'Failed to process escrow action',
    }, { status: 500 })
  }
}
