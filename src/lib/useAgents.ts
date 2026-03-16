'use client'

import { useState, useCallback, useEffect } from 'react'
import { Agent, AgentType, AGENT_TYPES, Chain } from './agentmesh'

// Valid agent type values
const VALID_AGENT_TYPES: readonly string[] = Object.values(AGENT_TYPES)

// Agent task
interface AgentTask {
  id: string
  agentId: string
  type: string
  status: 'pending' | 'running' | 'completed' | 'failed'
  result?: unknown
  error?: string
  createdAt: number
}

// Type guard to validate agent type
function isValidAgentType(type: string): type is AgentType {
  return VALID_AGENT_TYPES.includes(type)
}

// Use Agents Hook
export function useAgents() {
  const [agents, setAgents] = useState<Agent[]>([])
  const [tasks, setTasks] = useState<AgentTask[]>([])
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // Fetch agents
  const fetchAgents = useCallback(async () => {
    setIsLoading(true)
    setError(null)
    
    try {
      const response = await fetch('/api/agents')
      const data = await response.json()
      
      if (data.success) {
        // Transform agent data
        const agentList: Agent[] = data.agents.map((a: { type: string; skills?: string[] }) => {
          const agentType = isValidAgentType(a.type) ? a.type : 'agent_wallets'
          return {
            id: `agent-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
            name: getAgentName(agentType),
            type: agentType,
            status: 'idle' as const,
            chain: 'Multi' as const,
            reputation: 4.5 + Math.random() * 0.5,
            skills: a.skills || [],
          }
        })
        
        setAgents(agentList)
      }
    } catch (err) {
      setError('Failed to fetch agents')
    } finally {
      setIsLoading(false)
    }
  }, [])

  // Execute agent task
  const executeTask = useCallback(async (agentType: AgentType, task: string, context: Record<string, unknown> = {}) => {
    setIsLoading(true)
    setError(null)
    
    const taskId = `task-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
    
    // Add pending task
    const newTask: AgentTask = {
      id: taskId,
      agentId: agentType,
      type: task,
      status: 'pending',
      createdAt: Date.now()
    }
    setTasks(prev => [newTask, ...prev])
    
    try {
      const response = await fetch('/api/agents', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          agentType,
          task,
          context
        })
      })
      
      const data = await response.json()
      
      if (data.success) {
        // Update task status
        setTasks(prev => prev.map(t => 
          t.id === taskId 
            ? { ...t, status: 'completed', result: data.result }
            : t
        ))
        
        return data.result
      } else {
        throw new Error(data.error || 'Task failed')
      }
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Unknown error'
      
      // Update task status
      setTasks(prev => prev.map(t => 
        t.id === taskId 
          ? { ...t, status: 'failed', error: errorMessage }
          : t
      ))
      
      setError(errorMessage)
      return null
    } finally {
      setIsLoading(false)
    }
  }, [])

  // Get agent skill
  const getAgentSkill = useCallback(async (agentType: AgentType) => {
    try {
      const response = await fetch(`/api/agents?type=${agentType}`)
      const data = await response.json()
      
      if (data.success) {
        return data.agent.skill
      }
      return null
    } catch (err) {
      console.error('Failed to get agent skill:', err)
      return null
    }
  }, [])

  // Deploy agent from marketplace
  const deployAgent = useCallback(async (agentId: string, config: Record<string, unknown> = {}) => {
    setIsLoading(true)
    setError(null)
    
    try {
      const response = await fetch('/api/marketplace', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'deploy',
          agentId,
          userId: 'user-default',
          config
        })
      })
      
      const data = await response.json()
      
      if (data.success) {
        // Add deployed agent to list
        const newAgent: Agent = {
          id: data.deploymentId,
          name: `Deployed Agent ${agents.length + 1}`,
          type: 'autonomous_defi_agents',
          status: 'active',
          chain: 'Multi',
          reputation: 4.5
        }
        
        setAgents(prev => [...prev, newAgent])
        return newAgent
      } else {
        throw new Error(data.error || 'Deployment failed')
      }
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Unknown error'
      setError(errorMessage)
      return null
    } finally {
      setIsLoading(false)
    }
  }, [agents.length])

  // Load agents on mount
  useEffect(() => {
    fetchAgents()
  }, [fetchAgents])

  return {
    agents,
    tasks,
    isLoading,
    error,
    executeTask,
    getAgentSkill,
    deployAgent,
    fetchAgents
  }
}

// Helper to get agent name from type
function getAgentName(type: AgentType): string {
  const names: Record<AgentType, string> = {
    [AGENT_TYPES.WALLET]: 'Multi-Chain Wallet Agent',
    [AGENT_TYPES.LENDING]: 'Lending Bot Agent',
    [AGENT_TYPES.DEFI]: 'DeFi Agent',
    [AGENT_TYPES.TIPPING]: 'Tipping Bot Agent'
  }
  return names[type] || 'Unknown Agent'
}

// Get agent icon
export function getAgentIcon(type: AgentType): string {
  const icons: Record<AgentType, string> = {
    [AGENT_TYPES.WALLET]: '💳',
    [AGENT_TYPES.LENDING]: '📈',
    [AGENT_TYPES.DEFI]: '🤖',
    [AGENT_TYPES.TIPPING]: '💸'
  }
  return icons[type] || '🤖'
}

// Get agent description
export function getAgentDescription(type: AgentType): string {
  const descriptions: Record<AgentType, string> = {
    [AGENT_TYPES.WALLET]: 'Autonomous multi-chain wallet management with secure transaction handling.',
    [AGENT_TYPES.LENDING]: 'Automated lending operations with risk management and collateral optimization.',
    [AGENT_TYPES.DEFI]: 'DeFi protocol interactions including yield farming, liquidity provision, and arbitrage.',
    [AGENT_TYPES.TIPPING]: 'Social tipping integration for Telegram, Discord, and other platforms.'
  }
  return descriptions[type] || 'AI-powered agent for autonomous operations.'
}

// Get supported chains for agent type
export function getAgentChains(type: AgentType): Chain[] {
  const chains: Record<AgentType, Chain[]> = {
    [AGENT_TYPES.WALLET]: ['ethereum', 'polygon', 'arbitrum', 'tron', 'ton', 'solana', 'bitcoin'],
    [AGENT_TYPES.LENDING]: ['ethereum', 'polygon', 'arbitrum'],
    [AGENT_TYPES.DEFI]: ['ethereum', 'polygon', 'arbitrum', 'solana'],
    [AGENT_TYPES.TIPPING]: ['tron', 'ethereum', 'polygon', 'ton']
  }
  return chains[type] || ['ethereum']
}
