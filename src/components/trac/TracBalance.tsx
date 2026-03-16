/**
 * Trac Network Balance Component
 * 
 * Displays TNK balance and deposit address
 */

'use client'

import { useEffect } from 'react'
import { useTrac } from '@/lib/store'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Wallet, RefreshCw, Copy, ExternalLink } from 'lucide-react'

export function TracBalance() {
  const { tracBalance, tracAddress, loadTracBalance } = useTrac()

  // Load balance on mount
  useEffect(() => {
    loadTracBalance()
  }, [loadTracBalance])

  const handleCopyAddress = () => {
    if (tracAddress) {
      navigator.clipboard.writeText(tracAddress)
    }
  }

  const formatBalance = (balance: number) => {
    return balance.toLocaleString('en-US', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 6,
    })
  }

  return (
    <Card className="bg-gradient-to-br from-purple-900/50 to-slate-900 border-purple-500/30">
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center justify-between text-white">
          <div className="flex items-center gap-2">
            <Wallet className="h-5 w-5 text-purple-400" />
            TNK Balance
          </div>
          <Button
            variant="ghost"
            size="sm"
            onClick={loadTracBalance}
            className="h-8 w-8 p-0 text-slate-400 hover:text-white"
          >
            <RefreshCw className="h-4 w-4" />
          </Button>
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {/* Balance Display */}
        <div className="text-center py-4">
          <p className="text-4xl font-bold text-white">
            {formatBalance(tracBalance)}
          </p>
          <Badge variant="outline" className="mt-2 border-purple-500/50 text-purple-300">
            TNK
          </Badge>
        </div>

        {/* Deposit Address */}
        {tracAddress && (
          <div className="space-y-2">
            <p className="text-xs text-slate-400">Deposit Address</p>
            <div className="flex items-center gap-2">
              <code className="flex-1 px-3 py-2 bg-slate-800 rounded text-xs text-slate-300 truncate">
                {tracAddress}
              </code>
              <Button
                variant="ghost"
                size="sm"
                onClick={handleCopyAddress}
                className="h-8 w-8 p-0 text-slate-400 hover:text-white"
              >
                <Copy className="h-4 w-4" />
              </Button>
            </div>
          </div>
        )}

        {/* Explorer Link */}
        {tracAddress && (
          <Button
            variant="outline"
            size="sm"
            className="w-full border-purple-500/30 text-purple-300 hover:bg-purple-500/10"
            onClick={() => {
              // Trac Network explorer link (if available)
              window.open(`https://explorer.trac.network/address/${tracAddress}`, '_blank')
            }}
          >
            <ExternalLink className="h-4 w-4 mr-2" />
            View on Explorer
          </Button>
        )}
      </CardContent>
    </Card>
  )
}
