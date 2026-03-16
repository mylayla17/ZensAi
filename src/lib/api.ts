// AgentMesh API Client
// Robust error handling and retry logic

const API_BASE = '/api'

// Types
export interface ApiResponse<T = unknown> {
  success: boolean
  data?: T
  error?: string
  message?: string
  timestamp?: number
}

export interface ApiError {
  message: string
  code: string
  status: number
  details?: Record<string, unknown>
}

// Custom error class
export class AgentMeshError extends Error {
  public code: string
  public status: number
  public details?: Record<string, unknown>

  constructor(message: string, code: string, status: number, details?: Record<string, unknown>) {
    super(message)
    this.name = 'AgentMeshError'
    this.code = code
    this.status = status
    this.details = details
  }
}

// Retry configuration
interface RetryConfig {
  maxRetries: number
  baseDelay: number
  maxDelay: number
}

const defaultRetryConfig: RetryConfig = {
  maxRetries: 3,
  baseDelay: 1000,
  maxDelay: 10000,
}

// Sleep utility
const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms))

// Calculate delay with exponential backoff
const calculateDelay = (attempt: number, config: RetryConfig): number => {
  const delay = config.baseDelay * Math.pow(2, attempt)
  return Math.min(delay, config.maxDelay)
}

// Base fetch with retry
async function fetchWithRetry<T>(
  url: string,
  options: RequestInit = {},
  retryConfig: RetryConfig = defaultRetryConfig
): Promise<T> {
  let lastError: Error | null = null

  for (let attempt = 0; attempt <= retryConfig.maxRetries; attempt++) {
    try {
      const response = await fetch(url, {
        ...options,
        headers: {
          'Content-Type': 'application/json',
          ...options.headers,
        },
      })

      const data = await response.json()

      if (!response.ok) {
        throw new AgentMeshError(
          data.error || `HTTP ${response.status}`,
          data.code || 'HTTP_ERROR',
          response.status,
          data.details
        )
      }

      return data as T
    } catch (error) {
      lastError = error as Error

      // Don't retry on client errors (4xx)
      if (error instanceof AgentMeshError && error.status >= 400 && error.status < 500) {
        throw error
      }

      // Don't retry on the last attempt
      if (attempt === retryConfig.maxRetries) {
        break
      }

      // Wait before retrying
      const delay = calculateDelay(attempt, retryConfig)
      console.warn(`Retry ${attempt + 1}/${retryConfig.maxRetries} after ${delay}ms:`, error)
      await sleep(delay)
    }
  }

  throw lastError || new Error('Unknown error occurred')
}

// ============================================
// Agents API
// ============================================

export interface Agent {
  id: string
  name: string
  type: string
  description?: string
  status: 'idle' | 'active' | 'busy' | 'stopped' | 'error'
  chains: string[]
  skills: string[]
  config?: Record<string, unknown>
  reputation?: number
  tasksCompleted?: number
  createdAt?: string
}

export interface AgentSkill {
  name: string
  description: string
  parameters: Record<string, unknown>
}

export const agentsApi = {
  // List all agent types
  async list(): Promise<ApiResponse<{ agents: Agent[]; supportedChains: string[] }>> {
    return fetchWithRetry(`${API_BASE}/agents`)
  },

  // Get specific agent skill
  async getSkill(type: string): Promise<ApiResponse<{ agent: Agent; skill: AgentSkill }>> {
    return fetchWithRetry(`${API_BASE}/agents?type=${encodeURIComponent(type)}`)
  },

  // Execute agent task
  async execute(
    agentType: string,
    task: string,
    context: Record<string, unknown> = {}
  ): Promise<ApiResponse<{ result: string; timestamp: number }>> {
    return fetchWithRetry(`${API_BASE}/agents`, {
      method: 'POST',
      body: JSON.stringify({ agentType, task, context }),
    })
  },
}

// ============================================
// Wallet API
// ============================================

export interface WalletBalance {
  chain: string
  address: string
  native: string
  usdt: string
}

export interface X402Payment {
  paymentUrl: string
  qrCode: string
  expiresAt: number
}

export const walletApi = {
  // List supported chains
  async listChains(): Promise<ApiResponse<{ supportedChains: unknown[]; features: Record<string, string> }>> {
    return fetchWithRetry(`${API_BASE}/wallet`)
  },

  // Get balance
  async getBalance(chain: string, address: string): Promise<ApiResponse<WalletBalance>> {
    return fetchWithRetry(`${API_BASE}/wallet?chain=${chain}&address=${encodeURIComponent(address)}`)
  },

  // Generate wallet
  async generate(chain: string): Promise<ApiResponse<{ address: string; publicKey: string }>> {
    return fetchWithRetry(`${API_BASE}/wallet`, {
      method: 'POST',
      body: JSON.stringify({ action: 'generate', chain }),
    })
  },

  // Prepare x402 payment
  async prepareX402(
    chain: string,
    amount: string,
    recipient: string,
    memo?: string
  ): Promise<ApiResponse<X402Payment>> {
    return fetchWithRetry(`${API_BASE}/wallet`, {
      method: 'POST',
      body: JSON.stringify({ action: 'x402', chain, amount, recipient, memo }),
    })
  },

  // Sign transaction
  async sign(chain: string, txData: Record<string, unknown>): Promise<ApiResponse<{ signature: string; txHash?: string }>> {
    return fetchWithRetry(`${API_BASE}/wallet`, {
      method: 'POST',
      body: JSON.stringify({ action: 'sign', chain, txData }),
    })
  },
}

// ============================================
// Sidechannel API
// ============================================

export interface Channel {
  name: string
  topic: string
  protocol: string
  peers: number
  messages: number
}

export interface SidechannelMessage {
  id: string
  channel: string
  from: string
  origin: string
  message: unknown
  ts: number
  ttl: number
  sig?: string
}

export const sidechannelApi = {
  // Get stats
  async stats(): Promise<ApiResponse<{
    config: Record<string, unknown>
    channels: Channel[]
    totalPeers: number
    totalMessages: number
  }>> {
    return fetchWithRetry(`${API_BASE}/sidechannel?action=stats`)
  },

  // Get messages
  async getMessages(channel?: string): Promise<ApiResponse<{ channels: Channel[]; messages: SidechannelMessage[] }>> {
    const url = channel
      ? `${API_BASE}/sidechannel?channel=${encodeURIComponent(channel)}`
      : `${API_BASE}/sidechannel`
    return fetchWithRetry(url)
  },

  // Join channel
  async join(channel: string, invite?: string, welcome?: string): Promise<ApiResponse<{ success: boolean; channel?: Channel }>> {
    return fetchWithRetry(`${API_BASE}/sidechannel`, {
      method: 'POST',
      body: JSON.stringify({ action: 'join', channel, invite, welcome }),
    })
  },

  // Leave channel
  async leave(channel: string): Promise<ApiResponse<{ success: boolean }>> {
    return fetchWithRetry(`${API_BASE}/sidechannel`, {
      method: 'POST',
      body: JSON.stringify({ action: 'leave', channel }),
    })
  },

  // Send message
  async send(channel: string, message: unknown, from: string, invite?: string): Promise<ApiResponse<{ success: boolean; messageId?: string }>> {
    return fetchWithRetry(`${API_BASE}/sidechannel`, {
      method: 'POST',
      body: JSON.stringify({ action: 'send', channel, message, from, invite }),
    })
  },
}

// ============================================
// Marketplace API
// ============================================

export interface AgentListing {
  id: string
  name: string
  description: string
  category: string
  developer: string
  rating: number
  downloads: number
  price: string
  chains: string[]
  skills: string[]
}

export const marketplaceApi = {
  // List agents
  async list(query?: string, category?: string): Promise<ApiResponse<{ agents: AgentListing[]; total: number }>> {
    const params = new URLSearchParams()
    if (query) params.append('q', query)
    if (category) params.append('category', category)
    const url = `${API_BASE}/marketplace${params.toString() ? `?${params}` : ''}`
    return fetchWithRetry(url)
  },

  // Get trending
  async trending(): Promise<ApiResponse<{ agents: AgentListing[] }>> {
    return fetchWithRetry(`${API_BASE}/marketplace?action=trending`)
  },

  // Get agent details
  async get(id: string): Promise<ApiResponse<{ agent: AgentListing }>> {
    return fetchWithRetry(`${API_BASE}/marketplace?id=${id}`)
  },

  // Deploy agent
  async deploy(agentId: string, config: Record<string, unknown> = {}): Promise<ApiResponse<{ deploymentId: string; message: string }>> {
    return fetchWithRetry(`${API_BASE}/marketplace`, {
      method: 'POST',
      body: JSON.stringify({ action: 'deploy', agentId, config }),
    })
  },

  // Get skill markdown
  async getSkill(id: string): Promise<ApiResponse<{ agent: AgentListing; skillMarkdown: string }>> {
    return fetchWithRetry(`${API_BASE}/marketplace?id=${id}&action=skill`)
  },
}

// ============================================
// Chat API
// ============================================

export const chatApi = {
  // Chat with AI
  async chat(
    message: string,
    context?: {
      walletAddress?: string
      activeAgents?: string[]
      chains?: string[]
      history?: Array<{ role: 'user' | 'assistant'; content: string }>
    }
  ): Promise<ApiResponse<{ response: string; timestamp: number }>> {
    return fetchWithRetry(`${API_BASE}/chat`, {
      method: 'POST',
      body: JSON.stringify({ action: 'chat', message, context }),
    })
  },

  // Suggest agent
  async suggest(task: string): Promise<ApiResponse<{
    suggestion: {
      agentType: string
      confidence: number
      reasoning: string
      suggestedChains: string[]
    }
  }>> {
    return fetchWithRetry(`${API_BASE}/chat`, {
      method: 'POST',
      body: JSON.stringify({ action: 'suggest', message: task }),
    })
  },

  // Analyze transaction
  async analyzeTransaction(txData: {
    type: string
    chain: string
    amount: string
    recipient: string
  }): Promise<ApiResponse<{
    analysis: {
      riskLevel: string
      warnings: string[]
      recommendations: string[]
      proceed: boolean
    }
  }>> {
    return fetchWithRetry(`${API_BASE}/chat`, {
      method: 'POST',
      body: JSON.stringify({ action: 'analyze', txData }),
    })
  },
}

// Export all APIs
export const api = {
  agents: agentsApi,
  wallet: walletApi,
  sidechannel: sidechannelApi,
  marketplace: marketplaceApi,
  chat: chatApi,
}

export default api
