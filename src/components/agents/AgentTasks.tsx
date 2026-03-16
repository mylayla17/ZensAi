/**
 * Agent Structured Tasks Component
 * 
 * Structured interface for executing agent skills
 * with parameter inputs and result display.
 */

'use client'

import { useState } from 'react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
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
import { ScrollArea } from '@/components/ui/scroll-area'
import { 
  Bot, 
  Play, 
  Loader2,
  CheckCircle,
  AlertCircle,
  Sparkles,
  History,
  ChevronDown,
  ChevronUp
} from 'lucide-react'
import { cn } from '@/lib/utils'

// ============================================
// Types
// ============================================

interface TaskResult {
  success: boolean
  data?: any
  error?: string
  duration: number
  timestamp: Date
}

interface SkillConfig {
  name: string
  description: string
  parameters: {
    name: string
    type: 'string' | 'number' | 'address' | 'select'
    label: string
    placeholder?: string
    required: boolean
    options?: string[]
  }[]
}

interface AgentTasksProps {
  agentId: string
  agentName: string
  agentType: string
  skills: string[]
  onExecuteSkill: (skill: string, params: Record<string, unknown>) => Promise<any>
  disabled?: boolean
}

// ============================================
// Skill Definitions per Agent Type
// ============================================

const SKILL_DEFINITIONS: Record<string, Record<string, SkillConfig>> = {
  agent_wallets: {
    check_balance: {
      name: 'Check Balance',
      description: 'Check wallet balance for a specific chain',
      parameters: [
        { name: 'chain', type: 'select', label: 'Chain', required: true, options: ['ETHEREUM', 'POLYGON', 'ARBITRUM', 'TRON', 'TON', 'SOLANA', 'BITCOIN'] },
        { name: 'address', type: 'address', label: 'Address', placeholder: '0x...', required: true },
      ],
    },
    send_transaction: {
      name: 'Send Transaction',
      description: 'Send USDT to an address',
      parameters: [
        { name: 'chain', type: 'select', label: 'Chain', required: true, options: ['ETHEREUM', 'POLYGON', 'ARBITRUM', 'TRON', 'TON'] },
        { name: 'to', type: 'address', label: 'Recipient Address', placeholder: '0x...', required: true },
        { name: 'amount', type: 'number', label: 'Amount (USDT)', placeholder: '10.00', required: true },
      ],
    },
    generate_address: {
      name: 'Generate Address',
      description: 'Generate a deposit address for a chain',
      parameters: [
        { name: 'chain', type: 'select', label: 'Chain', required: true, options: ['ETHEREUM', 'POLYGON', 'ARBITRUM', 'TRON', 'TON', 'SOLANA', 'BITCOIN'] },
      ],
    },
    sign_message: {
      name: 'Sign Message',
      description: 'Sign an arbitrary message',
      parameters: [
        { name: 'message', type: 'string', label: 'Message to Sign', placeholder: 'Hello AgentMesh!', required: true },
      ],
    },
    get_history: {
      name: 'Get History',
      description: 'Get transaction history',
      parameters: [
        { name: 'chain', type: 'select', label: 'Chain', required: true, options: ['ETHEREUM', 'POLYGON', 'ARBITRUM', 'TRON', 'TON', 'SOLANA', 'BITCOIN'] },
        { name: 'limit', type: 'number', label: 'Limit', placeholder: '10', required: false },
      ],
    },
  },
  lending_bots: {
    check_rates: {
      name: 'Check Rates',
      description: 'Check lending rates across protocols',
      parameters: [
        { name: 'chain', type: 'select', label: 'Chain', required: true, options: ['ETHEREUM', 'POLYGON', 'ARBITRUM'] },
        { name: 'asset', type: 'string', label: 'Asset', placeholder: 'USDT', required: true },
      ],
    },
    deposit: {
      name: 'Deposit',
      description: 'Deposit to lending pool',
      parameters: [
        { name: 'chain', type: 'select', label: 'Chain', required: true, options: ['ETHEREUM', 'POLYGON', 'ARBITRUM'] },
        { name: 'protocol', type: 'select', label: 'Protocol', required: true, options: ['Aave', 'Compound', 'Lido'] },
        { name: 'amount', type: 'number', label: 'Amount', placeholder: '1000', required: true },
      ],
    },
    withdraw: {
      name: 'Withdraw',
      description: 'Withdraw from lending pool',
      parameters: [
        { name: 'chain', type: 'select', label: 'Chain', required: true, options: ['ETHEREUM', 'POLYGON', 'ARBITRUM'] },
        { name: 'amount', type: 'number', label: 'Amount', placeholder: '1000', required: true },
      ],
    },
    check_health: {
      name: 'Check Health',
      description: 'Check position health factor',
      parameters: [],
    },
  },
  autonomous_defi_agents: {
    swap: {
      name: 'Swap',
      description: 'Execute a token swap',
      parameters: [
        { name: 'chain', type: 'select', label: 'Chain', required: true, options: ['ETHEREUM', 'POLYGON', 'ARBITRUM', 'SOLANA'] },
        { name: 'fromToken', type: 'string', label: 'From Token', placeholder: 'USDT', required: true },
        { name: 'toToken', type: 'string', label: 'To Token', placeholder: 'ETH', required: true },
        { name: 'amount', type: 'number', label: 'Amount', placeholder: '100', required: true },
      ],
    },
    add_liquidity: {
      name: 'Add Liquidity',
      description: 'Add liquidity to a pool',
      parameters: [
        { name: 'chain', type: 'select', label: 'Chain', required: true, options: ['ETHEREUM', 'POLYGON', 'ARBITRUM'] },
        { name: 'tokenA', type: 'string', label: 'Token A', placeholder: 'USDT', required: true },
        { name: 'tokenB', type: 'string', label: 'Token B', placeholder: 'ETH', required: true },
        { name: 'amountA', type: 'number', label: 'Amount A', placeholder: '1000', required: true },
      ],
    },
    find_yield: {
      name: 'Find Yield',
      description: 'Find best yield opportunities',
      parameters: [
        { name: 'chain', type: 'select', label: 'Chain', required: true, options: ['ETHEREUM', 'POLYGON', 'ARBITRUM', 'SOLANA'] },
        { name: 'asset', type: 'string', label: 'Asset', placeholder: 'USDT', required: true },
      ],
    },
  },
  tipping_bots: {
    tip_single: {
      name: 'Tip Single',
      description: 'Tip a single user',
      parameters: [
        { name: 'platform', type: 'select', label: 'Platform', required: true, options: ['Telegram', 'Discord', 'Twitter'] },
        { name: 'userId', type: 'string', label: 'User ID', placeholder: '@username', required: true },
        { name: 'amount', type: 'number', label: 'Amount (USDT)', placeholder: '5.00', required: true },
      ],
    },
    tip_multi: {
      name: 'Tip Multiple',
      description: 'Tip multiple users at once',
      parameters: [
        { name: 'platform', type: 'select', label: 'Platform', required: true, options: ['Telegram', 'Discord'] },
        { name: 'userIds', type: 'string', label: 'User IDs (comma-separated)', placeholder: '@user1,@user2,@user3', required: true },
        { name: 'amountEach', type: 'number', label: 'Amount Each (USDT)', placeholder: '1.00', required: true },
      ],
    },
    create_qr: {
      name: 'Create QR',
      description: 'Create a payment QR code',
      parameters: [
        { name: 'amount', type: 'number', label: 'Amount (USDT)', placeholder: '10.00', required: true },
        { name: 'label', type: 'string', label: 'Label', placeholder: 'Coffee tip', required: false },
      ],
    },
  },
}

// ============================================
// Component
// ============================================

export function AgentTasks({
  agentId,
  agentName,
  agentType,
  skills,
  onExecuteSkill,
  disabled = false,
}: AgentTasksProps) {
  const [selectedSkill, setSelectedSkill] = useState<string>('')
  const [params, setParams] = useState<Record<string, string>>({})
  const [isExecuting, setIsExecuting] = useState(false)
  const [result, setResult] = useState<TaskResult | null>(null)
  const [showHistory, setShowHistory] = useState(false)
  const [history, setHistory] = useState<TaskResult[]>([])

  // Get available skills for this agent type
  const availableSkills = SKILL_DEFINITIONS[agentType] || {}
  const skillConfig = selectedSkill ? availableSkills[selectedSkill] : null

  // Handle skill selection
  const handleSkillChange = (skill: string) => {
    setSelectedSkill(skill)
    setParams({})
    setResult(null)
  }

  // Handle parameter change
  const handleParamChange = (name: string, value: string) => {
    setParams(prev => ({ ...prev, [name]: value }))
  }

  // Execute skill
  const handleExecute = async () => {
    if (!selectedSkill || isExecuting) return

    setIsExecuting(true)
    const startTime = Date.now()

    try {
      const response = await onExecuteSkill(selectedSkill, params)
      
      const taskResult: TaskResult = {
        success: true,
        data: response,
        duration: Date.now() - startTime,
        timestamp: new Date(),
      }

      setResult(taskResult)
      setHistory(prev => [taskResult, ...prev].slice(0, 20))
    } catch (error) {
      const taskResult: TaskResult = {
        success: false,
        error: error instanceof Error ? error.message : 'Execution failed',
        duration: Date.now() - startTime,
        timestamp: new Date(),
      }

      setResult(taskResult)
      setHistory(prev => [taskResult, ...prev].slice(0, 20))
    } finally {
      setIsExecuting(false)
    }
  }

  // Check if can execute
  const canExecute = skillConfig?.parameters.every(
    p => !p.required || params[p.name]
  ) ?? false

  return (
    <Card className="bg-slate-900 border-slate-700">
      <CardHeader className="pb-3">
        <CardTitle className="text-white text-lg flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-green-400" />
            Structured Tasks
          </div>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setShowHistory(!showHistory)}
            className="text-slate-400 hover:text-white"
          >
            <History className="h-4 w-4 mr-1" />
            History ({history.length})
            {showHistory ? <ChevronUp className="h-4 w-4 ml-1" /> : <ChevronDown className="h-4 w-4 ml-1" />}
          </Button>
        </CardTitle>
      </CardHeader>

      <CardContent className="space-y-4">
        {/* History Panel */}
        {showHistory && history.length > 0 && (
          <ScrollArea className="h-32 rounded-lg bg-slate-800 p-2">
            <div className="space-y-2">
              {history.map((item, idx) => (
                <div 
                  key={idx}
                  className={cn(
                    'p-2 rounded text-xs',
                    item.success ? 'bg-green-500/10' : 'bg-red-500/10'
                  )}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-slate-300">
                      {item.timestamp.toLocaleTimeString()}
                    </span>
                    <Badge variant="outline" className="text-xs">
                      {item.duration}ms
                    </Badge>
                  </div>
                </div>
              ))}
            </div>
          </ScrollArea>
        )}

        {/* Skill Selector */}
        <div className="space-y-2">
          <Label className="text-white">Select Skill</Label>
          <Select value={selectedSkill} onValueChange={handleSkillChange}>
            <SelectTrigger className="bg-slate-800 border-slate-600 text-white">
              <SelectValue placeholder="Choose a skill to execute" />
            </SelectTrigger>
            <SelectContent className="bg-slate-800 border-slate-700">
              {skills.map((skill) => (
                <SelectItem 
                  key={skill} 
                  value={skill}
                  className="text-white hover:bg-slate-700"
                >
                  {availableSkills[skill]?.name || skill.replace(/_/g, ' ')}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {/* Skill Description */}
        {skillConfig && (
          <p className="text-sm text-slate-400">{skillConfig.description}</p>
        )}

        {/* Parameters */}
        {skillConfig?.parameters && skillConfig.parameters.length > 0 && (
          <div className="space-y-3">
            <Label className="text-white">Parameters</Label>
            {skillConfig.parameters.map((param) => (
              <div key={param.name} className="space-y-1">
                <Label className="text-sm text-slate-400">
                  {param.label}
                  {param.required && <span className="text-red-400 ml-1">*</span>}
                </Label>
                
                {param.type === 'select' && param.options ? (
                  <Select
                    value={params[param.name] || ''}
                    onValueChange={(v) => handleParamChange(param.name, v)}
                  >
                    <SelectTrigger className="bg-slate-800 border-slate-600 text-white">
                      <SelectValue placeholder={param.placeholder || 'Select...'} />
                    </SelectTrigger>
                    <SelectContent className="bg-slate-800 border-slate-700">
                      {param.options.map((opt) => (
                        <SelectItem key={opt} value={opt} className="text-white hover:bg-slate-700">
                          {opt}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                ) : param.type === 'address' ? (
                  <Input
                    placeholder={param.placeholder}
                    value={params[param.name] || ''}
                    onChange={(e) => handleParamChange(param.name, e.target.value)}
                    className="bg-slate-800 border-slate-600 text-white font-mono"
                  />
                ) : (
                  <Input
                    type={param.type === 'number' ? 'number' : 'text'}
                    placeholder={param.placeholder}
                    value={params[param.name] || ''}
                    onChange={(e) => handleParamChange(param.name, e.target.value)}
                    className="bg-slate-800 border-slate-600 text-white"
                  />
                )}
              </div>
            ))}
          </div>
        )}

        {/* Execute Button */}
        <Button
          onClick={handleExecute}
          disabled={disabled || isExecuting || !selectedSkill || !canExecute}
          className="w-full bg-gradient-to-r from-green-500 to-emerald-500 hover:from-green-600 hover:to-emerald-600"
        >
          {isExecuting ? (
            <>
              <Loader2 className="h-4 w-4 mr-2 animate-spin" />
              Executing...
            </>
          ) : (
            <>
              <Play className="h-4 w-4 mr-2" />
              Execute
            </>
          )}
        </Button>

        {/* Result */}
        {result && (
          <div className={cn(
            'rounded-lg p-4',
            result.success ? 'bg-green-500/10 border border-green-500/30' : 'bg-red-500/10 border border-red-500/30'
          )}>
            <div className="flex items-center gap-2 mb-2">
              {result.success ? (
                <CheckCircle className="h-4 w-4 text-green-400" />
              ) : (
                <AlertCircle className="h-4 w-4 text-red-400" />
              )}
              <span className={cn(
                'font-medium',
                result.success ? 'text-green-400' : 'text-red-400'
              )}>
                {result.success ? 'Success' : 'Error'}
              </span>
              <Badge variant="outline" className="ml-auto text-xs">
                {result.duration}ms
              </Badge>
            </div>
            
            <pre className="text-sm text-slate-300 whitespace-pre-wrap overflow-x-auto">
              {result.success 
                ? typeof result.data === 'string' 
                  ? result.data 
                  : JSON.stringify(result.data, null, 2)
                : result.error
              }
            </pre>
          </div>
        )}
      </CardContent>
    </Card>
  )
}
