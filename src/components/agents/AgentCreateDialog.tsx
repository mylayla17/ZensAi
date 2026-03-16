/**
 * Agent Create Dialog Component
 * 
 * Dialog for creating new AI agents with type selection,
 * chain configuration, and skill assignment.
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
import { Textarea } from '@/components/ui/textarea'
import { Badge } from '@/components/ui/badge'
import { Checkbox } from '@/components/ui/checkbox'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Card, CardContent } from '@/components/ui/card'
import { 
  Bot, 
  Wallet, 
  TrendingUp, 
  Rocket, 
  Coins,
  Sparkles,
  Loader2
} from 'lucide-react'
import { cn } from '@/lib/utils'

// ============================================
// Types
// ============================================

interface AgentCreateDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  onCreate: (data: AgentCreateData) => Promise<void>
  availableChains: string[]
}

interface AgentCreateData {
  name: string
  type: string
  description: string
  chains: string[]
  skills: string[]
}

// ============================================
// Agent Type Configuration
// ============================================

const AGENT_TYPES = {
  agent_wallets: {
    name: 'Wallet Agent',
    icon: Wallet,
    description: 'Multi-chain wallet management, transactions, and balance tracking',
    color: 'from-blue-500 to-cyan-500',
    chains: ['ETHEREUM', 'POLYGON', 'ARBITRUM', 'TRON', 'TON', 'SOLANA', 'BITCOIN'],
    skills: ['check_balance', 'send_transaction', 'generate_address', 'sign_message', 'get_history'],
  },
  lending_bots: {
    name: 'Lending Bot',
    icon: TrendingUp,
    description: 'Automated lending with risk management and yield optimization',
    color: 'from-green-500 to-emerald-500',
    chains: ['ETHEREUM', 'POLYGON', 'ARBITRUM'],
    skills: ['check_rates', 'deposit', 'withdraw', 'rebalance', 'check_health'],
  },
  autonomous_defi_agents: {
    name: 'DeFi Agent',
    icon: Rocket,
    description: 'DeFi protocol interactions: swaps, liquidity, yield farming',
    color: 'from-purple-500 to-pink-500',
    chains: ['ETHEREUM', 'POLYGON', 'ARBITRUM', 'SOLANA'],
    skills: ['swap', 'add_liquidity', 'remove_liquidity', 'stake', 'find_yield'],
  },
  tipping_bots: {
    name: 'Tipping Bot',
    icon: Coins,
    description: 'Social tipping for Telegram, Discord, and other platforms',
    color: 'from-orange-500 to-red-500',
    chains: ['TRON', 'ETHEREUM', 'POLYGON', 'TON'],
    skills: ['tip_single', 'tip_multi', 'create_qr', 'set_alias', 'get_tips'],
  },
}

// ============================================
// Component
// ============================================

export function AgentCreateDialog({
  open,
  onOpenChange,
  onCreate,
  availableChains,
}: AgentCreateDialogProps) {
  const [name, setName] = useState('')
  const [type, setType] = useState<string>('')
  const [description, setDescription] = useState('')
  const [selectedChains, setSelectedChains] = useState<string[]>([])
  const [selectedSkills, setSelectedSkills] = useState<string[]>([])
  const [isCreating, setIsCreating] = useState(false)

  const selectedType = type ? AGENT_TYPES[type as keyof typeof AGENT_TYPES] : null

  // Reset form when dialog opens
  const handleOpenChange = (open: boolean) => {
    if (!open) {
      setName('')
      setType('')
      setDescription('')
      setSelectedChains([])
      setSelectedSkills([])
    }
    onOpenChange(open)
  }

  // Handle type selection
  const handleTypeChange = (newType: string) => {
    setType(newType)
    const typeConfig = AGENT_TYPES[newType as keyof typeof AGENT_TYPES]
    if (typeConfig) {
      setSelectedChains(typeConfig.chains)
      setSelectedSkills(typeConfig.skills)
      if (!description) {
        setDescription(typeConfig.description)
      }
    }
  }

  // Toggle chain selection
  const toggleChain = (chain: string) => {
    setSelectedChains(prev =>
      prev.includes(chain)
        ? prev.filter(c => c !== chain)
        : [...prev, chain]
    )
  }

  // Toggle skill selection
  const toggleSkill = (skill: string) => {
    setSelectedSkills(prev =>
      prev.includes(skill)
        ? prev.filter(s => s !== skill)
        : [...prev, skill]
    )
  }

  // Handle create
  const handleCreate = async () => {
    if (!name || !type || selectedChains.length === 0) return

    setIsCreating(true)
    try {
      await onCreate({
        name,
        type,
        description,
        chains: selectedChains,
        skills: selectedSkills,
      })
      handleOpenChange(false)
    } finally {
      setIsCreating(false)
    }
  }

  const isValid = name.trim() && type && selectedChains.length > 0

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="bg-slate-900 border-slate-700 text-white max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-xl">
            <Bot className="h-6 w-6 text-purple-400" />
            Create New Agent
          </DialogTitle>
          <DialogDescription className="text-slate-400">
            Configure your AI agent for autonomous operations
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-6 py-4">
          {/* Agent Type Selection */}
          <div className="space-y-3">
            <Label className="text-white">Agent Type</Label>
            <div className="grid grid-cols-2 gap-3">
              {Object.entries(AGENT_TYPES).map(([key, config]) => {
                const Icon = config.icon
                const isSelected = type === key
                return (
                  <Card
                    key={key}
                    className={cn(
                      'cursor-pointer transition-all border-2',
                      isSelected
                        ? 'border-purple-500 bg-purple-500/10'
                        : 'border-slate-700 bg-slate-800/50 hover:border-slate-600'
                    )}
                    onClick={() => handleTypeChange(key)}
                  >
                    <CardContent className="p-4">
                      <div className="flex items-center gap-3">
                        <div className={cn(
                          'w-10 h-10 rounded-lg flex items-center justify-center bg-gradient-to-br',
                          config.color
                        )}>
                          <Icon className="h-5 w-5 text-white" />
                        </div>
                        <div>
                          <p className="font-medium text-white">{config.name}</p>
                          <p className="text-xs text-slate-400 line-clamp-1">
                            {config.description}
                          </p>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                )
              })}
            </div>
          </div>

          {/* Agent Name */}
          <div className="space-y-2">
            <Label htmlFor="name" className="text-white">Agent Name</Label>
            <Input
              id="name"
              placeholder="My DeFi Agent"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="bg-slate-800 border-slate-600 text-white"
            />
          </div>

          {/* Description */}
          <div className="space-y-2">
            <Label htmlFor="description" className="text-white">Description</Label>
            <Textarea
              id="description"
              placeholder="Describe what this agent does..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="bg-slate-800 border-slate-600 text-white min-h-[80px]"
            />
          </div>

          {/* Chain Selection */}
          <div className="space-y-3">
            <Label className="text-white">Supported Chains</Label>
            <div className="flex flex-wrap gap-2">
              {availableChains.map((chain) => (
                <Badge
                  key={chain}
                  variant={selectedChains.includes(chain) ? 'default' : 'outline'}
                  className={cn(
                    'cursor-pointer px-3 py-1.5 transition-colors',
                    selectedChains.includes(chain)
                      ? 'bg-purple-500 text-white hover:bg-purple-600'
                      : 'border-slate-600 text-slate-400 hover:bg-slate-800'
                  )}
                  onClick={() => toggleChain(chain)}
                >
                  {chain}
                </Badge>
              ))}
            </div>
          </div>

          {/* Skills Selection */}
          {selectedType && (
            <div className="space-y-3">
              <Label className="text-white flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-purple-400" />
                Agent Skills
              </Label>
              <div className="flex flex-wrap gap-2">
                {selectedType.skills.map((skill) => (
                  <Badge
                    key={skill}
                    variant={selectedSkills.includes(skill) ? 'default' : 'outline'}
                    className={cn(
                      'cursor-pointer px-3 py-1.5 transition-colors',
                      selectedSkills.includes(skill)
                        ? 'bg-green-500 text-white hover:bg-green-600'
                        : 'border-slate-600 text-slate-400 hover:bg-slate-800'
                    )}
                    onClick={() => toggleSkill(skill)}
                  >
                    {skill.replace(/_/g, ' ')}
                  </Badge>
                ))}
              </div>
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
            disabled={!isValid || isCreating}
            className="bg-gradient-to-r from-purple-500 to-pink-500 hover:from-purple-600 hover:to-pink-600"
          >
            {isCreating ? (
              <>
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                Creating...
              </>
            ) : (
              <>
                <Bot className="h-4 w-4 mr-2" />
                Create Agent
              </>
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
