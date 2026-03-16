/**
 * Trac Network Connection Status Component
 * 
 * Displays real-time connection status to Trac Network
 */

'use client'

import { useEffect } from 'react'
import { useTrac } from '@/lib/store'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Wifi, WifiOff, RefreshCw, Users, Radio } from 'lucide-react'

export function TracStatus() {
  const { 
    tracConnected, 
    tracAddress, 
    tracPeerCount,
    tracChannels,
    connectTrac, 
    disconnectTrac 
  } = useTrac()

  // Auto-connect on mount
  useEffect(() => {
    if (!tracConnected) {
      connectTrac()
    }
  }, [])

  const handleToggle = () => {
    if (tracConnected) {
      disconnectTrac()
    } else {
      connectTrac()
    }
  }

  return (
    <Card className="bg-gradient-to-br from-slate-900 to-slate-800 border-slate-700">
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center justify-between text-white">
          <div className="flex items-center gap-2">
            <Radio className="h-5 w-5 text-blue-400" />
            Trac Network
          </div>
          <Badge 
            variant={tracConnected ? "default" : "secondary"}
            className={tracConnected 
              ? "bg-green-500/20 text-green-400 border-green-500/30" 
              : "bg-red-500/20 text-red-400 border-red-500/30"
            }
          >
            {tracConnected ? (
              <><Wifi className="h-3 w-3 mr-1" /> Connected</>
            ) : (
              <><WifiOff className="h-3 w-3 mr-1" /> Disconnected</>
            )}
          </Badge>
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {/* Connection Info */}
        <div className="grid grid-cols-2 gap-4">
          <div className="space-y-1">
            <p className="text-xs text-slate-400">Subnet</p>
            <p className="text-sm font-mono text-slate-200">agentmesh</p>
          </div>
          <div className="space-y-1">
            <p className="text-xs text-slate-400">Peers</p>
            <div className="flex items-center gap-1">
              <Users className="h-3 w-3 text-blue-400" />
              <p className="text-sm font-mono text-slate-200">{tracPeerCount}</p>
            </div>
          </div>
        </div>

        {/* Address */}
        {tracAddress && (
          <div className="space-y-1">
            <p className="text-xs text-slate-400">Address</p>
            <p className="text-xs font-mono text-slate-300 truncate">{tracAddress}</p>
          </div>
        )}

        {/* Channels */}
        <div className="space-y-1">
          <p className="text-xs text-slate-400">Active Channels</p>
          <div className="flex flex-wrap gap-1">
            {tracChannels.map((ch) => (
              <Badge key={ch} variant="outline" className="text-xs text-slate-300 border-slate-600">
                #{ch}
              </Badge>
            ))}
          </div>
        </div>

        {/* Actions */}
        <Button
          onClick={handleToggle}
          variant={tracConnected ? "destructive" : "default"}
          size="sm"
          className="w-full"
        >
          {tracConnected ? (
            <><WifiOff className="h-4 w-4 mr-2" /> Disconnect</>
          ) : (
            <><RefreshCw className="h-4 w-4 mr-2" /> Connect</>
          )}
        </Button>
      </CardContent>
    </Card>
  )
}
