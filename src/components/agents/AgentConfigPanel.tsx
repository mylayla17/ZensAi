/**
 * Agent Configuration Panel Component
 * 
 * Panel for configuring agent settings including:
 * - Multi-wallet assignment (Many-to-Many)
 * - Auto-restart configuration
 * - Chain selection
 * - Advanced settings
 */

'use client'

import { useState, useEffect } from 'react'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import { Switch } from '@/components/ui/switch'
import { Slider } from '@/components/ui/slider'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Separator } from '@/components/ui/separator'
import { Checkbox } from '@/components/ui/checkbox'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  Settings,
  Wallet,
  RefreshCw,
  Shield,
  Zap,
  Clock,
  AlertTriangle,
  Plus,
  Trash2,
  CheckCircle,
  Loader2,
  Link,
  Unlink
} from 'lucide-react'
import { cn } from '@/lib/utils'

// ============================================
// Types
// ============================================

interface WalletInfo {
  id: string
  chain: string
  address: string
  nativeBalance: number
  usdtBalance: number
}

interface AgentConfig {
  autoRestart: boolean
  maxRetries: number
  retryDelay: number // seconds
  timeout: number // seconds
  priority: 'low' | 'normal' | 'high'
  notifications: boolean
  linkedWallets: string[] // wallet IDs
}

interface AgentConfigPanelProps {
  agentId: string
  agentName: string
  agentType: string
  agentStatus: string
  availableWallets: WalletInfo[]
  currentConfig: AgentConfig
  onUpdateConfig: (config: AgentConfig) => Promise<void>
  onStart?: () => Promise<void>
  onStop?: () => Promise<void>
  onRestart?: () => Promise<void>
  isLoading?: boolean
}

// ============================================
// Default Config
// ============================================

const DEFAULT_CONFIG: AgentConfig = {
  autoRestart: true,
  maxRetries: 3,
  retryDelay: 5,
  timeout: 60,
  priority: 'normal',
  notifications: true,
  linkedWallets: [],
}

// ============================================
// Component
// ============================================

export function AgentConfigPanel({
  agentId,
  agentName,
  agentType,
  agentStatus,
  availableWallets,
  currentConfig,
  onUpdateConfig,
  onStart,
  onStop,
  onRestart,
  isLoading = false,
}: AgentConfigPanelProps) {
  const [config, setConfig] = useState<AgentConfig>(currentConfig || DEFAULT_CONFIG)
  const [isSaving, setIsSaving] = useState(false)
  const [hasChanges, setHasChanges] = useState(false)
  const [showWalletDialog, setShowWalletDialog] = useState(false)

  // Track changes
  useEffect(() => {
    const changed = JSON.stringify(config) !== JSON.stringify(currentConfig || DEFAULT_CONFIG)
    setHasChanges(changed)
  }, [config, currentConfig])

  // Update local config when prop changes
  useEffect(() => {
    if (currentConfig) {
      setConfig(currentConfig)
    }
  }, [currentConfig])

  // Save config
  const handleSave = async () => {
    setIsSaving(true)
    try {
      await onUpdateConfig(config)
      setHasChanges(false)
    } finally {
      setIsSaving(false)
    }
  }

  // Toggle wallet link
  const toggleWalletLink = (walletId: string) => {
    setConfig(prev => ({
      ...prev,
      linkedWallets: prev.linkedWallets.includes(walletId)
        ? prev.linkedWallets.filter(id => id !== walletId)
        : [...prev.linkedWallets, walletId]
    }))
  }

  // Get linked wallets info
  const linkedWalletsInfo = availableWallets.filter(w => config.linkedWallets.includes(w.id))

  // Agent status indicator
  const statusColor = {
    IDLE: 'bg-slate-500',
    ACTIVE: 'bg-green-500',
    BUSY: 'bg-blue-500',
    STOPPED: 'bg-orange-500',
    ERROR: 'bg-red-500',
  }[agentStatus] || 'bg-slate-500'

  return (
    <Card className="bg-slate-900 border-slate-700">
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between">
          <div>
            <CardTitle className="text-white text-lg flex items-center gap-2">
              <Settings className="h-5 w-5 text-purple-400" />
              Agent Configuration
            </CardTitle>
            <CardDescription className="text-slate-400 mt-1">
              Configure wallets, auto-restart, and execution settings
            </CardDescription>
          </div>
          <div className="flex items-center gap-2">
            <div className={cn('w-2 h-2 rounded-full', statusColor)} />
            <span className="text-sm text-slate-400">{agentStatus}</span>
          </div>
        </div>
      </CardHeader>

      <CardContent className="space-y-6">
        {/* Agent Controls */}
        <div className="flex items-center gap-2">
          {onStart && (agentStatus === 'IDLE' || agentStatus === 'STOPPED' || agentStatus === 'ERROR') && (
            <Button
              size="sm"
              onClick={onStart}
              disabled={isLoading}
              className="bg-green-500 hover:bg-green-600"
            >
              {isLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Zap className="h-4 w-4" />}
            </Button>
          )}
          {onStop && (agentStatus === 'ACTIVE' || agentStatus === 'BUSY') && (
            <Button
              size="sm"
              variant="outline"
              onClick={onStop}
              disabled={isLoading}
              className="border-orange-500 text-orange-400 hover:bg-orange-500/10"
            >
              {isLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Shield className="h-4 w-4" />}
            </Button>
          )}
          {onRestart && (
            <Button
              size="sm"
              variant="outline"
              onClick={onRestart}
              disabled={isLoading}
              className="border-blue-500 text-blue-400 hover:bg-blue-500/10"
            >
              {isLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
            </Button>
          )}
        </div>

        <Separator className="bg-slate-700" />

        {/* Linked Wallets Section */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <Label className="text-white flex items-center gap-2">
              <Wallet className="h-4 w-4 text-blue-400" />
              Linked Wallets
            </Label>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setShowWalletDialog(true)}
              className="border-slate-600 text-slate-300"
            >
              <Plus className="h-4 w-4 mr-1" />
              Manage
            </Button>
          </div>

          {linkedWalletsInfo.length > 0 ? (
            <div className="space-y-2">
              {linkedWalletsInfo.map((wallet) => (
                <div
                  key={wallet.id}
                  className="flex items-center justify-between p-3 rounded-lg bg-slate-800 border border-slate-700"
                >
                  <div className="flex items-center gap-3">
                    <div className="w-8 h-8 rounded-full bg-blue-500/20 flex items-center justify-center">
                      <Wallet className="h-4 w-4 text-blue-400" />
                    </div>
                    <div>
                      <p className="text-sm font-medium text-white">{wallet.chain}</p>
                      <p className="text-xs text-slate-400 font-mono">
                        {wallet.address.slice(0, 8)}...{wallet.address.slice(-6)}
                      </p>
                    </div>
                  </div>
                  <div className="text-right">
                    <p className="text-sm text-white">{wallet.usdtBalance.toFixed(2)} USDT</p>
                    <p className="text-xs text-slate-400">{wallet.nativeBalance.toFixed(4)} {wallet.chain}</p>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="text-center py-6 border border-dashed border-slate-700 rounded-lg">
              <Wallet className="h-8 w-8 text-slate-600 mx-auto mb-2" />
              <p className="text-sm text-slate-400">No wallets linked</p>
              <p className="text-xs text-slate-500">Link wallets for this agent to use</p>
            </div>
          )}
        </div>

        <Separator className="bg-slate-700" />

        {/* Auto-Restart Section */}
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <RefreshCw className="h-4 w-4 text-green-400" />
              <Label className="text-white">Auto-Restart on Error</Label>
            </div>
            <Switch
              checked={config.autoRestart}
              onCheckedChange={(checked) => setConfig(prev => ({ ...prev, autoRestart: checked }))}
            />
          </div>

          {config.autoRestart && (
            <div className="pl-6 space-y-4">
              {/* Max Retries */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <Label className="text-sm text-slate-400">Max Retries</Label>
                  <Badge variant="outline" className="border-slate-600 text-slate-300">
                    {config.maxRetries}
                  </Badge>
                </div>
                <Slider
                  value={[config.maxRetries]}
                  onValueChange={([value]) => setConfig(prev => ({ ...prev, maxRetries: value }))}
                  min={1}
                  max={10}
                  step={1}
                  className="w-full"
                />
              </div>

              {/* Retry Delay */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <Label className="text-sm text-slate-400">Retry Delay (seconds)</Label>
                  <Badge variant="outline" className="border-slate-600 text-slate-300">
                    {config.retryDelay}s
                  </Badge>
                </div>
                <Slider
                  value={[config.retryDelay]}
                  onValueChange={([value]) => setConfig(prev => ({ ...prev, retryDelay: value }))}
                  min={1}
                  max={60}
                  step={1}
                  className="w-full"
                />
              </div>
            </div>
          )}
        </div>

        <Separator className="bg-slate-700" />

        {/* Execution Settings */}
        <div className="space-y-4">
          <Label className="text-white flex items-center gap-2">
            <Clock className="h-4 w-4 text-orange-400" />
            Execution Settings
          </Label>

          {/* Timeout */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label className="text-sm text-slate-400">Task Timeout (seconds)</Label>
              <Badge variant="outline" className="border-slate-600 text-slate-300">
                {config.timeout}s
              </Badge>
            </div>
            <Slider
              value={[config.timeout]}
              onValueChange={([value]) => setConfig(prev => ({ ...prev, timeout: value }))}
              min={10}
              max={300}
              step={10}
              className="w-full"
            />
          </div>

          {/* Priority */}
          <div className="space-y-2">
            <Label className="text-sm text-slate-400">Execution Priority</Label>
            <Select
              value={config.priority}
              onValueChange={(value) => setConfig(prev => ({ ...prev, priority: value as any }))}
            >
              <SelectTrigger className="bg-slate-800 border-slate-600 text-white">
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="bg-slate-800 border-slate-700">
                <SelectItem value="low" className="text-slate-400">Low</SelectItem>
                <SelectItem value="normal" className="text-white">Normal</SelectItem>
                <SelectItem value="high" className="text-orange-400">High</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {/* Notifications */}
          <div className="flex items-center justify-between">
            <Label className="text-sm text-slate-400">Enable Notifications</Label>
            <Switch
              checked={config.notifications}
              onCheckedChange={(checked) => setConfig(prev => ({ ...prev, notifications: checked }))}
            />
          </div>
        </div>

        {/* Save Button */}
        {hasChanges && (
          <div className="pt-4">
            <Button
              onClick={handleSave}
              disabled={isSaving}
              className="w-full bg-gradient-to-r from-purple-500 to-pink-500 hover:from-purple-600 hover:to-pink-600"
            >
              {isSaving ? (
                <>
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  Saving...
                </>
              ) : (
                <>
                  <CheckCircle className="h-4 w-4 mr-2" />
                  Save Configuration
                </>
              )}
            </Button>
          </div>
        )}
      </CardContent>

      {/* Wallet Selection Dialog */}
      <Dialog open={showWalletDialog} onOpenChange={setShowWalletDialog}>
        <DialogContent className="bg-slate-900 border-slate-700 text-white max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Wallet className="h-5 w-5 text-blue-400" />
              Manage Linked Wallets
            </DialogTitle>
            <DialogDescription className="text-slate-400">
              Select wallets for this agent to use. One agent can use multiple wallets, and one wallet can be used by multiple agents.
            </DialogDescription>
          </DialogHeader>

          <ScrollArea className="max-h-[400px] py-4">
            <div className="space-y-2">
              {availableWallets.length > 0 ? (
                availableWallets.map((wallet) => {
                  const isLinked = config.linkedWallets.includes(wallet.id)
                  return (
                    <div
                      key={wallet.id}
                      onClick={() => toggleWalletLink(wallet.id)}
                      className={cn(
                        'flex items-center justify-between p-3 rounded-lg cursor-pointer transition-colors border',
                        isLinked
                          ? 'bg-blue-500/10 border-blue-500/30'
                          : 'bg-slate-800 border-slate-700 hover:border-slate-600'
                      )}
                    >
                      <div className="flex items-center gap-3">
                        <Checkbox
                          checked={isLinked}
                          onCheckedChange={() => toggleWalletLink(wallet.id)}
                          className="border-slate-500"
                        />
                        <div>
                          <p className="text-sm font-medium text-white">{wallet.chain}</p>
                          <p className="text-xs text-slate-400 font-mono">
                            {wallet.address.slice(0, 8)}...{wallet.address.slice(-6)}
                          </p>
                        </div>
                      </div>
                      <div className="text-right">
                        <p className="text-sm text-white">{wallet.usdtBalance.toFixed(2)} USDT</p>
                        <p className="text-xs text-slate-400">{wallet.nativeBalance.toFixed(4)}</p>
                      </div>
                    </div>
                  )
                })
              ) : (
                <div className="text-center py-8">
                  <Wallet className="h-10 w-10 text-slate-600 mx-auto mb-3" />
                  <p className="text-slate-400">No wallets available</p>
                  <p className="text-xs text-slate-500 mt-1">Create a wallet first to link it to this agent</p>
                </div>
              )}
            </div>
          </ScrollArea>

          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setShowWalletDialog(false)}
              className="border-slate-600 text-slate-300"
            >
              Done
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  )
}
