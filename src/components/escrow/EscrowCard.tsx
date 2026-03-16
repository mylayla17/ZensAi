/**
 * Escrow Card Component
 * 
 * Displays escrow details with status indicator and actions
 */

'use client'

import { useState } from 'react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import {
  Lock,
  Unlock,
  AlertTriangle,
  CheckCircle,
  Clock,
  XCircle,
  RefreshCw,
  Loader2,
  User,
  DollarSign,
  Calendar,
  ArrowRight,
  MessageSquare
} from 'lucide-react'
import { cn } from '@/lib/utils'

// ============================================
// Types
// ============================================

interface EscrowCardProps {
  escrow: {
    id: string
    buyer: { id: string; name?: string; walletAddress?: string }
    seller: { id: string; name?: string; walletAddress?: string }
    amount: number
    chain: string
    tokenSymbol: string
    status: string
    agentId?: string
    expiresAt: string
    createdAt: string
  }
  currentUserId: string
  userRole: 'buyer' | 'seller'
  onFund?: (escrowId: string, txHash: string) => Promise<void>
  onRelease?: (escrowId: string) => Promise<void>
  onDispute?: (escrowId: string, reason: string) => Promise<void>
  onCancel?: (escrowId: string) => Promise<void>
  isLoading?: boolean
}

// ============================================
// Status Configuration
// ============================================

const STATUS_CONFIG = {
  CREATED: {
    label: 'Created',
    color: 'bg-blue-500',
    textColor: 'text-blue-400',
    bgColor: 'bg-blue-500/10',
    borderColor: 'border-blue-500/30',
    icon: Clock,
    description: 'Waiting for funding',
  },
  FUNDED: {
    label: 'Funded',
    color: 'bg-green-500',
    textColor: 'text-green-400',
    bgColor: 'bg-green-500/10',
    borderColor: 'border-green-500/30',
    icon: Lock,
    description: 'Service in progress',
  },
  RELEASED: {
    label: 'Released',
    color: 'bg-purple-500',
    textColor: 'text-purple-400',
    bgColor: 'bg-purple-500/10',
    borderColor: 'border-purple-500/30',
    icon: CheckCircle,
    description: 'Completed successfully',
  },
  DISPUTED: {
    label: 'Disputed',
    color: 'bg-orange-500',
    textColor: 'text-orange-400',
    bgColor: 'bg-orange-500/10',
    borderColor: 'border-orange-500/30',
    icon: AlertTriangle,
    description: 'Under dispute',
  },
  CANCELLED: {
    label: 'Cancelled',
    color: 'bg-red-500',
    textColor: 'text-red-400',
    bgColor: 'bg-red-500/10',
    borderColor: 'border-red-500/30',
    icon: XCircle,
    description: 'Cancelled',
  },
  REFUNDED: {
    label: 'Refunded',
    color: 'bg-gray-500',
    textColor: 'text-gray-400',
    bgColor: 'bg-gray-500/10',
    borderColor: 'border-gray-500/30',
    icon: RefreshCw,
    description: 'Refunded to buyer',
  },
}

// ============================================
// Component
// ============================================

export function EscrowCard({
  escrow,
  currentUserId,
  userRole,
  onFund,
  onRelease,
  onDispute,
  onCancel,
  isLoading = false,
}: EscrowCardProps) {
  const [showFundDialog, setShowFundDialog] = useState(false)
  const [showDisputeDialog, setShowDisputeDialog] = useState(false)
  const [txHash, setTxHash] = useState('')
  const [disputeReason, setDisputeReason] = useState('')
  const [isProcessing, setIsProcessing] = useState(false)

  const statusConfig = STATUS_CONFIG[escrow.status as keyof typeof STATUS_CONFIG] || STATUS_CONFIG.CREATED
  const StatusIcon = statusConfig.icon

  const isExpired = new Date(escrow.expiresAt) < new Date()
  const timeLeft = getTimeLeft(escrow.expiresAt)

  // Handlers
  const handleFund = async () => {
    if (!onFund || !txHash.trim()) return
    setIsProcessing(true)
    try {
      await onFund(escrow.id, txHash)
      setShowFundDialog(false)
      setTxHash('')
    } finally {
      setIsProcessing(false)
    }
  }

  const handleRelease = async () => {
    if (!onRelease) return
    setIsProcessing(true)
    try {
      await onRelease(escrow.id)
    } finally {
      setIsProcessing(false)
    }
  }

  const handleDispute = async () => {
    if (!onDispute || !disputeReason.trim()) return
    setIsProcessing(true)
    try {
      await onDispute(escrow.id, disputeReason)
      setShowDisputeDialog(false)
      setDisputeReason('')
    } finally {
      setIsProcessing(false)
    }
  }

  const handleCancel = async () => {
    if (!onCancel) return
    setIsProcessing(true)
    try {
      await onCancel(escrow.id)
    } finally {
      setIsProcessing(false)
    }
  }

  // Action buttons based on status and role
  const renderActions = () => {
    const buttons = []

    if (escrow.status === 'CREATED' && userRole === 'buyer' && onFund) {
      buttons.push(
        <Button
          key="fund"
          size="sm"
          onClick={() => setShowFundDialog(true)}
          disabled={isLoading || isProcessing}
          className="bg-green-500 hover:bg-green-600"
        >
          <DollarSign className="h-4 w-4 mr-1" />
          Fund Escrow
        </Button>
      )
    }

    if (escrow.status === 'FUNDED' && userRole === 'buyer' && onRelease) {
      buttons.push(
        <Button
          key="release"
          size="sm"
          onClick={handleRelease}
          disabled={isLoading || isProcessing}
          className="bg-purple-500 hover:bg-purple-600"
        >
          <Unlock className="h-4 w-4 mr-1" />
          Release Funds
        </Button>
      )
    }

    if (escrow.status === 'FUNDED' && onDispute) {
      buttons.push(
        <Button
          key="dispute"
          size="sm"
          variant="outline"
          onClick={() => setShowDisputeDialog(true)}
          disabled={isLoading || isProcessing}
          className="border-orange-500 text-orange-400 hover:bg-orange-500/10"
        >
          <AlertTriangle className="h-4 w-4 mr-1" />
          Dispute
        </Button>
      )
    }

    if (['CREATED', 'FUNDED'].includes(escrow.status) && userRole === 'buyer' && onCancel) {
      buttons.push(
        <Button
          key="cancel"
          size="sm"
          variant="ghost"
          onClick={handleCancel}
          disabled={isLoading || isProcessing}
          className="text-red-400 hover:bg-red-500/10"
        >
          <XCircle className="h-4 w-4 mr-1" />
          Cancel
        </Button>
      )
    }

    return buttons
  }

  return (
    <>
      <Card className={cn(
        'bg-slate-800 border-slate-700 transition-all',
        statusConfig.borderColor,
        'border-l-4'
      )}>
        <CardHeader className="pb-3">
          <div className="flex items-start justify-between">
            <div className="flex items-center gap-3">
              <div className={cn(
                'w-10 h-10 rounded-lg flex items-center justify-center',
                statusConfig.bgColor
              )}>
                <StatusIcon className={cn('h-5 w-5', statusConfig.textColor)} />
              </div>
              <div>
                <CardTitle className="text-white text-base flex items-center gap-2">
                  {escrow.amount} {escrow.tokenSymbol}
                  <Badge variant="outline" className={cn('text-xs', statusConfig.textColor, 'border-current')}>
                    {escrow.chain}
                  </Badge>
                </CardTitle>
                <p className={cn('text-xs mt-1', statusConfig.textColor)}>
                  {statusConfig.description}
                </p>
              </div>
            </div>
            <Badge className={cn(statusConfig.bgColor, statusConfig.textColor, 'border-0')}>
              {statusConfig.label}
            </Badge>
          </div>
        </CardHeader>

        <CardContent className="space-y-4">
          {/* Parties */}
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Avatar className="h-6 w-6">
                <AvatarFallback className={cn(
                  'text-xs',
                  userRole === 'buyer' ? 'bg-blue-500' : 'bg-slate-600'
                )}>
                  {escrow.buyer.name?.[0] || 'B'}
                </AvatarFallback>
              </Avatar>
              <span className="text-sm text-slate-400">
                {userRole === 'buyer' ? 'You (Buyer)' : `Buyer: ${escrow.buyer.name || 'Unknown'}`}
              </span>
            </div>
            <ArrowRight className="h-4 w-4 text-slate-600" />
            <div className="flex items-center gap-2">
              <Avatar className="h-6 w-6">
                <AvatarFallback className={cn(
                  'text-xs',
                  userRole === 'seller' ? 'bg-green-500' : 'bg-slate-600'
                )}>
                  {escrow.seller.name?.[0] || 'S'}
                </AvatarFallback>
              </Avatar>
              <span className="text-sm text-slate-400">
                {userRole === 'seller' ? 'You (Seller)' : `Seller: ${escrow.seller.name || 'Unknown'}`}
              </span>
            </div>
          </div>

          {/* Time Info */}
          <div className="flex items-center justify-between text-xs text-slate-500">
            <div className="flex items-center gap-1">
              <Calendar className="h-3 w-3" />
              Created {formatDate(escrow.createdAt)}
            </div>
            {escrow.status !== 'RELEASED' && escrow.status !== 'REFUNDED' && escrow.status !== 'CANCELLED' && (
              <div className={cn(
                'flex items-center gap-1',
                isExpired && 'text-red-400'
              )}>
                <Clock className="h-3 w-3" />
                {isExpired ? 'Expired' : timeLeft}
              </div>
            )}
          </div>

          {/* Actions */}
          {renderActions().length > 0 && (
            <div className="flex flex-wrap gap-2 pt-2">
              {renderActions()}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Fund Dialog */}
      <Dialog open={showFundDialog} onOpenChange={setShowFundDialog}>
        <DialogContent className="bg-slate-900 border-slate-700 text-white">
          <DialogHeader>
            <DialogTitle>Fund Escrow</DialogTitle>
            <DialogDescription className="text-slate-400">
              Send {escrow.amount} {escrow.tokenSymbol} to fund this escrow
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="p-4 rounded-lg bg-slate-800 border border-slate-700">
              <p className="text-sm text-slate-400 mb-2">Amount to send</p>
              <p className="text-2xl font-bold text-white">{escrow.amount} {escrow.tokenSymbol}</p>
              <p className="text-xs text-slate-500 mt-1">on {escrow.chain}</p>
            </div>
            <div className="space-y-2">
              <Label>Transaction Hash</Label>
              <Input
                placeholder="0x..."
                value={txHash}
                onChange={(e) => setTxHash(e.target.value)}
                className="bg-slate-800 border-slate-600 font-mono"
              />
              <p className="text-xs text-slate-500">Enter the transaction hash after sending the funds</p>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowFundDialog(false)} className="border-slate-600">
              Cancel
            </Button>
            <Button
              onClick={handleFund}
              disabled={!txHash.trim() || isProcessing}
              className="bg-green-500 hover:bg-green-600"
            >
              {isProcessing ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : null}
              Confirm Funding
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Dispute Dialog */}
      <Dialog open={showDisputeDialog} onOpenChange={setShowDisputeDialog}>
        <DialogContent className="bg-slate-900 border-slate-700 text-white">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-orange-400">
              <AlertTriangle className="h-5 w-5" />
              Open Dispute
            </DialogTitle>
            <DialogDescription className="text-slate-400">
              Please provide a reason for opening a dispute
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <Textarea
              placeholder="Explain the issue..."
              value={disputeReason}
              onChange={(e) => setDisputeReason(e.target.value)}
              className="bg-slate-800 border-slate-600 min-h-[100px]"
            />
            <div className="p-3 rounded-lg bg-orange-500/10 border border-orange-500/30">
              <p className="text-xs text-orange-300">
                Opening a dispute will freeze the escrow until resolved. Both parties' reputation may be affected.
              </p>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowDisputeDialog(false)} className="border-slate-600">
              Cancel
            </Button>
            <Button
              onClick={handleDispute}
              disabled={!disputeReason.trim() || isProcessing}
              className="bg-orange-500 hover:bg-orange-600"
            >
              {isProcessing ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : null}
              Submit Dispute
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}

// ============================================
// Helper Functions
// ============================================

function formatDate(dateStr: string): string {
  return new Date(dateStr).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
  })
}

function getTimeLeft(expiresAt: string): string {
  const diff = new Date(expiresAt).getTime() - Date.now()
  if (diff <= 0) return 'Expired'

  const days = Math.floor(diff / (24 * 60 * 60 * 1000))
  const hours = Math.floor((diff % (24 * 60 * 60 * 1000)) / (60 * 60 * 1000))

  if (days > 0) return `${days}d ${hours}h left`
  if (hours > 0) return `${hours}h left`
  return '<1h left'
}
