import { create } from 'zustand'
import { persist, createJSONStorage } from 'zustand/middleware'
import { useShallow } from 'zustand/react/shallow'
import { api, AgentMeshError, type Agent, type Channel, type SidechannelMessage, type WalletBalance } from './api'

// ============================================
// Trac Configuration
// ============================================

const TRAC_BRIDGE_URL = typeof window !== 'undefined' 
  ? `ws://${window.location.hostname}:49222`
  : 'ws://localhost:49222'
const TRAC_BRIDGE_TOKEN = '751d15a9702a101e3c9661fabb3104240fca88a3e4c8d51fe98ab60d80c26619'
const TRAC_SUBNET = 'agentmesh'
const ENTRY_CHANNEL = '0000intercom'

// ============================================
// Types
// ============================================

interface User {
  id: string
  email: string
  name?: string
  walletAddress?: string
  reputation?: number
}

interface WalletCreationState {
  step: 'idle' | 'creating' | 'backup' | 'done'
  mnemonic: string | null
  addresses: Record<string, string> | null
  password: string | null
}

interface Transaction {
  id: string
  type: string
  chain: string
  amount: number
  status: string
  txHash?: string
  createdAt: string
}

interface Wallet {
  id: string
  chain: string
  address: string
  publicKey?: string
  nativeBalance: number
  usdtBalance: number
  createdAt: string
}

// ============================================
// Auth API Client
// ============================================

// Legacy - kept for reference
async function _authRequestLegacy(action: string, data: Record<string, unknown> = {}): Promise<{
  success: boolean
  user?: User
  token?: string
  error?: string
}> {
  const response = await fetch('/api/auth', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action, ...data }),
  })
  return response.json()
}

// Cookie-based auth - no token needed in headers
async function authRequest(action: string, data: Record<string, unknown> = {}): Promise<{
  success: boolean
  user?: User
  token?: string
  error?: string
  needsWallet?: boolean
}> {
  const response = await fetch('/api/auth', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include', // Include cookies
    body: JSON.stringify({ action, ...data }),
  })
  return response.json()
}

// ============================================
// App Store
// ============================================

interface AppState {
  // UI State
  view: 'landing' | 'dashboard' | 'backup'
  activeTab: string
  isLoading: boolean
  error: string | null
  notification: { type: 'success' | 'error' | 'info' | 'warning'; message: string } | null
  
  // User State
  user: User | null
  isAuthenticated: boolean
  
  // Wallet Creation State (for mnemonic backup flow)
  walletCreation: WalletCreationState
  
  // Agents
  agents: Agent[]
  activeAgent: Agent | null
  
  // Wallet
  wallets: Wallet[]
  walletAddress: string | null
  walletBalances: Record<string, WalletBalance>
  transactions: Transaction[]
  
  // Messaging
  channels: Channel[]
  activeChannel: string
  messages: SidechannelMessage[]
  peerCount: number
  
  // WebSocket
  socket: WebSocket | null
  socketConnected: boolean
  
  // Trac Network
  tracConnected: boolean
  tracAddress: string | null
  tracBalance: number
  tracChannels: string[]
  tracPeerCount: number
  
  // Actions
  setView: (view: 'landing' | 'dashboard' | 'backup') => void
  setActiveTab: (tab: string) => void
  setLoading: (loading: boolean) => void
  setError: (error: string | null) => void
  setNotification: (notification: { type: 'success' | 'error' | 'info' | 'warning'; message: string } | null) => void
  clearNotification: () => void
  
  // User Actions
  setUser: (user: User | null) => void
  register: (email: string, password: string, name?: string) => Promise<{ success: boolean; needsBackup?: boolean }>
  login: (email: string, password: string) => Promise<boolean>
  walletLogin: (walletAddress: string) => Promise<boolean>
  logout: () => void
  checkAuth: () => Promise<boolean>
  
  // Wallet Creation Actions
  createWalletWithMnemonic: (password: string) => Promise<boolean>
  confirmMnemonicBackup: () => void
  clearWalletCreation: () => void
  
  // Agent Actions
  loadAgents: () => Promise<void>
  createAgent: (data: { name: string; type: string; description?: string; chains?: string }) => Promise<Agent | null>
  selectAgent: (agent: Agent | null) => void
  executeAgentTask: (agentType: string, task: string, context?: Record<string, unknown>) => Promise<string | null>
  
  // Wallet Actions
  loadWallets: () => Promise<void>
  generateWallet: (chain: string) => Promise<Wallet | null>
  loadWallet: () => Promise<void>
  getBalance: (chain: string) => Promise<WalletBalance | null>
  prepareX402: (chain: string, amount: string, recipient: string) => Promise<{ paymentUrl: string; qrCode: string } | null>
  
  // Messaging Actions
  loadChannels: () => Promise<void>
  joinChannel: (channel: string) => Promise<boolean>
  sendMessage: (channel: string, message: string) => Promise<boolean>
  connectWebSocket: () => void
  disconnectWebSocket: () => void
  
  // Trac Actions
  connectTrac: () => void
  disconnectTrac: () => void
  loadTracBalance: () => Promise<void>
  loadTracChannels: () => Promise<void>
  sendTracMessage: (channel: string, message: string) => Promise<boolean>
  
  // Marketplace Actions
  loadMarketplace: () => Promise<void>
  deployAgent: (agentId: string, config?: Record<string, unknown>) => Promise<boolean>
  publishAgent: (data: { name: string; description: string; category: string; price?: string; chains?: string[]; skills?: string[] }) => Promise<boolean>
  
  // Reset
  reset: () => void
}

const initialState = {
  view: 'landing' as const,
  activeTab: 'overview',
  isLoading: false,
  error: null,
  notification: null,
  user: null,
  isAuthenticated: false,
  walletCreation: {
    step: 'idle' as const,
    mnemonic: null,
    addresses: null,
    password: null,
  },
  agents: [],
  activeAgent: null,
  wallets: [],
  walletAddress: null,
  walletBalances: {},
  transactions: [],
  channels: [],
  activeChannel: '0000intercom',
  messages: [],
  peerCount: 0,
  socket: null,
  socketConnected: false,
  
  // Trac Network initial state
  tracConnected: false,
  tracAddress: null,
  tracBalance: 0,
  tracChannels: [ENTRY_CHANNEL],
  tracPeerCount: 0,
}

// ============================================
// Store Implementation
// ============================================

export const useAppStore = create<AppState>()(
  persist(
    (set, get) => ({
      ...initialState,
      
      // UI Actions
      setView: (view) => set({ view }),
      setActiveTab: (tab) => set({ activeTab: tab }),
      setLoading: (loading) => set({ isLoading: loading }),
      setError: (error) => set({ error }),
      setNotification: (notification) => set({ notification }),
      clearNotification: () => set({ notification: null }),
      
      // User Actions
      setUser: (user) => set({ 
        user, 
        isAuthenticated: !!user,
        walletAddress: user?.walletAddress || null
      }),
      
      register: async (email: string, password: string, name?: string) => {
        set({ isLoading: true, error: null })
        try {
          const response = await authRequest('register', { email, password, name })
          
          if (response.success && response.user) {
            set({ 
              user: response.user, 
              isAuthenticated: true,
              walletAddress: response.user.walletAddress || null,
            })
            
            // Store password temporarily for wallet creation
            set({ 
              walletCreation: {
                step: 'creating',
                mnemonic: null,
                addresses: null,
                password: password,
              }
            })
            
            // Create multi-chain wallet with mnemonic
            const walletCreated = await get().createWalletWithMnemonic(password)
            
            if (walletCreated) {
              return { success: true, needsBackup: true }
            } else {
              // Still return success, user can create wallet later
              set({ view: 'dashboard' })
              return { success: true, needsBackup: false }
            }
          } else {
            set({ error: response.error || 'Registration failed' })
            get().setNotification({ type: 'error', message: response.error || 'Registration failed' })
            return { success: false }
          }
        } catch (error) {
          const message = error instanceof Error ? error.message : 'Registration failed'
          set({ error: message })
          get().setNotification({ type: 'error', message })
          return { success: false }
        } finally {
          set({ isLoading: false })
        }
      },
      
      // Wallet Creation Actions
      createWalletWithMnemonic: async (password: string) => {
        const { user } = get()
        if (!user) return false
        
        set({ walletCreation: { ...get().walletCreation, step: 'creating' } })
        
        try {
          const response = await fetch('/api/wallet', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'include',
            body: JSON.stringify({ 
              action: 'create', 
              password,
              userId: user.id 
            }),
          })
          
          const result = await response.json()
          
          if (result.success && result.mnemonic) {
            // Store mnemonic for backup display
            set({
              walletCreation: {
                step: 'backup',
                mnemonic: result.mnemonic,
                addresses: result.wallet?.addresses,
                password: password,
              },
              view: 'backup', // Show backup screen
            })
            
            // Update user wallet address
            if (result.wallet?.addresses?.ethereum) {
              set({ walletAddress: result.wallet.addresses.ethereum })
            }
            
            return true
          } else {
            get().setNotification({ type: 'error', message: result.error || 'Failed to create wallet' })
            return false
          }
        } catch (error) {
          const message = error instanceof Error ? error.message : 'Failed to create wallet'
          get().setNotification({ type: 'error', message })
          return false
        }
      },
      
      confirmMnemonicBackup: () => {
        const { walletCreation } = get()
        
        // Clear sensitive data
        set({
          walletCreation: {
            step: 'done',
            mnemonic: null, // Clear mnemonic from memory
            addresses: walletCreation.addresses,
            password: null, // Clear password from memory
          },
          view: 'dashboard',
        })
        
        get().setNotification({ type: 'success', message: 'Wallet created and backed up successfully!' })
        
        // Load wallets to show in dashboard
        get().loadWallets()
      },
      
      clearWalletCreation: () => {
        set({
          walletCreation: {
            step: 'idle',
            mnemonic: null,
            addresses: null,
            password: null,
          }
        })
      },
      
      login: async (email: string, password: string) => {
        set({ isLoading: true, error: null })
        try {
          const response = await authRequest('login', { email, password })
          
          if (response.success && response.user) {
            set({ 
              user: response.user, 
              isAuthenticated: true,
              walletAddress: response.user.walletAddress || null,
              view: 'dashboard' 
            })
            get().setNotification({ type: 'success', message: 'Welcome back!' })
            
            // Load wallets after login
            await get().loadWallets()
            
            return true
          } else {
            set({ error: response.error || 'Invalid credentials' })
            get().setNotification({ type: 'error', message: response.error || 'Invalid credentials' })
            return false
          }
        } catch (error) {
          const message = error instanceof Error ? error.message : 'Login failed'
          set({ error: message })
          get().setNotification({ type: 'error', message })
          return false
        } finally {
          set({ isLoading: false })
        }
      },
      
      walletLogin: async (walletAddress: string) => {
        set({ isLoading: true, error: null })
        try {
          const response = await authRequest('wallet-login', { walletAddress })
          
          if (response.success && response.user) {
            set({ 
              user: response.user, 
              isAuthenticated: true,
              walletAddress: response.user.walletAddress,
              view: 'dashboard' 
            })
            get().setNotification({ type: 'success', message: 'Wallet connected!' })
            return true
          } else {
            set({ error: response.error || 'Wallet login failed' })
            get().setNotification({ type: 'error', message: response.error || 'Wallet login failed' })
            return false
          }
        } catch (error) {
          const message = error instanceof Error ? error.message : 'Wallet login failed'
          set({ error: message })
          get().setNotification({ type: 'error', message })
          return false
        } finally {
          set({ isLoading: false })
        }
      },
      
      logout: async () => {
        // Call logout API
        try {
          await fetch('/api/auth', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'include',
            body: JSON.stringify({ action: 'logout' }),
          })
        } catch (e) {
          console.error('Logout API error:', e)
        }
        
        // Disconnect WebSocket
        get().disconnectWebSocket()
        
        set({
          ...initialState,
          view: 'landing',
        })
        get().setNotification({ type: 'info', message: 'Logged out successfully' })
      },
      
      checkAuth: async () => {
        try {
          // Use cookie-based auth - credentials include cookies
          const response = await fetch('/api/auth', {
            method: 'GET',
            credentials: 'include',
          })
          
          const data = await response.json()
          
          if (data.success && data.user) {
            set({ 
              user: data.user, 
              isAuthenticated: true,
              walletAddress: data.user.walletAddress || null
            })
            return true
          }
        } catch (e) {
          console.error('Auth check failed:', e)
        }
        
        set({ user: null, isAuthenticated: false })
        return false
      },
      
      // Agent Actions
      loadAgents: async () => {
        const { user } = get()
        if (!user) return
        
        set({ isLoading: true, error: null })
        try {
          const response = await api.agents.list()
          if (response.success && response.data) {
            const agents: Agent[] = response.data.agents.map((a, i) => ({
              id: `agent-${i}`,
              name: a.name || `Agent ${i + 1}`,
              type: a.type,
              status: 'idle' as const,
              chains: response.data?.supportedChains || [],
              skills: a.skills || [],
              reputation: a.reputation || 4.5,
              tasksCompleted: a.tasksCompleted || 0,
            }))
            set({ agents })
          }
        } catch (error) {
          console.error('Failed to load agents:', error)
        } finally {
          set({ isLoading: false })
        }
      },
      
      createAgent: async (data) => {
        const { user } = get()
        if (!user) return null
        
        set({ isLoading: true, error: null })
        try {
          const response = await fetch('/api/agents', {
            method: 'POST',
            headers: { 
              'Content-Type': 'application/json',
            },
            credentials: 'include',
            body: JSON.stringify({ action: 'create', ...data, userId: user.id }),
          })
          
          const result = await response.json()
          if (result.success && result.agent) {
            set((state) => ({ agents: [...state.agents, result.agent] }))
            get().setNotification({ type: 'success', message: 'Agent created successfully!' })
            return result.agent
          } else {
            get().setNotification({ type: 'error', message: result.error || 'Failed to create agent' })
            return null
          }
        } catch (error) {
          const message = error instanceof Error ? error.message : 'Failed to create agent'
          get().setNotification({ type: 'error', message })
          return null
        } finally {
          set({ isLoading: false })
        }
      },
      
      selectAgent: (agent) => set({ activeAgent: agent }),
      
      executeAgentTask: async (agentType, task, context = {}) => {
        set({ isLoading: true, error: null })
        try {
          const response = await api.agents.execute(agentType, task, context)
          if (response.success && response.data) {
            get().setNotification({ type: 'success', message: 'Task completed!' })
            return response.data.result
          }
          return null
        } catch (error) {
          const message = error instanceof AgentMeshError ? error.message : 'Task failed'
          set({ error: message })
          get().setNotification({ type: 'error', message })
          return null
        } finally {
          set({ isLoading: false })
        }
      },
      
      // Wallet Actions
      loadWallets: async () => {
        const { user } = get()
        if (!user) return
        
        try {
          const response = await fetch(`/api/wallet?action=list`, {
            credentials: 'include',
          })
          const result = await response.json()
          
          if (result.success && result.wallets) {
            set({ wallets: result.wallets })
            
            // Set primary wallet address
            if (result.wallets.length > 0) {
              const primaryWallet = result.wallets.find((w: Wallet) => w.chain === 'ETHEREUM') || result.wallets[0]
              set({ walletAddress: primaryWallet.address })
            }
            
            // Load balances for each wallet
            for (const wallet of result.wallets) {
              const chainLower = wallet.chain.toLowerCase()
              try {
                const balanceResponse = await api.wallet.getBalance(chainLower, wallet.address)
                if (balanceResponse.success && balanceResponse.data) {
                  set((state) => ({
                    walletBalances: { ...state.walletBalances, [chainLower]: balanceResponse.data! }
                  }))
                }
              } catch (e) {
                console.error(`Failed to load balance for ${chainLower}:`, e)
              }
            }
          }
        } catch (error) {
          console.error('Failed to load wallets:', error)
        }
      },
      
      generateWallet: async (chain: string) => {
        const { user } = get()
        if (!user) return null
        
        set({ isLoading: true, error: null })
        try {
          const response = await fetch('/api/wallet', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'include',
            body: JSON.stringify({ action: 'create', chain }),
          })
          
          const result = await response.json()
          if (result.success) {
            const newWallet: Wallet = {
              id: `wallet-${Date.now()}`,
              chain: chain.toUpperCase(),
              address: result.address,
              publicKey: result.publicKey,
              nativeBalance: parseFloat(result.native) || 0,
              usdtBalance: parseFloat(result.usdt) || 0,
              createdAt: new Date().toISOString()
            }
            
            set((state) => ({ 
              wallets: [...state.wallets, newWallet],
              walletAddress: state.walletAddress || newWallet.address
            }))
            
            // Update balances
            set((state) => ({
              walletBalances: { 
                ...state.walletBalances, 
                [chain]: { 
                  chain, 
                  address: result.address, 
                  native: result.native || '0', 
                  usdt: result.usdt || '0' 
                } 
              }
            }))
            
            get().setNotification({ type: 'success', message: `${chain.toUpperCase()} wallet generated!` })
            return newWallet
          } else {
            get().setNotification({ type: 'error', message: result.error || 'Failed to generate wallet' })
            return null
          }
        } catch (error) {
          const message = error instanceof Error ? error.message : 'Failed to generate wallet'
          get().setNotification({ type: 'error', message })
          return null
        } finally {
          set({ isLoading: false })
        }
      },
      
      loadWallet: async () => {
        const { walletAddress } = get()
        if (!walletAddress) return
        
        set({ isLoading: true })
        try {
          const chains = ['ethereum', 'polygon', 'tron', 'solana']
          const balances: Record<string, WalletBalance> = {}
          
          for (const chain of chains) {
            try {
              const response = await api.wallet.getBalance(chain, walletAddress)
              if (response.success && response.data) {
                balances[chain] = response.data
              }
            } catch {
              // Continue with other chains
            }
          }
          
          set({ walletBalances: balances })
        } finally {
          set({ isLoading: false })
        }
      },
      
      getBalance: async (chain: string) => {
        const { walletAddress } = get()
        if (!walletAddress) return null
        
        try {
          const response = await api.wallet.getBalance(chain, walletAddress)
          if (response.success && response.data) {
            set((state) => ({
              walletBalances: { ...state.walletBalances, [chain]: response.data! },
            }))
            return response.data
          }
          return null
        } catch {
          return null
        }
      },
      
      prepareX402: async (chain, amount, recipient) => {
        set({ isLoading: true, error: null })
        try {
          const response = await api.wallet.prepareX402(chain, amount, recipient)
          if (response.success && response.data) {
            get().setNotification({ type: 'success', message: 'Payment request created!' })
            return {
              paymentUrl: response.data.paymentUrl,
              qrCode: response.data.qrCode,
            }
          }
          return null
        } catch (error) {
          const message = error instanceof AgentMeshError ? error.message : 'Failed to create payment'
          set({ error: message })
          get().setNotification({ type: 'error', message })
          return null
        } finally {
          set({ isLoading: false })
        }
      },
      
      // Messaging Actions
      loadChannels: async () => {
        try {
          const response = await api.sidechannel.stats()
          if (response.success && response.data) {
            set({
              channels: response.data.channels || [],
              peerCount: response.data.totalPeers || 0,
            })
          }
          
          // Load messages for active channel
          const messagesResponse = await api.sidechannel.getMessages(get().activeChannel)
          if (messagesResponse.success && messagesResponse.data) {
            set({ messages: messagesResponse.data.messages || [] })
          }
        } catch (error) {
          console.error('Failed to load channels:', error)
        }
      },
      
      joinChannel: async (channel: string) => {
        set({ isLoading: true, error: null })
        try {
          const response = await api.sidechannel.join(channel)
          if (response.success) {
            set({ activeChannel: channel })
            get().setNotification({ type: 'success', message: `Joined ${channel}` })
            await get().loadChannels()
            return true
          }
          return false
        } catch (error) {
          const message = error instanceof AgentMeshError ? error.message : 'Failed to join channel'
          get().setNotification({ type: 'error', message })
          return false
        } finally {
          set({ isLoading: false })
        }
      },
      
      sendMessage: async (channel, message) => {
        const { walletAddress, socket, socketConnected } = get()
        
        // Try WebSocket first
        if (socket && socketConnected) {
          socket.send(JSON.stringify({
            type: 'message',
            channel,
            message,
            from: walletAddress || 'anonymous'
          }))
          return true
        }
        
        // Fallback to HTTP API
        try {
          const response = await api.sidechannel.send(channel, message, walletAddress || 'anonymous')
          if (response.success) {
            // Refresh messages
            const messagesResponse = await api.sidechannel.getMessages(channel)
            if (messagesResponse.success && messagesResponse.data) {
              set({ messages: messagesResponse.data.messages || [] })
            }
            return true
          }
          return false
        } catch (error) {
          const msg = error instanceof AgentMeshError ? error.message : 'Failed to send message'
          get().setNotification({ type: 'error', message: msg })
          return false
        }
      },
      
      connectWebSocket: () => {
        const { socket } = get()
        if (socket && socket.readyState === WebSocket.OPEN) return // Already connected
        
        try {
          // Use internal WebSocket server
          const wsUrl = process.env.NODE_ENV === 'production' 
            ? `wss://${window.location.host}/api/ws`
            : 'ws://localhost:3003'
          
          console.log('🔌 Connecting to WebSocket:', wsUrl)
          const ws = new WebSocket(wsUrl)
          
          ws.onopen = () => {
            console.log('✅ WebSocket connected')
            set({ socketConnected: true })
            
            // Join active channel with user info
            const { activeChannel, user, walletAddress } = get()
            ws.send(JSON.stringify({
              type: 'join',
              channel: activeChannel,
              userId: user?.id,
              walletAddress: walletAddress,
            }))
          }
          
          ws.onmessage = (event) => {
            try {
              const data = JSON.parse(event.data)
              
              switch (data.type) {
                case 'message':
                  // New message received
                  set((state) => ({
                    messages: [data, ...state.messages].slice(0, 100)
                  }))
                  break
                  
                case 'history':
                  // Message history loaded
                  if (data.messages && Array.isArray(data.messages)) {
                    set({ messages: data.messages })
                  }
                  break
                  
                case 'peer_count':
                  // Peer count update
                  set({ peerCount: data.count || 0 })
                  break
                  
                case 'channel_update':
                  // Channel metadata update
                  if (data.channel) {
                    set((state) => ({
                      channels: state.channels.map(c => 
                        c.name === data.channel ? { ...c, peers: data.count } : c
                      )
                    }))
                  }
                  break
                  
                case 'user_joined':
                  // User joined channel
                  set((state) => ({ peerCount: data.count || state.peerCount + 1 }))
                  break
                  
                case 'user_left':
                  // User left channel
                  set((state) => ({ 
                    peerCount: Math.max(0, data.count || state.peerCount - 1) 
                  }))
                  break
                  
                default:
                  console.log('📨 Unknown message type:', data.type)
              }
            } catch (e) {
              console.error('❌ WebSocket message parse error:', e)
            }
          }
          
          ws.onclose = (event) => {
            console.log('🔌 WebSocket disconnected:', event.code, event.reason)
            set({ socketConnected: false, socket: null })
            
            // Attempt reconnect after 3 seconds if still authenticated
            setTimeout(() => {
              if (get().isAuthenticated) {
                console.log('🔄 Attempting WebSocket reconnect...')
                get().connectWebSocket()
              }
            }, 3000)
          }
          
          ws.onerror = (error) => {
            console.error('❌ WebSocket error:', error)
            set({ socketConnected: false })
          }
          
          set({ socket: ws })
        } catch (error) {
          console.error('❌ Failed to connect WebSocket:', error)
          set({ socketConnected: false })
        }
      },
      
      disconnectWebSocket: () => {
        const { socket } = get()
        if (socket) {
          // Send leave message before closing
          if (socket.readyState === WebSocket.OPEN) {
            const { activeChannel } = get()
            socket.send(JSON.stringify({
              type: 'leave',
              channel: activeChannel,
            }))
          }
          socket.close()
          set({ socket: null, socketConnected: false })
        }
      },
      
      // ============================================
      // Trac Network Actions
      // ============================================
      
      connectTrac: () => {
        const { socket } = get()
        if (socket && socket.readyState === WebSocket.OPEN) return // Already connected
        
        try {
          console.log('🔌 Connecting to Trac SC-Bridge:', TRAC_BRIDGE_URL)
          const ws = new WebSocket(TRAC_BRIDGE_URL)
          
          ws.onopen = () => {
            console.log('✅ Trac WebSocket connected, authenticating...')
            // Send auth
            ws.send(JSON.stringify({
              type: 'auth',
              token: TRAC_BRIDGE_TOKEN,
            }))
          }
          
          ws.onmessage = (event) => {
            try {
              const data = JSON.parse(event.data)
              
              switch (data.type) {
                case 'auth_ok':
                  console.log('✅ Trac authenticated:', data.address)
                  set({ 
                    tracConnected: true, 
                    tracAddress: data.address,
                    socketConnected: true,
                    socket: ws,
                  })
                  // Auto-join entry channel
                  ws.send(JSON.stringify({
                    type: 'join',
                    channel: ENTRY_CHANNEL,
                  }))
                  break
                  
                case 'hello':
                  console.log('👋 Trac hello:', data.peer)
                  set({ tracAddress: data.address })
                  break
                
                case 'joined':
                  console.log('📥 Joined channel:', data.channel)
                  set((state) => ({
                    tracChannels: state.tracChannels.includes(data.channel) 
                      ? state.tracChannels 
                      : [...state.tracChannels, data.channel],
                    activeChannel: data.channel,
                  }))
                  break
                  
                case 'sidechannel_message':
                  // New Trac message received
                  const newMsg: SidechannelMessage = {
                    id: data.id || `msg-${Date.now()}`,
                    channel: data.channel,
                    from: data.from || data.fromAddress || 'anonymous',
                    message: data.message,
                    ts: data.ts || Date.now(),
                  }
                  set((state) => ({
                    messages: [newMsg, ...state.messages].slice(0, 100)
                  }))
                  break
                  
                case 'stats':
                  set({
                    tracChannels: data.channels || [ENTRY_CHANNEL],
                    tracPeerCount: data.connectionCount || 0,
                  })
                  break
                  
                case 'sent':
                  console.log('📤 Message sent to:', data.channel)
                  break
                  
                case 'error':
                  console.error('❌ Trac error:', data.error)
                  break
                  
                default:
                  console.log('📨 Trac message:', data.type, data)
              }
            } catch (e) {
              console.error('❌ Trac message parse error:', e)
            }
          }
          
          ws.onclose = (event) => {
            console.log('🔌 Trac WebSocket disconnected:', event.code, event.reason)
            set({ tracConnected: false, socketConnected: false, socket: null })
            
            // Attempt reconnect after 3 seconds if still authenticated
            setTimeout(() => {
              if (get().isAuthenticated) {
                console.log('🔄 Attempting Trac reconnect...')
                get().connectTrac()
              }
            }, 3000)
          }
          
          ws.onerror = (error) => {
            console.error('❌ Trac WebSocket error:', error)
            set({ tracConnected: false })
          }
          
          set({ socket: ws })
        } catch (error) {
          console.error('❌ Failed to connect Trac:', error)
          set({ tracConnected: false })
        }
      },
      
      disconnectTrac: () => {
        const { socket } = get()
        if (socket) {
          if (socket.readyState === WebSocket.OPEN) {
            socket.close()
          }
          set({ 
            socket: null, 
            tracConnected: false, 
            socketConnected: false 
          })
        }
      },
      
      loadTracBalance: async () => {
        try {
          const response = await fetch('/api/trac?action=balance', {
            credentials: 'include',
          })
          const result = await response.json()
          
          if (result.success && result.data) {
            set({ 
              tracBalance: result.data.balance || 0,
              tracAddress: result.data.address || null,
            })
          }
        } catch (error) {
          console.error('Failed to load Trac balance:', error)
        }
      },
      
      loadTracChannels: async () => {
        try {
          const response = await fetch('/api/trac?action=channels', {
            credentials: 'include',
          })
          const result = await response.json()
          
          if (result.success && result.data?.channels) {
            set({ channels: result.data.channels })
          }
        } catch (error) {
          console.error('Failed to load Trac channels:', error)
        }
      },
      
      sendTracMessage: async (channel: string, message: string) => {
        const { socket, tracConnected } = get()
        
        if (socket && tracConnected && socket.readyState === WebSocket.OPEN) {
          socket.send(JSON.stringify({
            type: 'send',
            channel,
            message,
          }))
          return true
        }
        
        // Fallback to HTTP API
        try {
          const response = await fetch('/api/trac', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'include',
            body: JSON.stringify({
              action: 'send',
              channel,
              message,
            }),
          })
          
          const result = await response.json()
          return result.success
        } catch (error) {
          console.error('Failed to send Trac message:', error)
          return false
        }
      },
      
      // Marketplace Actions
      loadMarketplace: async () => {
        try {
          const response = await api.marketplace.list()
          // Store is handled in the marketplace component
        } catch (error) {
          console.error('Failed to load marketplace:', error)
        }
      },
      
      deployAgent: async (agentId: string, config: Record<string, unknown> = {}) => {
        const { user } = get()
        set({ isLoading: true, error: null })
        try {
          const response = await api.marketplace.deploy(agentId, { ...config, userId: user?.id })
          if (response.success) {
            get().setNotification({ type: 'success', message: 'Agent deployed successfully!' })
            return true
          }
          get().setNotification({ type: 'error', message: response.error || 'Failed to deploy agent' })
          return false
        } catch (error) {
          const message = error instanceof AgentMeshError ? error.message : 'Failed to deploy agent'
          get().setNotification({ type: 'error', message })
          return false
        } finally {
          set({ isLoading: false })
        }
      },
      
      publishAgent: async (data) => {
        const { user } = get()
        if (!user) {
          get().setNotification({ type: 'error', message: 'Please login to publish agents' })
          return false
        }
        
        set({ isLoading: true, error: null })
        try {
          const response = await fetch('/api/marketplace', {
            method: 'POST',
            headers: { 
              'Content-Type': 'application/json',
            },
            credentials: 'include',
            body: JSON.stringify({ action: 'publish', ...data, userId: user.id }),
          })
          
          const result = await response.json()
          if (result.success) {
            get().setNotification({ type: 'success', message: 'Agent published successfully!' })
            return true
          }
          get().setNotification({ type: 'error', message: result.error || 'Failed to publish agent' })
          return false
        } catch (error) {
          const message = error instanceof Error ? error.message : 'Failed to publish agent'
          get().setNotification({ type: 'error', message })
          return false
        } finally {
          set({ isLoading: false })
        }
      },
      
      // Reset
      reset: () => set(initialState),
    }),
    {
      name: 'agentmesh-store',
      storage: createJSONStorage(() => localStorage),
      partialize: (state) => ({
        // Only persist minimal state - auth is handled by httpOnly cookies
        user: state.user,
        isAuthenticated: state.isAuthenticated,
        walletAddress: state.walletAddress,
        activeChannel: state.activeChannel,
        // DO NOT persist: token, mnemonic, password
      }),
    }
  )
)

// ============================================
// Selector Hooks
// ============================================

export const useUser = () => useAppStore(useShallow((state) => ({
  user: state.user,
  isAuthenticated: state.isAuthenticated,
})))

export const useWalletCreation = () => useAppStore(useShallow((state) => ({
  walletCreation: state.walletCreation,
  createWalletWithMnemonic: state.createWalletWithMnemonic,
  confirmMnemonicBackup: state.confirmMnemonicBackup,
  clearWalletCreation: state.clearWalletCreation,
})))

export const useAgents = () => useAppStore(useShallow((state) => ({
  agents: state.agents,
  activeAgent: state.activeAgent,
  isLoading: state.isLoading,
})))

export const useWallet = () => useAppStore(useShallow((state) => ({
  wallets: state.wallets,
  address: state.walletAddress,
  balances: state.walletBalances,
  transactions: state.transactions,
  isLoading: state.isLoading,
})))

export const useMessaging = () => useAppStore(useShallow((state) => ({
  channels: state.channels,
  activeChannel: state.activeChannel,
  messages: state.messages,
  peerCount: state.peerCount,
  socketConnected: state.socketConnected,
})))

export const useTrac = () => useAppStore(useShallow((state) => ({
  tracConnected: state.tracConnected,
  tracAddress: state.tracAddress,
  tracBalance: state.tracBalance,
  tracChannels: state.tracChannels,
  tracPeerCount: state.tracPeerCount,
  activeChannel: state.activeChannel,
  messages: state.messages,
  connectTrac: state.connectTrac,
  disconnectTrac: state.disconnectTrac,
  loadTracBalance: state.loadTracBalance,
  loadTracChannels: state.loadTracChannels,
  sendTracMessage: state.sendTracMessage,
})))

export const useUI = () => {
  const state = useAppStore(useShallow((s) => ({
    view: s.view,
    activeTab: s.activeTab,
    isLoading: s.isLoading,
    error: s.error,
    notification: s.notification,
  })))
  const clearNotification = useAppStore((s) => s.clearNotification)
  const setNotification = useAppStore((s) => s.setNotification)
  return { ...state, clearNotification, setNotification }
}

export default useAppStore
