/**
 * Agent Card Component
 * 
 * Displays agent information with status, controls, and quick actions.
 */

'use client'

import { useState } from 'react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  Bot, 
  Play, 
  Square, 
  RotateCw, 
  MoreVertical,
  Wallet,
  Activity,
  Clock,
  Trash2,
  Edit,
  Globe,
  Sparkles,
  Loader2,
  CheckCircle,
  AlertCircle,
  PauseCircle,
  TrendingUp
} from 'lucide-react'
import { cn } from '@/lib/utils'

// ============================================
// Types
// ============================================

interface AgentCardProps {
  agent: {
    id: string
    name: string
    type: string
    status: string
    description?: string
    chains?: string[]
    skills?: string[]
    tasksCompleted?: number
    reputation?: number
    createdAt?: string | Date
    isListed?: boolean
  }
  onStart?: (id: string) => Promise<void>
  onStop?: (id: string) => Promise<void>
  onRestart?: (id: string) => Promise<void>
  onEdit?: (id: string) => void
  onDelete?: (id: string) => Promise<void>
  onPublish?: (id: string) => void
  onSelect?: (id: string) => void
  isSelected?: boolean
}

// ============================================
// Status Configuration
// ============================================

const STATUS_CONFIG = {
  IDLE: {
    label: 'Idle',
    color: 'bg-slate-500',
    textColor: 'text-slate-400',
    icon: PauseCircle,
  },
  ACTIVE: {
    label: 'Active',
    color: 'bg-green-500',
    textColor: 'text-green-400',
    icon: CheckCircle,
  },
  BUSY: {
    label: 'Busy',
    color: 'bg-blue-500',
    textColor: 'text-blue-400',
    icon: Activity,
  },
  STOPPED: {
    label: 'Stopped',
    color: 'bg-orange-500',
    textColor: 'text-orange-400',
    icon: Square,
  },
  ERROR: {
    label: 'Error',
    color: 'bg-red-500',
    textColor: 'text-red-400',
    icon: AlertCircle,
  },
}

const TYPE_CONFIG: Record<string, { color: string; icon: typeof Bot }> = {
  AGENT_WALLETS: { color: 'from-blue-500 to-cyan-500', icon: Wallet },
  LENDING_BOTS: { color: 'from-green-500 to-emerald-500', icon: TrendingUp },
  AUTONOMOUS_DEFI_AGENTS: { color: 'from-purple-500 to-pink-500', icon: Bot },
  TIPPING_BOTS: { color: 'from-orange-500 to-red-500', icon: Activity },
}

// ============================================
// Component
// ============================================

export function AgentCard({
  agent,
  onStart,
  onStop,
  onRestart,
  onEdit,
  onDelete,
  onPublish,
  onSelect,
  isSelected,
}: AgentCardProps) {
  const [isActionLoading, setIsActionLoading] = useState(false)
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false)
  const [currentAction, setCurrentAction] = useState<string | null>(null)

  const status = STATUS_CONFIG[agent.status as keyof typeof STATUS_CONFIG] || STATUS_CONFIG.IDLE
  const typeConfig = TYPE_CONFIG[agent.type as keyof typeof TYPE_CONFIG] || TYPE_CONFIG.AGENT_WALLETS
  const StatusIcon = status.icon
  const TypeIcon = typeConfig.icon

  const handleAction = async (action: () => Promise<void>, actionName: string) => {
    setIsActionLoading(true)
    setCurrentAction(actionName)
    try {
      await action()
    } finally {
      setIsActionLoading(false)
      setCurrentAction(null)
    }
  }

  const canStart = agent.status === 'IDLE' || agent.status === 'STOPPED' || agent.status === 'ERROR'
  const canStop = agent.status === 'ACTIVE' || agent.status === 'BUSY' || agent.status === 'IDLE'

  return (
    <>
      <Card 
        className={cn(
          'bg-slate-800/50 border-slate-700 transition-all cursor-pointer hover:border-slate-600',
          isSelected && 'border-purple-500 ring-1 ring-purple-500/30'
        )}
        onClick={() => onSelect?.(agent.id)}
      >
        <CardHeader className="pb-3">
          <div className="flex items-start justify-between">
            <div className="flex items-center gap-3">
              <div className={cn(
                'w-10 h-10 rounded-lg flex items-center justify-center bg-gradient-to-br',
                typeConfig.color
              )}>
                <TypeIcon className="h-5 w-5 text-white" />
              </div>
              <div>
                <CardTitle className="text-white text-base flex items-center gap-2">
                  {agent.name}
                  {agent.isListed && (
                    <Badge variant="outline" className="text-xs border-green-500/50 text-green-400">
                      Listed
                    </Badge>
                  )}
                </CardTitle>
                <div className="flex items-center gap-2 mt-1">
                  <Badge 
                    variant="outline" 
                    className={cn('text-xs', status.textColor, 'border-current')}
                  >
                    <StatusIcon className="h-3 w-3 mr-1" />
                    {status.label}
                  </Badge>
                </div>
              </div>
            </div>

            {/* Actions Menu */}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button 
                  variant="ghost" 
                  size="sm" 
                  className="h-8 w-8 p-0 text-slate-400"
                  onClick={(e) => e.stopPropagation()}
                >
                  <MoreVertical className="h-4 w-4" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="bg-slate-800 border-slate-700">
                {canStart && onStart && (
                  <DropdownMenuItem 
                    onClick={(e) => { e.stopPropagation(); handleAction(() => onStart(agent.id), 'start'); }}
                    disabled={isActionLoading}
                    className="text-green-400 focus:bg-slate-700"
                  >
                    {currentAction === 'start' ? (
                      <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                    ) : (
                      <Play className="h-4 w-4 mr-2" />
                    )}
                    Start
                  </DropdownMenuItem>
                )}
                {canStop && onStop && (
                  <DropdownMenuItem 
                    onClick={(e) => { e.stopPropagation(); handleAction(() => onStop(agent.id), 'stop'); }}
                    disabled={isActionLoading}
                    className="text-orange-400 focus:bg-slate-700"
                  >
                    {currentAction === 'stop' ? (
                      <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                    ) : (
                      <Square className="h-4 w-4 mr-2" />
                    )}
                    Stop
                  </DropdownMenuItem>
                )}
                {onRestart && (
                  <DropdownMenuItem 
                    onClick={(e) => { e.stopPropagation(); handleAction(() => onRestart(agent.id), 'restart'); }}
                    disabled={isActionLoading}
                    className="text-blue-400 focus:bg-slate-700"
                  >
                    {currentAction === 'restart' ? (
                      <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                    ) : (
                      <RotateCw className="h-4 w-4 mr-2" />
                    )}
                    Restart
                  </DropdownMenuItem>
                )}
                <DropdownMenuSeparator className="bg-slate-700" />
                {onEdit && (
                  <DropdownMenuItem 
                    onClick={(e) => { e.stopPropagation(); onEdit(agent.id); }}
                    className="text-slate-300 focus:bg-slate-700"
                  >
                    <Edit className="h-4 w-4 mr-2" />
                    Edit
                  </DropdownMenuItem>
                )}
                {onPublish && !agent.isListed && (
                  <DropdownMenuItem 
                    onClick={(e) => { e.stopPropagation(); onPublish(agent.id); }}
                    className="text-purple-400 focus:bg-slate-700"
                  >
                    <Globe className="h-4 w-4 mr-2" />
                    Publish to Marketplace
                  </DropdownMenuItem>
                )}
                {onDelete && (
                  <DropdownMenuItem 
                    onClick={(e) => { e.stopPropagation(); setShowDeleteConfirm(true); }}
                    className="text-red-400 focus:bg-slate-700"
                  >
                    <Trash2 className="h-4 w-4 mr-2" />
                    Delete
                  </DropdownMenuItem>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </CardHeader>

        <CardContent className="space-y-3">
          {/* Description */}
          {agent.description && (
            <p className="text-sm text-slate-400 line-clamp-2">{agent.description}</p>
          )}

          {/* Chains */}
          {agent.chains && agent.chains.length > 0 && (
            <div className="flex flex-wrap gap-1">
              {agent.chains.slice(0, 4).map((chain) => (
                <Badge key={chain} variant="outline" className="text-xs border-slate-600 text-slate-400">
                  {chain}
                </Badge>
              ))}
              {agent.chains.length > 4 && (
                <Badge variant="outline" className="text-xs border-slate-600 text-slate-400">
                  +{agent.chains.length - 4}
                </Badge>
              )}
            </div>
          )}

          {/* Stats */}
          <div className="flex items-center gap-4 text-xs text-slate-500">
            <div className="flex items-center gap-1">
              <Activity className="h-3 w-3" />
              {agent.tasksCompleted || 0} tasks
            </div>
            <div className="flex items-center gap-1">
              <Sparkles className="h-3 w-3" />
              {agent.reputation?.toFixed(1) || '5.0'} rep
            </div>
            {agent.createdAt && (
              <div className="flex items-center gap-1">
                <Clock className="h-3 w-3" />
                {new Date(agent.createdAt).toLocaleDateString()}
              </div>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Delete Confirmation Dialog */}
      <Dialog open={showDeleteConfirm} onOpenChange={setShowDeleteConfirm}>
        <DialogContent className="bg-slate-900 border-slate-700 text-white">
          <DialogHeader>
            <DialogTitle>Delete Agent?</DialogTitle>
            <DialogDescription className="text-slate-400">
              Are you sure you want to delete "{agent.name}"? This action cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button 
              variant="outline" 
              onClick={() => setShowDeleteConfirm(false)}
              className="border-slate-600 text-slate-300"
            >
              Cancel
            </Button>
            <Button 
              variant="destructive"
              onClick={async () => {
                await onDelete?.(agent.id)
                setShowDeleteConfirm(false)
              }}
              className="bg-red-600 hover:bg-red-700"
            >
              Delete
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
