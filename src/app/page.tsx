'use client'

import { useState, useEffect, useCallback, useMemo } from 'react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Progress } from '@/components/ui/progress'
import { Skeleton } from '@/components/ui/skeleton'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Separator } from '@/components/ui/separator'
import { 
  Bot, Wallet, MessageSquare, Shield, Zap, Globe, ArrowRight, CheckCircle, Star,
  Network, Users, TrendingUp, Settings, ChevronRight, Activity, Lock, Send,
  AlertCircle, Loader2, Menu, X, RefreshCw, Copy, ExternalLink, QrCode,
  Coins, CreditCard, DollarSign, BarChart3, PieChart, Clock, Hash,
  Github, Twitter, MessageCircle, Bell, Search, Filter, Plus, Minus, LogOut
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { useAppStore, useUser, useAgents, useWallet, useMessaging, useUI, useWalletCreation, useTrac } from '@/lib/store'
import api from '@/lib/api'
import { MnemonicBackup } from '@/components/MnemonicBackup'
import { TracStatus, TracBalance, TracChat } from '@/components/trac'
import { AgentCard, AgentChat, AgentTasks, AgentLogs, AgentCreateDialog, AgentConfigPanel } from '@/components/agents'

// ============================================
// Types
// ============================================

type Chain = 'ethereum' | 'polygon' | 'arbitrum' | 'tron' | 'ton' | 'solana' | 'bitcoin'

interface SupportedChain {
  id: Chain
  name: string
  symbol: string
  type: string
  explorer: string
  usdtContract: string
}

// ============================================
// Chain Configuration
// ============================================

const SUPPORTED_CHAINS: Record<Chain, SupportedChain> = {
  ethereum: { id: 'ethereum', name: 'Ethereum', symbol: 'ETH', type: 'evm', explorer: 'https://etherscan.io', usdtContract: '0xdAC17F958D2ee523a2206206994597C13D831ec7' },
  polygon: { id: 'polygon', name: 'Polygon', symbol: 'MATIC', type: 'evm', explorer: 'https://polygonscan.com', usdtContract: '0xc2132D05D31c914a87C6611C10748AEb04B58e8F' },
  arbitrum: { id: 'arbitrum', name: 'Arbitrum', symbol: 'ETH', type: 'evm', explorer: 'https://arbiscan.io', usdtContract: '0xFd086bC7CD5C481DCC9C85ebE478A1C0b69FCbb9' },
  tron: { id: 'tron', name: 'Tron', symbol: 'TRX', type: 'tron', explorer: 'https://tronscan.org', usdtContract: 'TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t' },
  ton: { id: 'ton', name: 'TON', symbol: 'TON', type: 'ton', explorer: 'https://tonscan.org', usdtContract: 'EQCxE6mUtQJKFnGfaROTKOt1lztDXhNtbTja6BxGmxleDh5d' },
  solana: { id: 'solana', name: 'Solana', symbol: 'SOL', type: 'solana', explorer: 'https://solscan.io', usdtContract: 'Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB' },
  bitcoin: { id: 'bitcoin', name: 'Bitcoin', symbol: 'BTC', type: 'bitcoin', explorer: 'https://blockstream.info', usdtContract: '' },
}

const AGENT_TYPES = {
  agent_wallets: { name: 'Agent Wallets', icon: '💳', prize: '$3,000', color: 'from-blue-500 to-cyan-500' },
  lending_bots: { name: 'Lending Bots', icon: '📈', prize: '$3,000', color: 'from-green-500 to-emerald-500' },
  autonomous_defi_agents: { name: 'DeFi Agents', icon: '🤖', prize: '$3,000', color: 'from-purple-500 to-pink-500' },
  tipping_bots: { name: 'Tipping Bots', icon: '💸', prize: '$3,000', color: 'from-orange-500 to-red-500' },
}

// ============================================
// Notification Component
// ============================================

function Notification() {
  const { notification, clearNotification } = useUI()
  
  useEffect(() => {
    if (notification) {
      const timer = setTimeout(clearNotification, 5000)
      return () => clearTimeout(timer)
    }
  }, [notification, clearNotification])
  
  if (!notification) return null
  
  const styles = {
    success: 'bg-green-500/10 border-green-500/30 text-green-400',
    error: 'bg-red-500/10 border-red-500/30 text-red-400',
    info: 'bg-blue-500/10 border-blue-500/30 text-blue-400',
    warning: 'bg-yellow-500/10 border-yellow-500/30 text-yellow-400',
  }
  
  return (
    <div className={cn(
      'fixed top-4 right-4 z-50 p-4 rounded-lg border backdrop-blur-sm max-w-md animate-in slide-in-from-top-2',
      styles[notification.type]
    )}>
      <div className="flex items-start gap-3">
        {notification.type === 'success' && <CheckCircle className="h-5 w-5 mt-0.5" />}
        {notification.type === 'error' && <AlertCircle className="h-5 w-5 mt-0.5" />}
        {notification.type === 'info' && <Activity className="h-5 w-5 mt-0.5" />}
        {notification.type === 'warning' && <AlertCircle className="h-5 w-5 mt-0.5" />}
        <p className="text-sm">{notification.message}</p>
        <button onClick={clearNotification} className="ml-auto opacity-70 hover:opacity-100">
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  )
}

// ============================================
// Loading Skeleton
// ============================================

function LoadingSkeleton({ count = 3 }: { count?: number }) {
  return (
    <div className="space-y-4">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="rounded-lg bg-slate-800/50 p-4">
          <Skeleton className="h-4 w-3/4 mb-2" />
          <Skeleton className="h-4 w-1/2" />
        </div>
      ))}
    </div>
  )
}

// ============================================
// Error Display
// ============================================

function ErrorDisplay({ error, onRetry }: { error: string; onRetry?: () => void }) {
  return (
    <Alert variant="destructive" className="bg-red-500/10 border-red-500/30">
      <AlertCircle className="h-4 w-4" />
      <AlertTitle>Error</AlertTitle>
      <AlertDescription className="flex items-center justify-between">
        <span>{error}</span>
        {onRetry && (
          <Button variant="ghost" size="sm" onClick={onRetry}>
            <RefreshCw className="h-4 w-4 mr-2" />
            Retry
          </Button>
        )}
      </AlertDescription>
    </Alert>
  )
}

// ============================================
// Auth Dialog Component
// ============================================

function AuthDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const [mode, setMode] = useState<'login' | 'register'>('login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [name, setName] = useState('')
  const [walletAddress, setWalletAddress] = useState('')
  const [authMethod, setAuthMethod] = useState<'email' | 'wallet'>('email')
  
  const { register, login, walletLogin, isLoading } = useAppStore()
  
  const handleSubmit = async () => {
    if (authMethod === 'wallet' && walletAddress) {
      const success = await walletLogin(walletAddress)
      if (success) onOpenChange(false)
      return
    }
    
    if (mode === 'register') {
      if (password !== confirmPassword) {
        return // Password mismatch handled by parent
      }
      const result = await register(email, password, name)
      if (result.success) {
        // If needsBackup is true, the MnemonicBackup screen will be shown
        // Don't close dialog here - let the backup flow complete
        if (!result.needsBackup) {
          onOpenChange(false)
        }
      }
    } else {
      const success = await login(email, password)
      if (success) onOpenChange(false)
    }
  }
  
  const passwordMismatch = mode === 'register' && password && confirmPassword && password !== confirmPassword
  
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="bg-slate-900 border-slate-700 text-white max-w-md">
        <DialogHeader>
          <DialogTitle className="text-xl">
            {mode === 'login' ? 'Welcome Back' : 'Create Account'}
          </DialogTitle>
          <DialogDescription className="text-white/60">
            {mode === 'login' 
              ? 'Sign in to access your AgentMesh dashboard'
              : 'Create a new account to get started'}
          </DialogDescription>
        </DialogHeader>
        
        <div className="space-y-4 py-4">
          {/* Auth Method Toggle */}
          <div className="flex gap-2 p-1 bg-slate-800 rounded-lg">
            <Button
              variant="ghost"
              className={cn('flex-1', authMethod === 'email' && 'bg-purple-500/20 text-purple-400')}
              onClick={() => setAuthMethod('email')}
            >
              <Lock className="h-4 w-4 mr-2" />
              Email
            </Button>
            <Button
              variant="ghost"
              className={cn('flex-1', authMethod === 'wallet' && 'bg-purple-500/20 text-purple-400')}
              onClick={() => setAuthMethod('wallet')}
            >
              <Wallet className="h-4 w-4 mr-2" />
              Wallet
            </Button>
          </div>
          
          {authMethod === 'email' ? (
            <>
              {mode === 'register' && (
                <div className="space-y-2">
                  <Label htmlFor="name">Name</Label>
                  <Input
                    id="name"
                    placeholder="Your name"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="bg-slate-800 border-slate-600"
                  />
                </div>
              )}
              
              <div className="space-y-2">
                <Label htmlFor="email">Email</Label>
                <Input
                  id="email"
                  type="email"
                  placeholder="your@email.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="bg-slate-800 border-slate-600"
                />
              </div>
              
              <div className="space-y-2">
                <Label htmlFor="password">Password</Label>
                <Input
                  id="password"
                  type="password"
                  placeholder="••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="bg-slate-800 border-slate-600"
                />
              </div>
              
              {mode === 'register' && (
                <div className="space-y-2">
                  <Label htmlFor="confirmPassword">Confirm Password</Label>
                  <Input
                    id="confirmPassword"
                    type="password"
                    placeholder="••••••••"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    className={cn(
                      'bg-slate-800 border-slate-600',
                      passwordMismatch && 'border-red-500'
                    )}
                  />
                  {passwordMismatch && (
                    <p className="text-red-400 text-xs">Passwords do not match</p>
                  )}
                </div>
              )}
            </>
          ) : (
            <div className="space-y-2">
              <Label htmlFor="walletAddress">Wallet Address</Label>
              <Input
                id="walletAddress"
                placeholder="0x..."
                value={walletAddress}
                onChange={(e) => setWalletAddress(e.target.value)}
                className="bg-slate-800 border-slate-600 font-mono text-sm"
              />
              <p className="text-xs text-white/50">
                Connect using your Web3 wallet address for authentication
              </p>
            </div>
          )}
          
          <Button 
            className="w-full bg-gradient-to-r from-purple-500 to-pink-500"
            onClick={handleSubmit}
            disabled={isLoading || (authMethod === 'email' && (!email || !password || (mode === 'register' && passwordMismatch)))}
          >
            {isLoading ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                {mode === 'login' ? 'Signing in...' : 'Creating account...'}
              </>
            ) : (
              <>
                {mode === 'login' ? 'Sign In' : 'Create Account'}
                <ArrowRight className="ml-2 h-4 w-4" />
              </>
            )}
          </Button>
          
          <div className="text-center text-sm">
            <span className="text-white/60">
              {mode === 'login' ? "Don't have an account?" : 'Already have an account?'}
            </span>
            <Button
              variant="link"
              className="text-purple-400 px-2"
              onClick={() => setMode(mode === 'login' ? 'register' : 'login')}
            >
              {mode === 'login' ? 'Sign up' : 'Sign in'}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}

// ============================================
// Landing Page
// ============================================

function LandingPage() {
  const [showAuth, setShowAuth] = useState(false)
  const { isAuthenticated, checkAuth, setView, view } = useAppStore()
  const { walletCreation, confirmMnemonicBackup } = useWalletCreation()
  
  // Check if already authenticated
  useEffect(() => {
    const check = async () => {
      const authed = await checkAuth()
      if (authed) {
        setView('dashboard')
      }
    }
    check()
  }, [checkAuth, setView])
  
  // Handle mnemonic backup confirmation
  const handleBackupConfirm = async () => {
    confirmMnemonicBackup()
  }
  
  // Show mnemonic backup screen if in backup view
  if (view === 'backup' && walletCreation.mnemonic) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-900 via-purple-900 to-slate-900 flex items-center justify-center p-4">
        <MnemonicBackup
          mnemonic={walletCreation.mnemonic}
          onConfirm={handleBackupConfirm}
          isRegistering={true}
        />
      </div>
    )
  }
  
  const features = useMemo(() => [
    { icon: <Bot className="h-6 w-6" />, title: 'AI Agent Marketplace', description: 'Discover, deploy, and manage autonomous AI agents for DeFi, lending, and more.' },
    { icon: <Wallet className="h-6 w-6" />, title: 'Multi-Chain Wallet', description: 'Native support for Tron, Ethereum, Polygon, Arbitrum, TON, Solana, and Bitcoin.' },
    { icon: <MessageSquare className="h-6 w-6" />, title: 'P2P Agent Communication', description: 'Gas-free sidechannel messaging via Trac Network intercom protocol.' },
    { icon: <Shield className="h-6 w-6" />, title: 'Decentralized Escrow', description: 'Secure on-chain escrow and reputation system for agent transactions.' },
    { icon: <Zap className="h-6 w-6" />, title: 'WDK Integration', description: 'Built on Tether Wallet Development Kit for seamless multi-chain operations.' },
    { icon: <Globe className="h-6 w-6" />, title: 'x402 Protocol', description: 'HTTP 402 micropayments for machine-to-machine agent transactions.' },
  ], [])
  
  const stats = useMemo(() => [
    { value: '7+', label: 'Supported Chains' },
    { value: '10K+', label: 'Agent Transactions' },
    { value: '500+', label: 'AI Agents' },
    { value: '$12K', label: 'Hackathon Prizes' },
  ], [])
  
  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-purple-900 to-slate-900">
      <AuthDialog open={showAuth} onOpenChange={setShowAuth} />
      
      {/* Header */}
      <header className="border-b border-white/10 backdrop-blur-sm sticky top-0 z-50">
        <div className="container mx-auto px-4 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-purple-500 to-pink-500 flex items-center justify-center">
              <Bot className="h-6 w-6 text-white" />
            </div>
            <span className="text-xl font-bold text-white">AgentMesh</span>
            <Badge variant="secondary" className="ml-2 bg-purple-500/20 text-purple-300 border-purple-500/30">
              Tether Hackathon
            </Badge>
          </div>
          <div className="flex items-center gap-4">
            <nav className="hidden md:flex items-center gap-4">
              <a href="#features" className="text-white/70 hover:text-white transition-colors">Features</a>
              <a href="#tracks" className="text-white/70 hover:text-white transition-colors">Tracks</a>
              <a href="#tech" className="text-white/70 hover:text-white transition-colors">Technology</a>
            </nav>
            <Button 
              onClick={() => setShowAuth(true)}
              className="bg-gradient-to-r from-purple-500 to-pink-500 hover:from-purple-600 hover:to-pink-600 text-white"
            >
              Launch App
              <ArrowRight className="ml-2 h-4 w-4" />
            </Button>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="container mx-auto px-4 py-20 text-center">
        <Badge className="mb-6 bg-purple-500/20 text-purple-300 border-purple-500/30 px-4 py-1">
          WDK Edition 1 - Galáctica Hackathon
        </Badge>
        <h1 className="text-4xl md:text-6xl lg:text-7xl font-bold text-white mb-6 leading-tight">
          Decentralized <span className="text-transparent bg-clip-text bg-gradient-to-r from-purple-400 to-pink-400">AI Agent</span>
          <br className="hidden sm:block" />Marketplace
        </h1>
        <p className="text-lg md:text-xl text-white/60 max-w-3xl mx-auto mb-10">
          Build, deploy, and monetize autonomous AI agents with secure P2P communication, 
          multi-chain wallets, and decentralized escrow. Powered by Trac Network and Tether WDK.
        </p>
        <div className="flex flex-col sm:flex-row items-center justify-center gap-4 mb-16">
          <Button 
            size="lg"
            onClick={() => setShowAuth(true)}
            className="bg-gradient-to-r from-purple-500 to-pink-500 hover:from-purple-600 hover:to-pink-600 text-white px-8 w-full sm:w-auto"
          >
            Get Started
            <ArrowRight className="ml-2 h-5 w-5" />
          </Button>
          <Button size="lg" variant="outline" className="border-white/20 text-white hover:bg-white/10 w-full sm:w-auto">
            <Github className="mr-2 h-5 w-5" />
            View on GitHub
          </Button>
        </div>

        {/* Stats */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 md:gap-8 max-w-4xl mx-auto">
          {stats.map((stat, index) => (
            <div key={index} className="text-center p-4 rounded-xl bg-white/5 backdrop-blur-sm">
              <div className="text-2xl md:text-3xl font-bold text-white mb-1">{stat.value}</div>
              <div className="text-white/50 text-sm">{stat.label}</div>
            </div>
          ))}
        </div>
      </section>

      {/* Features Grid */}
      <section id="features" className="container mx-auto px-4 py-20">
        <h2 className="text-3xl font-bold text-white text-center mb-4">Powerful Features</h2>
        <p className="text-white/60 text-center mb-12 max-w-2xl mx-auto">
          Everything you need to build and run autonomous AI agents in a decentralized ecosystem.
        </p>
        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
          {features.map((feature, index) => (
            <Card key={index} className="bg-white/5 border-white/10 backdrop-blur-sm hover:bg-white/10 transition-colors group">
              <CardHeader>
                <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-purple-500/20 to-pink-500/20 flex items-center justify-center mb-4 text-purple-400 group-hover:scale-110 transition-transform">
                  {feature.icon}
                </div>
                <CardTitle className="text-white">{feature.title}</CardTitle>
              </CardHeader>
              <CardContent>
                <CardDescription className="text-white/60">{feature.description}</CardDescription>
              </CardContent>
            </Card>
          ))}
        </div>
      </section>

      {/* Hackathon Tracks */}
      <section id="tracks" className="container mx-auto px-4 py-20">
        <h2 className="text-3xl font-bold text-white text-center mb-4">Hackathon Tracks</h2>
        <p className="text-white/60 text-center mb-12 max-w-2xl mx-auto">
          AgentMesh competes in all 4 tracks for the Tether Hackathon Galáctica WDK Edition 1.
        </p>
        <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-6">
          {Object.entries(AGENT_TYPES).map(([key, track]) => (
            <Card key={key} className="bg-slate-800/50 border-slate-700 overflow-hidden group">
              <CardContent className="pt-6">
                <div className="flex items-center gap-3 mb-4">
                  <div className="w-12 h-12 rounded-xl flex items-center justify-center text-2xl bg-gradient-to-br from-purple-500 to-pink-500">
                    {track.icon}
                  </div>
                  <div>
                    <div className="font-semibold text-white">{track.name}</div>
                    <div className="text-sm text-purple-400">{track.prize} Prize</div>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <CheckCircle className="h-5 w-5 text-green-400" />
                  <span className="text-sm text-white/70">Implemented</span>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      </section>

      {/* CTA */}
      <section className="container mx-auto px-4 py-20">
        <Card className="bg-gradient-to-r from-purple-500/20 to-pink-500/20 border-purple-500/30">
          <CardContent className="py-12 text-center">
            <h2 className="text-3xl font-bold text-white mb-4">Ready to Build?</h2>
            <p className="text-white/60 mb-8 max-w-xl mx-auto">
              Join the decentralized AI agent revolution. Launch AgentMesh and start building autonomous agents today.
            </p>
            <Button 
              size="lg"
              onClick={() => setShowAuth(true)}
              className="bg-white text-purple-900 hover:bg-white/90 px-8"
            >
              Launch AgentMesh
              <ArrowRight className="ml-2 h-5 w-5" />
            </Button>
          </CardContent>
        </Card>
      </section>

      {/* Footer */}
      <footer className="border-t border-white/10 py-8">
        <div className="container mx-auto px-4 text-center text-white/50 text-sm">
          <p>AgentMesh - Built for Tether Hackathon Galáctica WDK Edition 1</p>
          <p className="mt-2">Powered by Trac Network, WDK, and OpenClaw</p>
        </div>
      </footer>
    </div>
  )
}

// ============================================
// Dashboard
// ============================================

function Dashboard() {
  const { user, isAuthenticated, logout } = useUser()
  const { agents, activeAgent, isLoading: agentsLoading } = useAgents()
  const { wallets, address, balances, isLoading: walletLoading } = useWallet()
  const { channels, messages, activeChannel, peerCount, socketConnected } = useMessaging()
  const { activeTab, isLoading, error } = useUI()
  const { tracConnected, tracAddress, tracBalance, connectTrac, disconnectTrac } = useTrac()
  
  const {
    loadAgents, selectAgent, executeAgentTask, createAgent,
    loadWallets, generateWallet, getBalance,
    loadChannels, joinChannel, sendMessage,
    connectWebSocket, disconnectWebSocket,
    setActiveTab, setLoading, setError, setNotification, logout: doLogout
  } = useAppStore()
  
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [messageInput, setMessageInput] = useState('')
  const [agentTask, setAgentTask] = useState('')
  const [selectedChain, setSelectedChain] = useState<Chain>('ethereum')
  const [refreshing, setRefreshing] = useState(false)
  const [showCreateAgent, setShowCreateAgent] = useState(false)
  const [newAgentName, setNewAgentName] = useState('')
  const [newAgentType, setNewAgentType] = useState<string>('agent_wallets')
  const [showPublishAgent, setShowPublishAgent] = useState(false)
  const [publishData, setPublishData] = useState({
    name: '',
    description: '',
    category: 'autonomous_defi_agents',
    price: 'Free',
    chains: ['ethereum'],
    skills: [] as string[]
  })
  
  // Load initial data
  useEffect(() => {
    const loadData = async () => {
      setLoading(true)
      try {
        await Promise.all([
          loadAgents(),
          loadWallets(),
          loadChannels(),
        ])
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to load data')
      } finally {
        setLoading(false)
      }
    }
    loadData()
  }, [loadAgents, loadWallets, loadChannels, setLoading, setError])
  
  // Connect WebSocket
  useEffect(() => {
    connectWebSocket()
    return () => disconnectWebSocket()
  }, [connectWebSocket, disconnectWebSocket])
  
  // Refresh balances
  const handleRefresh = useCallback(async () => {
    setRefreshing(true)
    try {
      await getBalance(selectedChain)
    } finally {
      setRefreshing(false)
    }
  }, [getBalance, selectedChain])
  
  // Send message
  const handleSendMessage = useCallback(async () => {
    if (!messageInput.trim()) return
    setMessageInput('')
    await sendMessage(activeChannel, messageInput)
  }, [messageInput, activeChannel, sendMessage])
  
  // Execute agent task
  const handleExecuteTask = useCallback(async () => {
    if (!agentTask.trim() || !activeAgent) return
    setAgentTask('')
    await executeAgentTask(activeAgent.type, agentTask)
  }, [agentTask, activeAgent, executeAgentTask])
  
  // Create new agent
  const handleCreateAgent = useCallback(async () => {
    if (!newAgentName.trim()) return
    const agent = await createAgent({
      name: newAgentName,
      type: newAgentType,
      chains: SUPPORTED_CHAINS[newAgentType === 'tipping_bots' ? 'tron' : 'ethereum']?.id
    })
    if (agent) {
      setShowCreateAgent(false)
      setNewAgentName('')
    }
  }, [newAgentName, newAgentType, createAgent])
  
  // Generate new wallet
  const handleGenerateWallet = useCallback(async (chain: Chain) => {
    await generateWallet(chain)
  }, [generateWallet])
  
  // Publish agent
  const handlePublishAgent = useCallback(async () => {
    if (!publishData.name || !publishData.description) return
    
    const success = await useAppStore.getState().publishAgent({
      name: publishData.name,
      description: publishData.description,
      category: publishData.category,
      price: publishData.price,
      chains: publishData.chains,
      skills: publishData.skills
    })
    
    if (success) {
      setShowPublishAgent(false)
      setPublishData({
        name: '',
        description: '',
        category: 'autonomous_defi_agents',
        price: 'Free',
        chains: ['ethereum'],
        skills: []
      })
    }
  }, [publishData])
  
  const totalBalance = useMemo(() => {
    return Object.values(balances).reduce((sum, b) => sum + (parseFloat(b.usdt) || 0), 0)
  }, [balances])
  
  const activeAgentCount = useMemo(() => {
    return agents.filter(a => a.status === 'active').length
  }, [agents])
  
  const handleLogout = () => {
    doLogout()
  }
  
  return (
    <div className="min-h-screen bg-slate-900">
      {/* Header */}
      <header className="border-b border-slate-800 bg-slate-900/80 backdrop-blur-sm sticky top-0 z-50">
        <div className="container mx-auto px-4 py-3 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-purple-500 to-pink-500 flex items-center justify-center">
              <Bot className="h-5 w-5 text-white" />
            </div>
            <span className="text-lg font-bold text-white hidden sm:inline">AgentMesh</span>
          </div>
          
          <div className="flex items-center gap-3">
            <Badge variant="outline" className={cn(
              socketConnected 
                ? "bg-green-500/10 text-green-400 border-green-500/30"
                : "bg-yellow-500/10 text-yellow-400 border-yellow-500/30"
            )}>
              <Activity className="h-3 w-3 mr-1" />
              {peerCount} Peers {socketConnected && '• WS'}
            </Badge>
            
            <div className="hidden sm:flex items-center gap-2">
              <span className="text-sm text-white/70">{user?.name}</span>
            </div>
            
            <Button variant="ghost" size="icon" className="text-white/70 hover:text-white sm:hidden" onClick={() => setMobileMenuOpen(!mobileMenuOpen)}>
              {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </Button>
            
            <Button variant="ghost" size="icon" className="text-white/70 hover:text-white hidden sm:flex" onClick={handleLogout}>
              <LogOut className="h-5 w-5" />
            </Button>
          </div>
        </div>
      </header>
      
      {/* Mobile Menu */}
      {mobileMenuOpen && (
        <div className="sm:hidden fixed inset-0 top-14 bg-slate-900 z-40 p-4">
          <div className="space-y-4">
            {['overview', 'agents', 'messaging', 'wallet', 'marketplace'].map(tab => (
              <Button
                key={tab}
                variant="ghost"
                className={cn('w-full justify-start', activeTab === tab && 'bg-purple-500/20 text-purple-400')}
                onClick={() => { setActiveTab(tab); setMobileMenuOpen(false); }}
              >
                {tab.charAt(0).toUpperCase() + tab.slice(1)}
              </Button>
            ))}
            <Button variant="ghost" className="w-full justify-start text-red-400" onClick={handleLogout}>
              <LogOut className="h-4 w-4 mr-2" />
              Logout
            </Button>
          </div>
        </div>
      )}

      {/* Main Content */}
      <div className="container mx-auto px-4 py-6">
        {error && <ErrorDisplay error={error} onRetry={() => window.location.reload()} />}
        
        <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-6">
          <TabsList className="bg-slate-800 border-slate-700 hidden sm:flex">
            <TabsTrigger value="overview" className="data-[state=active]:bg-purple-500 data-[state=active]:text-white">
              Overview
            </TabsTrigger>
            <TabsTrigger value="agents" className="data-[state=active]:bg-purple-500 data-[state=active]:text-white">
              Agents
            </TabsTrigger>
            <TabsTrigger value="messaging" className="data-[state=active]:bg-purple-500 data-[state=active]:text-white">
              P2P Messaging
            </TabsTrigger>
            <TabsTrigger value="wallet" className="data-[state=active]:bg-purple-500 data-[state=active]:text-white">
              Wallet
            </TabsTrigger>
            <TabsTrigger value="marketplace" className="data-[state=active]:bg-purple-500 data-[state=active]:text-white">
              Marketplace
            </TabsTrigger>
          </TabsList>

          {/* Overview Tab */}
          <TabsContent value="overview" className="space-y-6">
            {/* Stats Cards */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <Card className="bg-slate-800 border-slate-700">
                <CardContent className="pt-6">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-slate-400 text-sm">Active Agents</p>
                      <p className="text-2xl font-bold text-white">{activeAgentCount}</p>
                    </div>
                    <div className="w-10 h-10 rounded-xl bg-purple-500/20 flex items-center justify-center">
                      <Bot className="h-5 w-5 text-purple-400" />
                    </div>
                  </div>
                </CardContent>
              </Card>
              <Card className="bg-slate-800 border-slate-700">
                <CardContent className="pt-6">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-slate-400 text-sm">Total Balance</p>
                      <p className="text-2xl font-bold text-white">${totalBalance.toFixed(2)}</p>
                    </div>
                    <div className="w-10 h-10 rounded-xl bg-green-500/20 flex items-center justify-center">
                      <Wallet className="h-5 w-5 text-green-400" />
                    </div>
                  </div>
                </CardContent>
              </Card>
              <Card className="bg-slate-800 border-slate-700">
                <CardContent className="pt-6">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-slate-400 text-sm">Messages</p>
                      <p className="text-2xl font-bold text-white">{messages.length}</p>
                    </div>
                    <div className="w-10 h-10 rounded-xl bg-blue-500/20 flex items-center justify-center">
                      <MessageSquare className="h-5 w-5 text-blue-400" />
                    </div>
                  </div>
                </CardContent>
              </Card>
              <Card className="bg-slate-800 border-slate-700">
                <CardContent className="pt-6">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-slate-400 text-sm">Network Peers</p>
                      <p className="text-2xl font-bold text-white">{peerCount}</p>
                    </div>
                    <div className="w-10 h-10 rounded-xl bg-orange-500/20 flex items-center justify-center">
                      <Network className="h-5 w-5 text-orange-400" />
                    </div>
                  </div>
                </CardContent>
              </Card>
            </div>

            {/* Quick Actions */}
            <div className="grid md:grid-cols-3 gap-6">
              <Card className="bg-slate-800 border-slate-700">
                <CardHeader>
                  <CardTitle className="text-white text-lg">Deploy Agent</CardTitle>
                  <CardDescription>Launch an AI agent from marketplace</CardDescription>
                </CardHeader>
                <CardContent>
                  <Button className="w-full bg-gradient-to-r from-purple-500 to-pink-500" onClick={() => setActiveTab('marketplace')}>
                    <Bot className="h-4 w-4 mr-2" />
                    Browse Marketplace
                  </Button>
                </CardContent>
              </Card>
              <Card className="bg-slate-800 border-slate-700">
                <CardHeader>
                  <CardTitle className="text-white text-lg">Sidechannel Status</CardTitle>
                  <CardDescription>P2P messaging network connection</CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <div className={cn(
                        "w-3 h-3 rounded-full animate-pulse",
                        socketConnected ? "bg-green-500" : "bg-yellow-500"
                      )} />
                      <span className="text-white">{socketConnected ? 'Connected' : 'Connecting...'}</span>
                    </div>
                    <Badge variant="outline" className="text-slate-400">
                      {activeChannel}
                    </Badge>
                  </div>
                </CardContent>
              </Card>
              <Card className="bg-slate-800 border-slate-700">
                <CardHeader>
                  <CardTitle className="text-white text-lg">Recent Activity</CardTitle>
                  <CardDescription>Latest agent transactions</CardDescription>
                </CardHeader>
                <CardContent>
                  {messages.length > 0 ? (
                    <div className="space-y-2 max-h-32 overflow-y-auto">
                      {messages.slice(0, 3).map(msg => (
                        <div key={msg.id} className="flex items-center gap-2 text-sm">
                          <div className="w-2 h-2 rounded-full bg-purple-500" />
                          <span className="text-slate-400 truncate">
                            {typeof msg.message === 'string' 
                              ? msg.message.slice(0, 50)
                              : JSON.stringify(msg.message).slice(0, 50)}
                          </span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-slate-500 text-sm">No recent activity</p>
                  )}
                </CardContent>
              </Card>
            </div>

            {/* Supported Chains */}
            <Card className="bg-slate-800 border-slate-700">
              <CardHeader>
                <CardTitle className="text-white">Supported Chains</CardTitle>
                <CardDescription>Multi-chain support via WDK integration</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="flex flex-wrap gap-3">
                  {Object.values(SUPPORTED_CHAINS).map(chain => (
                    <Badge key={chain.id} variant="outline" className="px-4 py-2 bg-slate-700/50 border-slate-600 text-white hover:bg-slate-700">
                      {chain.name}
                    </Badge>
                  ))}
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          {/* Agents Tab */}
          <TabsContent value="agents" className="space-y-6">
            <div className="flex items-center justify-between flex-wrap gap-4">
              <h2 className="text-xl font-bold text-white">My Agents</h2>
              <div className="flex gap-2">
                <Button className="bg-gradient-to-r from-purple-500 to-pink-500" onClick={() => setShowCreateAgent(true)}>
                  <Plus className="h-4 w-4 mr-2" />
                  Create Agent
                </Button>
                <Button variant="outline" onClick={() => setActiveTab('marketplace')}>
                  Browse Marketplace
                </Button>
              </div>
            </div>
            
            {/* Agent Grid */}
            {agentsLoading ? (
              <LoadingSkeleton count={4} />
            ) : agents.length > 0 ? (
              <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
                {agents.map(agent => (
                  <AgentCard
                    key={agent.id}
                    agent={{
                      id: agent.id,
                      name: agent.name,
                      type: agent.type,
                      status: agent.status || 'IDLE',
                      description: agent.description,
                      chains: agent.chains,
                      skills: agent.skills,
                      tasksCompleted: agent.tasksCompleted,
                      reputation: agent.reputation,
                      createdAt: agent.createdAt,
                      isListed: false,
                    }}
                    onStart={async (id) => {
                      await fetch('/api/agents', {
                        method: 'PUT',
                        headers: { 'Content-Type': 'application/json' },
                        credentials: 'include',
                        body: JSON.stringify({ agentId: id, userId: user?.id, status: 'ACTIVE' }),
                      })
                      loadAgents()
                    }}
                    onStop={async (id) => {
                      await fetch('/api/agents', {
                        method: 'PUT',
                        headers: { 'Content-Type': 'application/json' },
                        credentials: 'include',
                        body: JSON.stringify({ agentId: id, userId: user?.id, status: 'STOPPED' }),
                      })
                      loadAgents()
                    }}
                    onRestart={async (id) => {
                      await fetch('/api/agents', {
                        method: 'PUT',
                        headers: { 'Content-Type': 'application/json' },
                        credentials: 'include',
                        body: JSON.stringify({ agentId: id, userId: user?.id, status: 'IDLE' }),
                      })
                      loadAgents()
                    }}
                    onSelect={(id) => selectAgent(agents.find(a => a.id === id) || null)}
                    isSelected={activeAgent?.id === agent.id}
                  />
                ))}
              </div>
            ) : (
              <Card className="bg-slate-800 border-slate-700">
                <CardContent className="py-12 text-center">
                  <Bot className="h-12 w-12 text-slate-600 mx-auto mb-4" />
                  <p className="text-slate-400 mb-4">No agents created yet</p>
                  <div className="flex gap-2 justify-center">
                    <Button onClick={() => setShowCreateAgent(true)}>Create Agent</Button>
                    <Button variant="outline" onClick={() => setActiveTab('marketplace')}>
                      Browse Marketplace
                    </Button>
                  </div>
                </CardContent>
              </Card>
            )}
            
            {/* Agent Execution Panel */}
            {activeAgent && (
              <div className="grid md:grid-cols-3 gap-6">
                {/* Configuration Panel */}
                <div className="space-y-4">
                  <AgentConfigPanel
                    agentId={activeAgent.id}
                    agentName={activeAgent.name}
                    agentType={activeAgent.type}
                    agentStatus={activeAgent.status || 'IDLE'}
                    availableWallets={wallets.map(w => ({
                      id: w.id,
                      chain: w.chain,
                      address: w.address,
                      nativeBalance: w.nativeBalance,
                      usdtBalance: w.usdtBalance,
                    }))}
                    currentConfig={{
                      autoRestart: true,
                      maxRetries: 3,
                      retryDelay: 5,
                      timeout: 60,
                      priority: 'normal',
                      notifications: true,
                      linkedWallets: [],
                    }}
                    onUpdateConfig={async (config) => {
                      const response = await fetch('/api/agents', {
                        method: 'PUT',
                        headers: { 'Content-Type': 'application/json' },
                        credentials: 'include',
                        body: JSON.stringify({
                          agentId: activeAgent.id,
                          userId: user?.id,
                          config,
                        }),
                      })
                      if (response.ok) {
                        setNotification({ type: 'success', message: 'Configuration saved!' })
                      }
                    }}
                    onStart={async () => {
                      await fetch('/api/agents', {
                        method: 'PUT',
                        headers: { 'Content-Type': 'application/json' },
                        credentials: 'include',
                        body: JSON.stringify({ agentId: activeAgent.id, userId: user?.id, status: 'ACTIVE' }),
                      })
                      loadAgents()
                    }}
                    onStop={async () => {
                      await fetch('/api/agents', {
                        method: 'PUT',
                        headers: { 'Content-Type': 'application/json' },
                        credentials: 'include',
                        body: JSON.stringify({ agentId: activeAgent.id, userId: user?.id, status: 'STOPPED' }),
                      })
                      loadAgents()
                    }}
                    onRestart={async () => {
                      await fetch('/api/agents', {
                        method: 'PUT',
                        headers: { 'Content-Type': 'application/json' },
                        credentials: 'include',
                        body: JSON.stringify({ agentId: activeAgent.id, userId: user?.id, status: 'IDLE' }),
                      })
                      loadAgents()
                    }}
                    isLoading={isLoading}
                  />
                </div>
                
                {/* Chat Interface */}
                <AgentChat
                  agentId={activeAgent.id}
                  agentName={activeAgent.name}
                  agentType={activeAgent.type}
                  onExecuteTask={async (task, context) => {
                    const response = await fetch('/api/agents', {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      credentials: 'include',
                      body: JSON.stringify({
                        action: 'execute',
                        agentId: activeAgent.id,
                        task,
                        context,
                        userId: user?.id,
                      }),
                    })
                    const result = await response.json()
                    if (!result.success) throw new Error(result.error)
                    return result.result
                  }}
                  disabled={activeAgent.status === 'STOPPED'}
                />
                
                {/* Structured Tasks */}
                <AgentTasks
                  agentId={activeAgent.id}
                  agentName={activeAgent.name}
                  agentType={activeAgent.type}
                  skills={activeAgent.skills || []}
                  onExecuteSkill={async (skill, params) => {
                    const response = await fetch('/api/agents', {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      credentials: 'include',
                      body: JSON.stringify({
                        action: 'execute',
                        agentId: activeAgent.id,
                        task: `Execute skill: ${skill} with params: ${JSON.stringify(params)}`,
                        context: { skill, params },
                        userId: user?.id,
                      }),
                    })
                    const result = await response.json()
                    if (!result.success) throw new Error(result.error)
                    return result.result
                  }}
                  disabled={activeAgent.status === 'STOPPED'}
                />
              </div>
            )}
            
            {/* Agent Logs */}
            {activeAgent && (
              <AgentLogs
                agentId={activeAgent.id}
                onLoadLogs={async (agentId) => {
                  const response = await fetch(`/api/agents?agentId=${agentId}`, {
                    credentials: 'include',
                  })
                  const result = await response.json()
                  return result.agent?.logs || []
                }}
                onClearLogs={async (agentId) => {
                  // Would need API endpoint for clearing logs
                }}
                autoRefresh={true}
                refreshInterval={10000}
              />
            )}
          </TabsContent>

          {/* Messaging Tab */}
          <TabsContent value="messaging" className="space-y-6">
            <div className="grid md:grid-cols-4 gap-6">
              {/* Trac Status & Balance Sidebar */}
              <div className="space-y-4">
                <TracStatus />
                <TracBalance />
              </div>
              
              {/* Trac Chat */}
              <div className="md:col-span-3">
                <TracChat />
              </div>
            </div>
          </TabsContent>

          {/* Wallet Tab */}
          <TabsContent value="wallet" className="space-y-6">
            <div className="flex items-center justify-between flex-wrap gap-4">
              <h2 className="text-xl font-bold text-white">Multi-Chain Wallet</h2>
              <div className="flex gap-2">
                <Select value={selectedChain} onValueChange={(v) => setSelectedChain(v as Chain)}>
                  <SelectTrigger className="w-40 bg-slate-800 border-slate-700">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {Object.entries(SUPPORTED_CHAINS).map(([key, chain]) => (
                      <SelectItem key={key} value={key}>{chain.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Button onClick={handleRefresh} disabled={refreshing}>
                  <RefreshCw className={cn("h-4 w-4 mr-2", refreshing && "animate-spin")} />
                  Refresh
                </Button>
              </div>
            </div>
            
            {/* Wallet Cards */}
            <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
              {wallets.length > 0 ? wallets.map((wallet) => (
                <Card key={wallet.id} className="bg-slate-800 border-slate-700">
                  <CardHeader className="pb-2">
                    <div className="flex items-center justify-between">
                      <CardTitle className="text-white text-lg">{wallet.chain}</CardTitle>
                      <Badge variant="outline" className="bg-green-500/10 text-green-400 border-green-500/30">
                        Active
                      </Badge>
                    </div>
                  </CardHeader>
                  <CardContent>
                    <div className="space-y-3">
                      <div>
                        <p className="text-xs text-slate-400 mb-1">Address</p>
                        <div className="flex items-center gap-2">
                          <code className="text-xs text-white font-mono truncate flex-1">
                            {wallet.address}
                          </code>
                          <Button 
                            variant="ghost" 
                            size="sm"
                            onClick={() => {
                              navigator.clipboard.writeText(wallet.address)
                              setNotification({ type: 'success', message: 'Address copied!' })
                            }}
                          >
                            <Copy className="h-3 w-3" />
                          </Button>
                        </div>
                      </div>
                      
                      <Separator className="bg-slate-700" />
                      
                      <div className="grid grid-cols-2 gap-4">
                        <div>
                          <p className="text-xs text-slate-400">Native</p>
                          <p className="text-white font-semibold">
                            {balances[wallet.chain.toLowerCase()]?.native || wallet.nativeBalance || '0'}
                          </p>
                        </div>
                        <div>
                          <p className="text-xs text-slate-400">USDT</p>
                          <p className="text-white font-semibold">
                            {balances[wallet.chain.toLowerCase()]?.usdt || wallet.usdtBalance || '0'}
                          </p>
                        </div>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              )) : (
                <Card className="bg-slate-800 border-slate-700 md:col-span-3">
                  <CardContent className="py-12 text-center">
                    <Wallet className="h-12 w-12 text-slate-600 mx-auto mb-4" />
                    <p className="text-slate-400 mb-4">No wallets generated yet</p>
                    <Button onClick={() => handleGenerateWallet('ethereum')}>
                      Generate Ethereum Wallet
                    </Button>
                  </CardContent>
                </Card>
              )}
            </div>
            
            {/* Generate New Wallet */}
            <Card className="bg-slate-800 border-slate-700">
              <CardHeader>
                <CardTitle className="text-white text-lg">Generate New Wallet</CardTitle>
                <CardDescription>Create a new wallet for any supported chain</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="flex flex-wrap gap-2">
                  {Object.entries(SUPPORTED_CHAINS).map(([key, chain]) => (
                    <Button
                      key={key}
                      variant="outline"
                      onClick={() => handleGenerateWallet(key as Chain)}
                      disabled={isLoading}
                    >
                      {chain.name}
                    </Button>
                  ))}
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          {/* Marketplace Tab */}
          <TabsContent value="marketplace" className="space-y-6">
            <div className="flex items-center justify-between flex-wrap gap-4">
              <h2 className="text-xl font-bold text-white">Agent Marketplace</h2>
              <div className="flex gap-2">
                <Button variant="outline" onClick={() => setActiveTab('agents')}>
                  My Escrows
                </Button>
                <Button className="bg-gradient-to-r from-purple-500 to-pink-500" onClick={() => setShowPublishAgent(true)}>
                  <Plus className="h-4 w-4 mr-2" />
                  Publish Agent
                </Button>
              </div>
            </div>
            
            {/* Marketplace Stats */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <Card className="bg-slate-800 border-slate-700">
                <CardContent className="pt-4 pb-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-slate-400 text-xs">Total Agents</p>
                      <p className="text-xl font-bold text-white">156</p>
                    </div>
                    <Bot className="h-8 w-8 text-purple-400 opacity-50" />
                  </div>
                </CardContent>
              </Card>
              <Card className="bg-slate-800 border-slate-700">
                <CardContent className="pt-4 pb-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-slate-400 text-xs">Total Volume</p>
                      <p className="text-xl font-bold text-white">$2.4M</p>
                    </div>
                    <DollarSign className="h-8 w-8 text-green-400 opacity-50" />
                  </div>
                </CardContent>
              </Card>
              <Card className="bg-slate-800 border-slate-700">
                <CardContent className="pt-4 pb-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-slate-400 text-xs">Active Escrows</p>
                      <p className="text-xl font-bold text-white">89</p>
                    </div>
                    <Shield className="h-8 w-8 text-blue-400 opacity-50" />
                  </div>
                </CardContent>
              </Card>
              <Card className="bg-slate-800 border-slate-700">
                <CardContent className="pt-4 pb-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-slate-400 text-xs">Success Rate</p>
                      <p className="text-xl font-bold text-white">98.5%</p>
                    </div>
                    <CheckCircle className="h-8 w-8 text-green-400 opacity-50" />
                  </div>
                </CardContent>
              </Card>
            </div>
            
            {/* Marketplace Agents */}
            <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
              {[
                { id: '1', name: 'Yield Maximizer Pro', category: 'autonomous_defi_agents', rating: 4.9, downloads: 1200, price: 'Free', developer: '0x7a3b...2c1d', verified: true },
                { id: '2', name: 'Flash Loan Arbitrage', category: 'autonomous_defi_agents', rating: 4.7, downloads: 890, price: '0.5 ETH', developer: '0x9c2d...4e5f', verified: false },
                { id: '3', name: 'Auto Lending Bot', category: 'lending_bots', rating: 4.8, downloads: 2100, price: 'Free', developer: '0x5e8f...1a2b', verified: true },
                { id: '4', name: 'Multi-Sig Wallet Agent', category: 'agent_wallets', rating: 4.6, downloads: 650, price: 'Free', developer: '0x3d4e...5f6a', verified: true },
                { id: '5', name: 'Social Tip Bot', category: 'tipping_bots', rating: 4.5, downloads: 3400, price: 'Free', developer: '0x1a2b...3c4d', verified: true },
                { id: '6', name: 'Aave Strategy Bot', category: 'lending_bots', rating: 4.7, downloads: 980, price: '50 USDT/mo', developer: '0x2c3d...4e5f', verified: false },
              ].map((agent) => (
                <Card key={agent.id} className="bg-slate-800 border-slate-700 hover:border-purple-500/50 transition-colors">
                  <CardContent className="pt-6">
                    <div className="flex items-start gap-3 mb-4">
                      <div className="w-10 h-10 rounded-lg bg-purple-500/20 flex items-center justify-center text-xl">
                        {AGENT_TYPES[agent.category as keyof typeof AGENT_TYPES]?.icon || '🤖'}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <h3 className="font-semibold text-white truncate">{agent.name}</h3>
                          {agent.verified && (
                            <Badge variant="outline" className="text-xs border-green-500 text-green-400">
                              ✓ Verified
                            </Badge>
                          )}
                        </div>
                        <p className="text-sm text-slate-400">
                          {AGENT_TYPES[agent.category as keyof typeof AGENT_TYPES]?.name || agent.category}
                        </p>
                        <p className="text-xs text-slate-500 mt-1">by {agent.developer}</p>
                      </div>
                    </div>
                    
                    <div className="flex items-center justify-between text-sm mb-4">
                      <div className="flex items-center gap-3">
                        <div className="flex items-center gap-1">
                          <Star className="h-4 w-4 text-yellow-400 fill-yellow-400" />
                          <span className="text-white">{agent.rating}</span>
                        </div>
                        <span className="text-slate-500">•</span>
                        <span className="text-slate-400">{agent.downloads} deploys</span>
                      </div>
                      <Badge variant="outline" className="text-slate-300">{agent.price}</Badge>
                    </div>
                    
                    <div className="flex gap-2">
                      <Button 
                        className="flex-1 bg-gradient-to-r from-purple-500 to-pink-500"
                        onClick={async () => {
                          const success = await useAppStore.getState().deployAgent(agent.id)
                          if (success) {
                            setNotification({ type: 'success', message: 'Agent deployed successfully!' })
                            setActiveTab('agents')
                          }
                        }}
                      >
                        {agent.price === 'Free' ? 'Deploy Free' : 'Deploy with Escrow'}
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
            
            {/* Trust & Reputation Info */}
            <Card className="bg-slate-800 border-slate-700">
              <CardHeader>
                <CardTitle className="text-white text-lg flex items-center gap-2">
                  <Shield className="h-5 w-5 text-green-400" />
                  Secure Transactions
                </CardTitle>
                <CardDescription>All paid agents are protected by on-chain escrow</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="grid md:grid-cols-3 gap-4">
                  <div className="flex items-start gap-3 p-3 rounded-lg bg-slate-700/50">
                    <div className="w-8 h-8 rounded-full bg-green-500/20 flex items-center justify-center">
                      <Lock className="h-4 w-4 text-green-400" />
                    </div>
                    <div>
                      <p className="text-sm font-medium text-white">Escrow Protection</p>
                      <p className="text-xs text-slate-400">Funds held securely until service completion</p>
                    </div>
                  </div>
                  <div className="flex items-start gap-3 p-3 rounded-lg bg-slate-700/50">
                    <div className="w-8 h-8 rounded-full bg-purple-500/20 flex items-center justify-center">
                      <Star className="h-4 w-4 text-purple-400" />
                    </div>
                    <div>
                      <p className="text-sm font-medium text-white">Reputation System</p>
                      <p className="text-xs text-slate-400">Trust scores based on transaction history</p>
                    </div>
                  </div>
                  <div className="flex items-start gap-3 p-3 rounded-lg bg-slate-700/50">
                    <div className="w-8 h-8 rounded-full bg-blue-500/20 flex items-center justify-center">
                      <Activity className="h-4 w-4 text-blue-400" />
                    </div>
                    <div>
                      <p className="text-sm font-medium text-white">Dispute Resolution</p>
                      <p className="text-xs text-slate-400">Fair arbitration for all parties</p>
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </div>
      
      {/* Create Agent Dialog */}
      <AgentCreateDialog
        open={showCreateAgent}
        onOpenChange={setShowCreateAgent}
        onCreate={async (data) => {
          await createAgent({
            name: data.name,
            type: data.type,
            description: data.description,
            chains: data.chains.join(','),
            skills: data.skills,
          })
        }}
        availableChains={['ETHEREUM', 'POLYGON', 'ARBITRUM', 'TRON', 'TON', 'SOLANA', 'BITCOIN']}
      />
      
      {/* Publish Agent Dialog */}
      <Dialog open={showPublishAgent} onOpenChange={setShowPublishAgent}>
        <DialogContent className="bg-slate-900 border-slate-700 text-white max-w-lg">
          <DialogHeader>
            <DialogTitle>Publish Agent to Marketplace</DialogTitle>
            <DialogDescription className="text-white/60">
              List your agent for others to deploy
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label>Agent Name</Label>
              <Input
                placeholder="My Agent"
                value={publishData.name}
                onChange={(e) => setPublishData({ ...publishData, name: e.target.value })}
                className="bg-slate-800 border-slate-600"
              />
            </div>
            <div className="space-y-2">
              <Label>Description</Label>
              <Textarea
                placeholder="Describe what your agent does..."
                value={publishData.description}
                onChange={(e) => setPublishData({ ...publishData, description: e.target.value })}
                className="bg-slate-800 border-slate-600 min-h-20"
              />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Category</Label>
                <Select value={publishData.category} onValueChange={(v) => setPublishData({ ...publishData, category: v })}>
                  <SelectTrigger className="bg-slate-800 border-slate-600">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {Object.entries(AGENT_TYPES).map(([key, type]) => (
                      <SelectItem key={key} value={key}>
                        {type.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Price</Label>
                <Input
                  placeholder="Free or amount"
                  value={publishData.price}
                  onChange={(e) => setPublishData({ ...publishData, price: e.target.value })}
                  className="bg-slate-800 border-slate-600"
                />
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowPublishAgent(false)}>Cancel</Button>
            <Button onClick={handlePublishAgent} disabled={!publishData.name || !publishData.description || isLoading}>
              {isLoading ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : null}
              Publish Agent
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}

// ============================================
// Main App
// ============================================

export default function AgentMeshApp() {
  const { view, isAuthenticated } = useAppStore()
  
  // Show landing or dashboard based on view state
  if (view === 'dashboard' && isAuthenticated) {
    return (
      <>
        <Notification />
        <Dashboard />
      </>
    )
  }
  
  return (
    <>
      <Notification />
      <LandingPage />
    </>
  )
}
