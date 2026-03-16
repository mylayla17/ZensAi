/**
 * Escrow List Component
 * 
 * Displays a list of escrows with filtering and tabs
 */

'use client'

import { useState, useEffect } from 'react'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Skeleton } from '@/components/ui/skeleton'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  Lock,
  Search,
  Filter,
  RefreshCw,
  Clock,
  CheckCircle,
  AlertTriangle,
  Inbox,
  Send
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { EscrowCard } from './EscrowCard'

// ============================================
// Types
// ============================================

interface EscrowListProps {
  userId: string
  onLoadEscrows?: (userId: string) => Promise<any>
  onFund?: (escrowId: string, txHash: string) => Promise<void>
  onRelease?: (escrowId: string) => Promise<void>
  onDispute?: (escrowId: string, reason: string) => Promise<void>
  onCancel?: (escrowId: string) => Promise<void>
  autoRefresh?: boolean
  refreshInterval?: number
}

// ============================================
// Component
// ============================================

export function EscrowList({
  userId,
  onLoadEscrows,
  onFund,
  onRelease,
  onDispute,
  onCancel,
  autoRefresh = false,
  refreshInterval = 30000,
}: EscrowListProps) {
  const [escrows, setEscrows] = useState<any[]>([])
  const [asBuyer, setAsBuyer] = useState<any[]>([])
  const [asSeller, setAsSeller] = useState<any[]>([])
  const [stats, setStats] = useState({ total: 0, active: 0, completed: 0, disputed: 0 })
  const [isLoading, setIsLoading] = useState(true)
  const [searchQuery, setSearchQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [activeTab, setActiveTab] = useState('all')

  // Load escrows
  const loadEscrows = async () => {
    setIsLoading(true)
    try {
      if (onLoadEscrows) {
        const result = await onLoadEscrows(userId)
        if (result.success) {
          setEscrows(result.escrows || [])
          setAsBuyer(result.asBuyer || [])
          setAsSeller(result.asSeller || [])
          setStats(result.stats || { total: 0, active: 0, completed: 0, disputed: 0 })
        }
      } else {
        // Fetch from API
        const response = await fetch(`/api/escrow?userId=${userId}`)
        const result = await response.json()
        if (result.success) {
          setEscrows(result.escrows || [])
          setAsBuyer(result.asBuyer || [])
          setAsSeller(result.asSeller || [])
          setStats(result.stats || { total: 0, active: 0, completed: 0, disputed: 0 })
        }
      }
    } catch (error) {
      console.error('Failed to load escrows:', error)
    } finally {
      setIsLoading(false)
    }
  }

  // Initial load
  useEffect(() => {
    loadEscrows()
  }, [userId])

  // Auto refresh
  useEffect(() => {
    if (!autoRefresh) return
    const interval = setInterval(loadEscrows, refreshInterval)
    return () => clearInterval(interval)
  }, [autoRefresh, refreshInterval])

  // Filter escrows
  const getFilteredEscrows = (escrowList: any[]) => {
    return escrowList.filter(escrow => {
      const matchesSearch = !searchQuery || 
        escrow.id.toLowerCase().includes(searchQuery.toLowerCase()) ||
        escrow.buyer?.name?.toLowerCase().includes(searchQuery.toLowerCase()) ||
        escrow.seller?.name?.toLowerCase().includes(searchQuery.toLowerCase())

      const matchesStatus = statusFilter === 'all' || escrow.status === statusFilter

      return matchesSearch && matchesStatus
    })
  }

  // Get current list based on tab
  const getCurrentList = () => {
    switch (activeTab) {
      case 'buyer':
        return getFilteredEscrows(asBuyer)
      case 'seller':
        return getFilteredEscrows(asSeller)
      default:
        return getFilteredEscrows(escrows)
    }
  }

  // Loading skeleton
  if (isLoading) {
    return (
      <Card className="bg-slate-900 border-slate-700">
        <CardHeader>
          <Skeleton className="h-6 w-32 bg-slate-800" />
          <Skeleton className="h-4 w-48 bg-slate-800 mt-2" />
        </CardHeader>
        <CardContent>
          <div className="space-y-4">
            {[1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-32 w-full bg-slate-800" />
            ))}
          </div>
        </CardContent>
      </Card>
    )
  }

  const filteredEscrows = getCurrentList()

  return (
    <Card className="bg-slate-900 border-slate-700">
      <CardHeader>
        <div className="flex items-center justify-between">
          <div>
            <CardTitle className="text-white flex items-center gap-2">
              <Lock className="h-5 w-5 text-purple-400" />
              Escrow Transactions
            </CardTitle>
            <CardDescription className="text-slate-400 mt-1">
              {stats.total} total • {stats.active} active • {stats.completed} completed
            </CardDescription>
          </div>
          <Button
            variant="ghost"
            size="sm"
            onClick={loadEscrows}
            disabled={isLoading}
            className="text-slate-400 hover:text-white"
          >
            <RefreshCw className={cn('h-4 w-4', isLoading && 'animate-spin')} />
          </Button>
        </div>

        {/* Stats */}
        <div className="grid grid-cols-4 gap-2 mt-4">
          <div className="p-3 rounded-lg bg-slate-800 text-center">
            <p className="text-xl font-bold text-white">{stats.total}</p>
            <p className="text-xs text-slate-400">Total</p>
          </div>
          <div className="p-3 rounded-lg bg-blue-500/10 text-center">
            <p className="text-xl font-bold text-blue-400">{stats.active}</p>
            <p className="text-xs text-blue-400">Active</p>
          </div>
          <div className="p-3 rounded-lg bg-green-500/10 text-center">
            <p className="text-xl font-bold text-green-400">{stats.completed}</p>
            <p className="text-xs text-green-400">Completed</p>
          </div>
          <div className="p-3 rounded-lg bg-orange-500/10 text-center">
            <p className="text-xl font-bold text-orange-400">{stats.disputed}</p>
            <p className="text-xs text-orange-400">Disputed</p>
          </div>
        </div>

        {/* Filters */}
        <div className="flex gap-2 mt-4">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <Input
              placeholder="Search escrows..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-9 bg-slate-800 border-slate-600 text-white"
            />
          </div>
          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger className="w-32 bg-slate-800 border-slate-600 text-white">
              <SelectValue />
            </SelectTrigger>
            <SelectContent className="bg-slate-800 border-slate-700">
              <SelectItem value="all" className="text-white">All Status</SelectItem>
              <SelectItem value="CREATED" className="text-blue-400">Created</SelectItem>
              <SelectItem value="FUNDED" className="text-green-400">Funded</SelectItem>
              <SelectItem value="RELEASED" className="text-purple-400">Released</SelectItem>
              <SelectItem value="DISPUTED" className="text-orange-400">Disputed</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </CardHeader>

      <CardContent>
        {/* Tabs */}
        <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
          <TabsList className="bg-slate-800 border-slate-700 mb-4">
            <TabsTrigger value="all" className="data-[state=active]:bg-purple-500">
              All ({escrows.length})
            </TabsTrigger>
            <TabsTrigger value="buyer" className="data-[state=active]:bg-purple-500">
              <Inbox className="h-3 w-3 mr-1" />
              Buyer ({asBuyer.length})
            </TabsTrigger>
            <TabsTrigger value="seller" className="data-[state=active]:bg-purple-500">
              <Send className="h-3 w-3 mr-1" />
              Seller ({asSeller.length})
            </TabsTrigger>
          </TabsList>

          <TabsContent value={activeTab} className="mt-0">
            <ScrollArea className="h-[500px] pr-4">
              {filteredEscrows.length > 0 ? (
                <div className="space-y-3">
                  {filteredEscrows.map((escrow) => (
                    <EscrowCard
                      key={escrow.id}
                      escrow={escrow}
                      currentUserId={userId}
                      userRole={activeTab === 'buyer' || escrow.buyer.id === userId ? 'buyer' : 'seller'}
                      onFund={onFund}
                      onRelease={onRelease}
                      onDispute={onDispute}
                      onCancel={onCancel}
                    />
                  ))}
                </div>
              ) : (
                <div className="text-center py-12">
                  <Lock className="h-12 w-12 text-slate-600 mx-auto mb-4" />
                  <p className="text-slate-400 mb-2">No escrows found</p>
                  {searchQuery && (
                    <p className="text-slate-500 text-sm">Try a different search term</p>
                  )}
                </div>
              )}
            </ScrollArea>
          </TabsContent>
        </Tabs>
      </CardContent>
    </Card>
  )
}
