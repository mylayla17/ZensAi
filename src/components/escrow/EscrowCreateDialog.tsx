/**
 * Escrow Create Dialog Component
 * 
 * Dialog for creating new escrow transactions
 */

'use client'

import { useState } from 'react'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import { Textarea } from '@/components/ui/textarea'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Card, CardContent } from '@/components/ui/card'
import {
  Lock,
  Loader2,
  DollarSign,
  Calendar,
  User,
  AlertCircle,
  Info
} from 'lucide-react'
import { cn } from '@/lib/utils'

// ============================================
// Types
// ============================================

interface EscrowCreateDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  sellerId?: string
  sellerName?: string
  agentId?: string
  onCreate: (data: {
    sellerId: string
    amount: number
    chain: string
    tokenSymbol?: string
    duration?: number
    agentId?: string
  }) => Promise<{ success: boolean; error?: string }>
  availableChains?: string[]
}

// ============================================
// Chain Configuration
// ============================================

const CHAIN_CONFIG = {
  ETHEREUM: { name: 'Ethereum', symbol: 'ETH', fee: '~$5-20' },
  POLYGON: { name: 'Polygon', symbol: 'MATIC', fee: '~$0.01-0.1' },
  ARBITRUM: { name: 'Arbitrum', symbol: 'ETH', fee: '~$0.1-0.5' },
  TRON: { name: 'Tron', symbol: 'TRX', fee: '~$1-2' },
  TON: { name: 'TON', symbol: 'TON', fee: '~$0.01-0.1' },
  SOLANA: { name: 'Solana', symbol: 'SOL', fee: '~$0.01-0.1' },
}

// ============================================
// Component
// ============================================

export function EscrowCreateDialog({
  open,
  onOpenChange,
  sellerId,
  sellerName,
  agentId,
  onCreate,
  availableChains = ['ETHEREUM', 'POLYGON', 'ARBITRUM', 'TRON', 'TON', 'SOLANA'],
}: EscrowCreateDialogProps) {
  const [amount, setAmount] = useState('')
  const [chain, setChain] = useState('ETHEREUM')
  const [tokenSymbol, setTokenSymbol] = useState('USDT')
  const [duration, setDuration] = useState('7')
  const [notes, setNotes] = useState('')
  const [isCreating, setIsCreating] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // Reset form when dialog opens
  const handleOpenChange = (open: boolean) => {
    if (!open) {
      setAmount('')
      setChain('ETHEREUM')
      setTokenSymbol('USDT')
      setDuration('7')
      setNotes('')
      setError(null)
    }
    onOpenChange(open)
  }

  // Handle create
  const handleCreate = async () => {
    if (!sellerId) {
      setError('Seller not specified')
      return
    }

    const numAmount = parseFloat(amount)
    if (isNaN(numAmount) || numAmount <= 0) {
      setError('Please enter a valid amount')
      return
    }

    setError(null)
    setIsCreating(true)

    try {
      const result = await onCreate({
        sellerId,
        amount: numAmount,
        chain,
        tokenSymbol,
        duration: parseInt(duration),
        agentId,
      })

      if (result.success) {
        handleOpenChange(false)
      } else {
        setError(result.error || 'Failed to create escrow')
      }
    } catch (err) {
      setError('An unexpected error occurred')
    } finally {
      setIsCreating(false)
    }
  }

  const selectedChain = CHAIN_CONFIG[chain as keyof typeof CHAIN_CONFIG]

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="bg-slate-900 border-slate-700 text-white max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-xl">
            <Lock className="h-5 w-5 text-purple-400" />
            Create Escrow
          </DialogTitle>
          <DialogDescription className="text-slate-400">
            Create a secure escrow for this agent service
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-5 py-4">
          {/* Seller Info */}
          {sellerName && (
            <div className="p-3 rounded-lg bg-slate-800 border border-slate-700">
              <div className="flex items-center gap-2">
                <User className="h-4 w-4 text-slate-400" />
                <span className="text-sm text-slate-400">Seller:</span>
                <span className="text-white font-medium">{sellerName}</span>
              </div>
            </div>
          )}

          {/* Amount */}
          <div className="space-y-2">
            <Label className="text-white">Amount (USDT)</Label>
            <div className="relative">
              <DollarSign className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <Input
                type="number"
                placeholder="100.00"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="pl-9 bg-slate-800 border-slate-600 text-white text-lg"
                step="0.01"
                min="0"
              />
            </div>
            <p className="text-xs text-slate-500">Enter the amount to escrow in USDT</p>
          </div>

          {/* Chain Selection */}
          <div className="space-y-2">
            <Label className="text-white">Blockchain</Label>
            <Select value={chain} onValueChange={setChain}>
              <SelectTrigger className="bg-slate-800 border-slate-600 text-white">
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="bg-slate-800 border-slate-700">
                {availableChains.map((c) => {
                  const config = CHAIN_CONFIG[c as keyof typeof CHAIN_CONFIG]
                  return (
                    <SelectItem key={c} value={c} className="text-white hover:bg-slate-700">
                      <div className="flex items-center justify-between w-full gap-4">
                        <span>{config?.name || c}</span>
                        <span className="text-xs text-slate-400">{config?.fee}</span>
                      </div>
                    </SelectItem>
                  )
                })}
              </SelectContent>
            </Select>
          </div>

          {/* Duration */}
          <div className="space-y-2">
            <Label className="text-white flex items-center gap-2">
              <Calendar className="h-4 w-4 text-slate-400" />
              Escrow Duration
            </Label>
            <Select value={duration} onValueChange={setDuration}>
              <SelectTrigger className="bg-slate-800 border-slate-600 text-white">
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="bg-slate-800 border-slate-700">
                <SelectItem value="1" className="text-white">1 day</SelectItem>
                <SelectItem value="3" className="text-white">3 days</SelectItem>
                <SelectItem value="7" className="text-white">7 days</SelectItem>
                <SelectItem value="14" className="text-white">14 days</SelectItem>
                <SelectItem value="30" className="text-white">30 days</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {/* Notes */}
          <div className="space-y-2">
            <Label className="text-white">Notes (Optional)</Label>
            <Textarea
              placeholder="Any specific instructions..."
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="bg-slate-800 border-slate-600 text-white min-h-[60px]"
            />
          </div>

          {/* Fee Estimate */}
          {selectedChain && (
            <Card className="bg-slate-800/50 border-slate-700">
              <CardContent className="p-3">
                <div className="flex items-start gap-2">
                  <Info className="h-4 w-4 text-blue-400 mt-0.5" />
                  <div className="text-xs text-slate-400">
                    <p>Estimated gas fee: <span className="text-white">{selectedChain.fee}</span></p>
                    <p className="mt-1">Escrow funds are released after you confirm service completion</p>
                  </div>
                </div>
              </CardContent>
            </Card>
          )}

          {/* Error */}
          {error && (
            <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/30 flex items-center gap-2">
              <AlertCircle className="h-4 w-4 text-red-400" />
              <p className="text-sm text-red-400">{error}</p>
            </div>
          )}
        </div>

        <DialogFooter>
          <Button
            variant="outline"
            onClick={() => handleOpenChange(false)}
            className="border-slate-600 text-slate-300"
          >
            Cancel
          </Button>
          <Button
            onClick={handleCreate}
            disabled={!amount || isCreating}
            className="bg-gradient-to-r from-purple-500 to-pink-500 hover:from-purple-600 hover:to-pink-600"
          >
            {isCreating ? (
              <>
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                Creating...
              </>
            ) : (
              <>
                <Lock className="h-4 w-4 mr-2" />
                Create Escrow
              </>
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
