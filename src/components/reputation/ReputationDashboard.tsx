/**
 * Reputation Dashboard Component
 * 
 * Displays user reputation, trust score, and reviews
 */

'use client'

import { useState, useEffect } from 'react'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Progress } from '@/components/ui/progress'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Skeleton } from '@/components/ui/skeleton'
import {
  Star,
  TrendingUp,
  TrendingDown,
  Award,
  ThumbsUp,
  AlertTriangle,
  MessageSquare,
  RefreshCw,
  Trophy,
  Users
} from 'lucide-react'
import { cn } from '@/lib/utils'

// ============================================
// Types
// ============================================

interface ReputationDashboardProps {
  userId: string
  onLoadReputation?: (userId: string) => Promise<any>
  compact?: boolean
}

// ============================================
// Trust Level Configuration
// ============================================

const TRUST_LEVELS = {
  Excellent: { color: 'text-green-400', bg: 'bg-green-500/10', icon: Trophy, min: 9 },
  'Very Good': { color: 'text-blue-400', bg: 'bg-blue-500/10', icon: Award, min: 7 },
  Good: { color: 'text-purple-400', bg: 'bg-purple-500/10', icon: ThumbsUp, min: 5 },
  Fair: { color: 'text-yellow-400', bg: 'bg-yellow-500/10', icon: TrendingUp, min: 3 },
  New: { color: 'text-slate-400', bg: 'bg-slate-500/10', icon: Star, min: 0 },
}

// ============================================
// Component
// ============================================

export function ReputationDashboard({
  userId,
  onLoadReputation,
  compact = false,
}: ReputationDashboardProps) {
  const [reputation, setReputation] = useState<any>(null)
  const [reviews, setReviews] = useState<any[]>([])
  const [isLoading, setIsLoading] = useState(true)

  // Load reputation
  const loadReputation = async () => {
    setIsLoading(true)
    try {
      if (onLoadReputation) {
        const result = await onLoadReputation(userId)
        if (result.success) {
          setReputation(result.reputation)
          setReviews(result.recentReviews || [])
        }
      } else {
        const response = await fetch(`/api/reputation?userId=${userId}`)
        const result = await response.json()
        if (result.success) {
          setReputation(result.reputation)
          setReviews(result.recentReviews || [])
        }
      }
    } catch (error) {
      console.error('Failed to load reputation:', error)
    } finally {
      setIsLoading(false)
    }
  }

  useEffect(() => {
    loadReputation()
  }, [userId])

  // Loading state
  if (isLoading) {
    return (
      <Card className="bg-slate-900 border-slate-700">
        <CardHeader>
          <Skeleton className="h-6 w-32 bg-slate-800" />
        </CardHeader>
        <CardContent>
          <div className="space-y-4">
            <Skeleton className="h-24 w-full bg-slate-800" />
            <Skeleton className="h-16 w-full bg-slate-800" />
          </div>
        </CardContent>
      </Card>
    )
  }

  // No reputation yet
  if (!reputation) {
    return (
      <Card className="bg-slate-900 border-slate-700">
        <CardHeader>
          <CardTitle className="text-white flex items-center gap-2">
            <Star className="h-5 w-5 text-yellow-400" />
            Reputation
          </CardTitle>
        </CardHeader>
        <CardContent className="text-center py-8">
          <Star className="h-12 w-12 text-slate-600 mx-auto mb-4" />
          <p className="text-slate-400">No reputation data yet</p>
          <p className="text-slate-500 text-sm mt-1">Complete transactions to build your reputation</p>
        </CardContent>
      </Card>
    )
  }

  const trustLevel = TRUST_LEVELS[reputation.trustLevel as keyof typeof TRUST_LEVELS] || TRUST_LEVELS.New
  const TrustIcon = trustLevel.icon

  // Compact version
  if (compact) {
    return (
      <div className="flex items-center gap-3 p-3 rounded-lg bg-slate-800 border border-slate-700">
        <div className={cn('w-10 h-10 rounded-full flex items-center justify-center', trustLevel.bg)}>
          <TrustIcon className={cn('h-5 w-5', trustLevel.color)} />
        </div>
        <div>
          <p className={cn('font-semibold', trustLevel.color)}>{reputation.trustLevel}</p>
          <p className="text-sm text-slate-400">
            {reputation.trustScore?.toFixed(1)} score • {reputation.totalTransactions} transactions
          </p>
        </div>
        <Badge variant="outline" className="ml-auto border-yellow-500 text-yellow-400">
          <Star className="h-3 w-3 mr-1 fill-current" />
          {reputation.overall?.toFixed(1)}
        </Badge>
      </div>
    )
  }

  return (
    <Card className="bg-slate-900 border-slate-700">
      <CardHeader>
        <div className="flex items-center justify-between">
          <div>
            <CardTitle className="text-white flex items-center gap-2">
              <Star className="h-5 w-5 text-yellow-400" />
              Reputation
            </CardTitle>
            <CardDescription className="text-slate-400 mt-1">
              Your trust score and transaction history
            </CardDescription>
          </div>
          <Button
            variant="ghost"
            size="sm"
            onClick={loadReputation}
            className="text-slate-400 hover:text-white"
          >
            <RefreshCw className="h-4 w-4" />
          </Button>
        </div>
      </CardHeader>

      <CardContent className="space-y-6">
        {/* Trust Score */}
        <div className={cn('p-4 rounded-lg border', trustLevel.bg, 'border-current/30')}>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className={cn('w-12 h-12 rounded-full flex items-center justify-center bg-slate-800')}>
                <TrustIcon className={cn('h-6 w-6', trustLevel.color)} />
              </div>
              <div>
                <p className={cn('text-xl font-bold', trustLevel.color)}>{reputation.trustLevel}</p>
                <p className="text-sm text-slate-400">
                  Trust Score: {reputation.trustScore?.toFixed(1)}/10
                </p>
              </div>
            </div>
            <div className="text-right">
              <p className="text-2xl font-bold text-white">{reputation.overall?.toFixed(1)}</p>
              <div className="flex items-center gap-1 justify-end">
                {[1, 2, 3, 4, 5].map((star) => (
                  <Star
                    key={star}
                    className={cn(
                      'h-4 w-4',
                      star <= Math.round(reputation.overall)
                        ? 'text-yellow-400 fill-yellow-400'
                        : 'text-slate-600'
                    )}
                  />
                ))}
              </div>
            </div>
          </div>
          <Progress 
            value={(reputation.trustScore / 10) * 100} 
            className="h-2 mt-4 bg-slate-700"
          />
        </div>

        {/* Stats Grid */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <div className="p-3 rounded-lg bg-slate-800 border border-slate-700">
            <p className="text-xs text-slate-400 mb-1">Total Transactions</p>
            <p className="text-xl font-bold text-white">{reputation.totalTransactions}</p>
          </div>
          <div className="p-3 rounded-lg bg-green-500/10 border border-green-500/30">
            <p className="text-xs text-green-400 mb-1">Successful</p>
            <p className="text-xl font-bold text-green-400">{reputation.successfulTransactions}</p>
          </div>
          <div className="p-3 rounded-lg bg-orange-500/10 border border-orange-500/30">
            <p className="text-xs text-orange-400 mb-1">Disputes</p>
            <p className="text-xl font-bold text-orange-400">{reputation.disputes}</p>
          </div>
          <div className="p-3 rounded-lg bg-blue-500/10 border border-blue-500/30">
            <p className="text-xs text-blue-400 mb-1">Reviews</p>
            <p className="text-xl font-bold text-blue-400">{reputation.reviewCount}</p>
          </div>
        </div>

        {/* Success Rate */}
        <div className="space-y-2">
          <div className="flex items-center justify-between text-sm">
            <span className="text-slate-400">Success Rate</span>
            <span className="text-white font-medium">
              {reputation.totalTransactions > 0
                ? Math.round((reputation.successfulTransactions / reputation.totalTransactions) * 100)
                : 0}%
            </span>
          </div>
          <Progress 
            value={
              reputation.totalTransactions > 0
                ? (reputation.successfulTransactions / reputation.totalTransactions) * 100
                : 0
            }
            className="h-2 bg-slate-700"
          />
        </div>

        {/* Category Scores */}
        <div className="space-y-3">
          <h4 className="text-sm font-medium text-white">Category Scores</h4>
          {[
            { key: 'agentWallets', label: 'Agent Wallets', icon: '💳' },
            { key: 'lendingBots', label: 'Lending Bots', icon: '📈' },
            { key: 'defiAgents', label: 'DeFi Agents', icon: '🤖' },
            { key: 'tippingBots', label: 'Tipping Bots', icon: '💸' },
          ].map((cat) => (
            <div key={cat.key} className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span>{cat.icon}</span>
                <span className="text-sm text-slate-400">{cat.label}</span>
              </div>
              <div className="flex items-center gap-2">
                <Progress
                  value={(reputation[cat.key] / 10) * 100}
                  className="w-24 h-1.5 bg-slate-700"
                />
                <span className="text-sm text-white w-8 text-right">
                  {reputation[cat.key]?.toFixed(1) || '-'}
                </span>
              </div>
            </div>
          ))}
        </div>

        {/* Recent Reviews */}
        {reviews.length > 0 && (
          <div className="space-y-3">
            <h4 className="text-sm font-medium text-white flex items-center gap-2">
              <MessageSquare className="h-4 w-4 text-slate-400" />
              Recent Reviews
            </h4>
            <ScrollArea className="h-[200px]">
              <div className="space-y-3 pr-4">
                {reviews.map((review) => (
                  <div
                    key={review.id}
                    className="p-3 rounded-lg bg-slate-800 border border-slate-700"
                  >
                    <div className="flex items-center justify-between mb-2">
                      <div className="flex items-center gap-2">
                        <Avatar className="h-6 w-6">
                          <AvatarFallback className="bg-slate-700 text-xs">
                            {review.reviewer?.name?.[0] || '?'}
                          </AvatarFallback>
                        </Avatar>
                        <span className="text-sm text-white">{review.reviewer?.name || 'Anonymous'}</span>
                      </div>
                      <div className="flex items-center gap-1">
                        {Array.from({ length: review.rating }).map((_, i) => (
                          <Star key={i} className="h-3 w-3 text-yellow-400 fill-yellow-400" />
                        ))}
                      </div>
                    </div>
                    {review.comment && (
                      <p className="text-sm text-slate-400">{review.comment}</p>
                    )}
                    <p className="text-xs text-slate-500 mt-2">
                      {new Date(review.createdAt).toLocaleDateString()}
                    </p>
                  </div>
                ))}
              </div>
            </ScrollArea>
          </div>
        )}

        {/* Dispute Warning */}
        {reputation.disputes > 0 && (
          <div className="p-3 rounded-lg bg-orange-500/10 border border-orange-500/30 flex items-start gap-2">
            <AlertTriangle className="h-4 w-4 text-orange-400 mt-0.5" />
            <div>
              <p className="text-sm text-orange-400 font-medium">Dispute History</p>
              <p className="text-xs text-orange-400/60 mt-1">
                {reputation.disputes} dispute(s) recorded. Won {reputation.disputesWon || 0}.
              </p>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  )
}
