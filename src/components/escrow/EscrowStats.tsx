/**
 * Escrow Stats Component
 * 
 * Displays escrow statistics and overview
 */

'use client'

import { useState, useEffect } from 'react'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Progress } from '@/components/ui/progress'
import { Skeleton } from '@/components/ui/skeleton'
import {
  Lock,
  DollarSign,
  CheckCircle,
  AlertTriangle,
  TrendingUp,
  Activity,
  Clock,
  XCircle
} from 'lucide-react'
import { cn } from '@/lib/utils'

// ============================================
// Types
// ============================================

interface EscrowStatsProps {
  onLoadStats?: () => Promise<any>
  refreshInterval?: number
}

// ============================================
// Component
// ============================================

export function EscrowStats({
  onLoadStats,
  refreshInterval = 60000,
}: EscrowStatsProps) {
  const [stats, setStats] = useState<any[]>([])
  const [isLoading, setIsLoading] = useState(true)

  // Load stats
  const loadStats = async () => {
    try {
      if (onLoadStats) {
        const result = await onLoadStats()
        if (result.success) {
          setStats(result.stats || [])
        }
      } else {
        const response = await fetch('/api/escrow?action=stats')
        const result = await response.json()
        if (result.success) {
          setStats(result.stats || [])
        }
      }
    } catch (error) {
      console.error('Failed to load escrow stats:', error)
    } finally {
      setIsLoading(false)
    }
  }

  // Initial load and refresh
  useEffect(() => {
    loadStats()
    const interval = setInterval(loadStats, refreshInterval)
    return () => clearInterval(interval)
  }, [refreshInterval])

  // Calculate totals
  const totalAmount = stats.reduce((sum, s) => sum + (s.totalAmount || 0), 0)
  const totalCount = stats.reduce((sum, s) => sum + (s.count || 0), 0)

  // Status colors
  const statusColors: Record<string, { bg: string; text: string; icon: any }> = {
    CREATED: { bg: 'bg-blue-500/20', text: 'text-blue-400', icon: Clock },
    FUNDED: { bg: 'bg-green-500/20', text: 'text-green-400', icon: Lock },
    RELEASED: { bg: 'bg-purple-500/20', text: 'text-purple-400', icon: CheckCircle },
    DISPUTED: { bg: 'bg-orange-500/20', text: 'text-orange-400', icon: AlertTriangle },
    CANCELLED: { bg: 'bg-red-500/20', text: 'text-red-400', icon: XCircle },
    REFUNDED: { bg: 'bg-gray-500/20', text: 'text-gray-400', icon: Activity },
  }

  if (isLoading) {
    return (
      <Card className="bg-slate-900 border-slate-700">
        <CardHeader>
          <Skeleton className="h-6 w-32 bg-slate-800" />
          <Skeleton className="h-4 w-48 bg-slate-800 mt-2" />
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-3 gap-4">
            {[1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-24 bg-slate-800" />
            ))}
          </div>
        </CardContent>
      </Card>
    )
  }

  return (
    <Card className="bg-slate-900 border-slate-700">
      <CardHeader>
        <CardTitle className="text-white flex items-center gap-2">
          <Activity className="h-5 w-5 text-purple-400" />
          Escrow Overview
        </CardTitle>
        <CardDescription className="text-slate-400">
          Total volume: ${totalAmount.toLocaleString()} across {totalCount} escrows
        </CardDescription>
      </CardHeader>

      <CardContent>
        {/* Main Stats */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
          <div className="p-4 rounded-lg bg-slate-800 border border-slate-700">
            <div className="flex items-center gap-2 text-slate-400 mb-2">
              <Lock className="h-4 w-4" />
              <span className="text-xs">Active</span>
            </div>
            <p className="text-2xl font-bold text-white">
              {stats.filter(s => s.status === 'CREATED' || s.status === 'FUNDED').reduce((sum, s) => sum + s.count, 0)}
            </p>
            <p className="text-xs text-slate-500 mt-1">
              ${stats.filter(s => s.status === 'FUNDED').reduce((sum, s) => sum + s.totalAmount, 0).toLocaleString()}
            </p>
          </div>

          <div className="p-4 rounded-lg bg-green-500/10 border border-green-500/30">
            <div className="flex items-center gap-2 text-green-400 mb-2">
              <CheckCircle className="h-4 w-4" />
              <span className="text-xs">Completed</span>
            </div>
            <p className="text-2xl font-bold text-green-400">
              {stats.find(s => s.status === 'RELEASED')?.count || 0}
            </p>
            <p className="text-xs text-green-400/60 mt-1">
              ${stats.find(s => s.status === 'RELEASED')?.totalAmount?.toLocaleString() || 0}
            </p>
          </div>

          <div className="p-4 rounded-lg bg-orange-500/10 border border-orange-500/30">
            <div className="flex items-center gap-2 text-orange-400 mb-2">
              <AlertTriangle className="h-4 w-4" />
              <span className="text-xs">Disputed</span>
            </div>
            <p className="text-2xl font-bold text-orange-400">
              {stats.find(s => s.status === 'DISPUTED')?.count || 0}
            </p>
            <p className="text-xs text-orange-400/60 mt-1">
              ${stats.find(s => s.status === 'DISPUTED')?.totalAmount?.toLocaleString() || 0}
            </p>
          </div>

          <div className="p-4 rounded-lg bg-purple-500/10 border border-purple-500/30">
            <div className="flex items-center gap-2 text-purple-400 mb-2">
              <TrendingUp className="h-4 w-4" />
              <span className="text-xs">Success Rate</span>
            </div>
            <p className="text-2xl font-bold text-purple-400">
              {totalCount > 0
                ? Math.round(
                    ((stats.find(s => s.status === 'RELEASED')?.count || 0) / totalCount) * 100
                  )
                : 0}%
            </p>
            <p className="text-xs text-purple-400/60 mt-1">
              of completed escrows
            </p>
          </div>
        </div>

        {/* Status Breakdown */}
        <div className="space-y-3">
          <h4 className="text-sm font-medium text-white">Status Breakdown</h4>
          {stats.map((stat) => {
            const colors = statusColors[stat.status] || statusColors.CREATED
            const Icon = colors.icon
            const percentage = totalCount > 0 ? (stat.count / totalCount) * 100 : 0

            return (
              <div key={stat.status} className="space-y-1">
                <div className="flex items-center justify-between text-sm">
                  <div className="flex items-center gap-2">
                    <div className={cn('w-6 h-6 rounded flex items-center justify-center', colors.bg)}>
                      <Icon className={cn('h-3 w-3', colors.text)} />
                    </div>
                    <span className="text-slate-300">{stat.config?.label || stat.status}</span>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="text-slate-400">${stat.totalAmount?.toLocaleString()}</span>
                    <Badge variant="outline" className={cn('text-xs', colors.text, 'border-current')}>
                      {stat.count}
                    </Badge>
                  </div>
                </div>
                <Progress value={percentage} className="h-1 bg-slate-700" />
              </div>
            )
          })}
        </div>
      </CardContent>
    </Card>
  )
}
