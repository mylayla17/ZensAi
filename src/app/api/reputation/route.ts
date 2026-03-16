/**
 * Reputation API Route
 * 
 * Handles user reputation scores and reviews:
 * - Get user reputation
 * - Submit reviews
 * - Calculate trust scores
 */

import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/db'

// ============================================
// Types
// ============================================

interface ReputationData {
  userId: string
  overall: number
  agentWallets: number
  lendingBots: number
  defiAgents: number
  tippingBots: number
  totalTransactions: number
  successfulTransactions: number
  disputes: number
  disputesWon: number
  reviewCount: number
}

// ============================================
// Helper Functions
// ============================================

function calculateTrustScore(reputation: any): number {
  if (!reputation) return 5.0

  const { 
    successfulTransactions = 0, 
    totalTransactions = 1, 
    disputes = 0, 
    disputesWon = 0 
  } = reputation

  // Base score from success rate
  const successRate = successfulTransactions / Math.max(totalTransactions, 1)
  let score = 5.0 + (successRate - 0.5) * 4 // 1.0 to 9.0 range

  // Dispute penalty
  if (disputes > 0) {
    const disputePenalty = disputes * 0.2
    const winBonus = disputesWon * 0.1
    score = score - disputePenalty + winBonus
  }

  // Ensure bounds
  return Math.max(1.0, Math.min(10.0, score))
}

function getTrustLevel(score: number): string {
  if (score >= 9) return 'Excellent'
  if (score >= 7) return 'Very Good'
  if (score >= 5) return 'Good'
  if (score >= 3) return 'Fair'
  return 'New'
}

// ============================================
// GET Handler
// ============================================

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url)
    const action = searchParams.get('action')
    const userId = searchParams.get('userId')
    const targetId = searchParams.get('targetId') // User to view reputation of

    // Get specific user's reputation
    if (targetId) {
      const reputation = await prisma.reputation.findUnique({
        where: { userId: targetId },
        include: {
          user: {
            select: { id: true, name: true, walletAddress: true },
          },
        },
      })

      // Get recent reviews
      const reviews = await prisma.review.findMany({
        where: { revieweeId: targetId },
        orderBy: { createdAt: 'desc' },
        take: 10,
        include: {
          reviewer: { select: { id: true, name: true } },
        },
      })

      // Calculate trust score
      const trustScore = calculateTrustScore(reputation)

      return NextResponse.json({
        success: true,
        reputation: reputation ? {
          ...reputation,
          trustScore,
          trustLevel: getTrustLevel(trustScore),
        } : null,
        reviews: reviews.map(r => ({
          id: r.id,
          rating: r.rating,
          comment: r.comment,
          reviewer: r.reviewer,
          createdAt: r.createdAt,
        })),
      })
    }

    // Get user's own reputation summary
    if (userId) {
      const [reputation, reviewsGiven, reviewsReceived] = await Promise.all([
        prisma.reputation.findUnique({
          where: { userId },
          include: {
            user: { select: { id: true, name: true, walletAddress: true } },
          },
        }),
        prisma.review.count({ where: { reviewerId: userId } }),
        prisma.review.findMany({
          where: { revieweeId: userId },
          orderBy: { createdAt: 'desc' },
          take: 5,
        }),
      ])

      const trustScore = calculateTrustScore(reputation)

      return NextResponse.json({
        success: true,
        reputation: reputation ? {
          ...reputation,
          trustScore,
          trustLevel: getTrustLevel(trustScore),
        } : null,
        stats: {
          reviewsGiven,
          reviewsReceived: reviewsReceived.length,
        },
        recentReviews: reviewsReceived,
      })
    }

    // Get leaderboard
    if (action === 'leaderboard') {
      const limit = parseInt(searchParams.get('limit') || '20')
      const category = searchParams.get('category')

      const orderBy = category
        ? { [category]: 'desc' as const }
        : { overall: 'desc' as const }

      const leaderboard = await prisma.reputation.findMany({
        orderBy,
        take: limit,
        include: {
          user: { select: { id: true, name: true, walletAddress: true } },
        },
      })

      return NextResponse.json({
        success: true,
        leaderboard: leaderboard.map((r, i) => ({
          rank: i + 1,
          userId: r.userId,
          user: r.user,
          score: r.overall,
          trustScore: calculateTrustScore(r),
          trustLevel: getTrustLevel(calculateTrustScore(r)),
          totalTransactions: r.totalTransactions,
          successfulTransactions: r.successfulTransactions,
        })),
      })
    }

    // Get stats
    if (action === 'stats') {
      const stats = await prisma.reputation.aggregate({
        _count: { id: true },
        _avg: { overall: true },
        _sum: {
          totalTransactions: true,
          successfulTransactions: true,
          disputes: true,
        },
      })

      const topUsers = await prisma.reputation.findMany({
        orderBy: { overall: 'desc' },
        take: 5,
        include: {
          user: { select: { id: true, name: true } },
        },
      })

      return NextResponse.json({
        success: true,
        stats: {
          totalUsers: stats._count.id,
          avgScore: stats._avg.overall?.toFixed(2) || 0,
          totalTransactions: stats._sum.totalTransactions || 0,
          successfulTransactions: stats._sum.successfulTransactions || 0,
          totalDisputes: stats._sum.disputes || 0,
        },
        topUsers: topUsers.map(r => ({
          userId: r.userId,
          name: r.user.name,
          score: r.overall,
        })),
      })
    }

    return NextResponse.json({
      success: false,
      error: 'userId or action required',
    })
  } catch (error) {
    console.error('Reputation GET error:', error)
    return NextResponse.json({
      success: false,
      error: 'Failed to fetch reputation data',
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

    // Submit review
    if (action === 'review') {
      const { reviewerId, revieweeId, rating, comment, escrowId, agentId } = body

      if (!reviewerId || !revieweeId || !rating) {
        return NextResponse.json({
          success: false,
          error: 'reviewerId, revieweeId, dan rating diperlukan',
        }, { status: 400 })
      }

      if (rating < 1 || rating > 5) {
        return NextResponse.json({
          success: false,
          error: 'Rating harus antara 1-5',
        }, { status: 400 })
      }

      if (reviewerId === revieweeId) {
        return NextResponse.json({
          success: false,
          error: 'Tidak dapat memberikan review untuk diri sendiri',
        }, { status: 400 })
      }

      // Check for existing review on same escrow
      if (escrowId) {
        const existing = await prisma.review.findFirst({
          where: { escrowId, reviewerId },
        })

        if (existing) {
          return NextResponse.json({
            success: false,
            error: 'Sudah memberikan review untuk escrow ini',
          }, { status: 400 })
        }
      }

      // Create review
      const review = await prisma.review.create({
        data: {
          reviewerId,
          revieweeId,
          rating,
          comment,
          escrowId,
          agentId,
        },
      })

      // Update reputation
      const existingRep = await prisma.reputation.findUnique({
        where: { userId: revieweeId },
      })

      if (existingRep) {
        // Calculate new average
        const newReviewCount = existingRep.reviewCount + 1
        const totalPoints = existingRep.overall * existingRep.reviewCount + rating
        const newOverall = totalPoints / newReviewCount

        await prisma.reputation.update({
          where: { userId: revieweeId },
          data: {
            overall: newOverall,
            reviewCount: newReviewCount,
          },
        })
      } else {
        await prisma.reputation.create({
          data: {
            userId: revieweeId,
            overall: rating,
            reviewCount: 1,
          },
        })
      }

      return NextResponse.json({
        success: true,
        review: {
          id: review.id,
          rating: review.rating,
          comment: review.comment,
          createdAt: review.createdAt,
        },
        message: 'Review submitted successfully',
      })
    }

    // Record transaction
    if (action === 'record-transaction') {
      const { userId, success } = body

      if (!userId) {
        return NextResponse.json({
          success: false,
          error: 'userId diperlukan',
        }, { status: 400 })
      }

      const reputation = await prisma.reputation.upsert({
        where: { userId },
        create: {
          userId,
          totalTransactions: 1,
          successfulTransactions: success ? 1 : 0,
        },
        update: {
          totalTransactions: { increment: 1 },
          successfulTransactions: success ? { increment: 1 } : undefined,
        },
      })

      // Update overall score based on success rate
      const successRate = reputation.successfulTransactions / reputation.totalTransactions
      const baseScore = 3.0 + successRate * 5 // 3.0 to 8.0 range

      await prisma.reputation.update({
        where: { userId },
        data: { overall: Math.min(10, baseScore) },
      })

      return NextResponse.json({
        success: true,
        message: 'Transaction recorded',
      })
    }

    return NextResponse.json({
      success: false,
      error: 'Invalid action',
    })
  } catch (error) {
    console.error('Reputation POST error:', error)
    return NextResponse.json({
      success: false,
      error: 'Failed to process reputation action',
    }, { status: 500 })
  }
}
