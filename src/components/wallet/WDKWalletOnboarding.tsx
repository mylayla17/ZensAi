'use client'

import React, { useState, useEffect, useCallback } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Badge } from '@/components/ui/badge'
import { 
  Wallet, 
  Copy, 
  Check, 
  RefreshCw, 
  Shield, 
  AlertTriangle,
  ArrowRight,
  Eye,
  EyeOff,
  Key,
  Link2,
  Zap
} from 'lucide-react'
import { toast } from '@/hooks/use-toast'

interface WalletData {
  id: string
  mnemonic: string
  addresses: Record<string, string>
  createdAt: number
  type: 'user' | 'agent'
}

interface Balance {
  asset: string
  balance: string
}

const CHAIN_CONFIGS = {
  polygon: {
    chain: 'polygon',
    rpcUrl: 'https://rpc-amoy.polygon.technology',
    usdtAddress: '0x0CE3debb9Ff5975C9617e6276f020E7fDdE249B6',
    chainId: 80002,
    explorerUrl: 'https://amoy.polygonscan.com'
  },
  arbitrum: {
    chain: 'arbitrum',
    rpcUrl: 'https://sepolia-rollup.arbitrum.io/rpc',
    usdtAddress: '0xe6B817E3bf3a97fFf5037855DADAd7328c7876e4',
    chainId: 421614,
    explorerUrl: 'https://sepolia.arbiscan.io'
  },
  ethereum: {
    chain: 'ethereum',
    rpcUrl: 'https://eth-sepolia.public.blastapi.io',
    usdtAddress: '0x7169D38820dfd117C3FA1f22a697dBA58d90BA06',
    chainId: 11155111,
    explorerUrl: 'https://sepolia.etherscan.io'
  }
}

export function WDKWalletOnboarding({ onWalletCreated, onWalletConnected }: {
  onWalletCreated?: (wallet: WalletData) => void
  onWalletConnected?: (wallet: WalletData) => void
}) {
  const [step, setStep] = useState(1)
  const [wallet, setWallet] = useState<WalletData | null>(null)
  const [mnemonicInput, setMnemonicInput] = useState('')
  const [showMnemonic, setShowMnemonic] = useState(false)
  const [copied, setCopied] = useState(false)
  const [balances, setBalances] = useState<Balance[]>([])
  const [loading, setLoading] = useState(false)
  const [selectedChain, setSelectedChain] = useState('polygon')
  const [agreeTerms, setAgreeTerms] = useState(false)

  const handleCreateWallet = async () => {
    setLoading(true)
    try {
      // Call API to create wallet
      const response = await fetch('/api/wallet/create', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type: 'user' })
      })
      
      if (!response.ok) throw new Error('Failed to create wallet')
      
      const newWallet = await response.json()
      setWallet(newWallet)
      setStep(3)
      onWalletCreated?.(newWallet)
    } catch (error: any) {
      toast({
        title: 'Error',
        description: error.message || 'Failed to create wallet',
        variant: 'destructive'
      })
    } finally {
      setLoading(false)
    }
  }

  const handleImportWallet = async () => {
    if (!mnemonicInput.trim()) {
      toast({
        title: 'Error',
        description: 'Please enter your mnemonic phrase',
        variant: 'destructive'
      })
      return
    }

    setLoading(true)
    try {
      const response = await fetch('/api/wallet/import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mnemonic: mnemonicInput.trim() })
      })
      
      if (!response.ok) throw new Error('Failed to import wallet')
      
      const importedWallet = await response.json()
      setWallet(importedWallet)
      setStep(4)
      onWalletConnected?.(importedWallet)
    } catch (error: any) {
      toast({
        title: 'Error',
        description: error.message || 'Failed to import wallet',
        variant: 'destructive'
      })
    } finally {
      setLoading(false)
    }
  }

  const handleConfirmBackup = () => {
    if (!agreeTerms) {
      toast({
        title: 'Please confirm',
        description: 'You must confirm you have backed up your mnemonic',
        variant: 'destructive'
      })
      return
    }
    setStep(4)
  }

  const copyMnemonic = async () => {
    if (wallet?.mnemonic) {
      await navigator.clipboard.writeText(wallet.mnemonic)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
      toast({ title: 'Copied!', description: 'Mnemonic copied to clipboard' })
    }
  }

  const copyAddress = async (address: string, chain: string) => {
    await navigator.clipboard.writeText(address)
    toast({ title: 'Address Copied!', description: `${chain} address copied` })
  }

  const loadBalances = useCallback(async () => {
    if (!wallet) return
    try {
      const response = await fetch(`/api/wallet/${wallet.id}/balances`)
      if (response.ok) {
        const data = await response.json()
        setBalances(data.balances || [])
      }
    } catch (error) {
      console.error('Failed to load balances:', error)
    }
  }, [wallet])

  useEffect(() => {
    if (step === 4 && wallet) loadBalances()
  }, [step, wallet, loadBalances])

  // Step 1: Welcome
  if (step === 1) {
    return (
      <div className="max-w-md mx-auto p-6">
        <Card className="border-2 border-primary/20">
          <CardHeader className="text-center">
            <div className="mx-auto mb-4 w-16 h-16 bg-primary/10 rounded-full flex items-center justify-center">
              <Wallet className="w-8 h-8 text-primary" />
            </div>
            <CardTitle className="text-2xl">Welcome to ZensAI</CardTitle>
            <CardDescription>Create or import your WDK-powered wallet</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="bg-muted p-4 rounded-lg">
              <div className="flex items-start gap-3">
                <Shield className="w-5 h-5 text-green-500 mt-0.5" />
                <div>
                  <p className="font-medium text-sm">WDK-Powered Wallet</p>
                  <p className="text-xs text-muted-foreground mt-1">
                    Built with Tether's Wallet Development Kit for secure multi-chain support
                  </p>
                </div>
              </div>
            </div>
            <div className="grid grid-cols-3 gap-2 text-center text-xs">
              {Object.keys(CHAIN_CONFIGS).map(chain => (
                <div key={chain} className="p-2 rounded bg-muted">
                  <p className="font-medium capitalize">{chain}</p>
                </div>
              ))}
            </div>
          </CardContent>
          <CardFooter className="flex flex-col gap-3">
            <Button className="w-full" onClick={() => setStep(2)} size="lg">
              <Zap className="mr-2 h-4 w-4" /> Create New Wallet
            </Button>
            <Button variant="outline" className="w-full" onClick={() => setStep(2)}>
              <Key className="mr-2 h-4 w-4" /> Import Existing Wallet
            </Button>
          </CardFooter>
        </Card>
      </div>
    )
  }

  // Step 2: Create/Import
  if (step === 2) {
    return (
      <div className="max-w-md mx-auto p-6">
        <Tabs defaultValue="create" className="w-full">
          <TabsList className="grid w-full grid-cols-2">
            <TabsTrigger value="create">Create New</TabsTrigger>
            <TabsTrigger value="import">Import</TabsTrigger>
          </TabsList>
          
          <TabsContent value="create">
            <Card>
              <CardHeader>
                <CardTitle>Create New Wallet</CardTitle>
                <CardDescription>Generate a new 12-word recovery phrase</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="flex items-center gap-2 p-3 bg-amber-50 dark:bg-amber-950 rounded-lg border border-amber-200">
                  <AlertTriangle className="w-5 h-5 text-amber-500" />
                  <p className="text-sm text-amber-800 dark:text-amber-200">
                    You will receive a recovery phrase. Store it securely!
                  </p>
                </div>
              </CardContent>
              <CardFooter>
                <Button className="w-full" onClick={handleCreateWallet} disabled={loading}>
                  {loading ? (
                    <><RefreshCw className="mr-2 h-4 w-4 animate-spin" /> Generating...</>
                  ) : (
                    <><Zap className="mr-2 h-4 w-4" /> Generate Wallet</>
                  )}
                </Button>
              </CardFooter>
            </Card>
          </TabsContent>
          
          <TabsContent value="import">
            <Card>
              <CardHeader>
                <CardTitle>Import Wallet</CardTitle>
                <CardDescription>Enter your 12-word recovery phrase</CardDescription>
              </CardHeader>
              <CardContent>
                <Input
                  placeholder="word1 word2 word3 ... word12"
                  value={mnemonicInput}
                  onChange={(e) => setMnemonicInput(e.target.value)}
                  className="text-center"
                />
              </CardContent>
              <CardFooter>
                <Button className="w-full" onClick={handleImportWallet} disabled={loading || !mnemonicInput.trim()}>
                  {loading ? (
                    <><RefreshCw className="mr-2 h-4 w-4 animate-spin" /> Importing...</>
                  ) : (
                    <><Link2 className="mr-2 h-4 w-4" /> Import Wallet</>
                  )}
                </Button>
              </CardFooter>
            </Card>
          </TabsContent>
        </Tabs>
        <Button variant="ghost" className="w-full mt-4" onClick={() => setStep(1)}>Back</Button>
      </div>
    )
  }

  // Step 3: Backup Confirmation
  if (step === 3 && wallet) {
    const words = wallet.mnemonic.split(' ')
    
    return (
      <div className="max-w-md mx-auto p-6">
        <Card>
          <CardHeader className="text-center">
            <div className="mx-auto mb-4 w-12 h-12 bg-green-100 rounded-full flex items-center justify-center">
              <Check className="w-6 h-6 text-green-600" />
            </div>
            <CardTitle>Backup Your Wallet</CardTitle>
            <CardDescription>Write down these 12 words and keep them safe</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="bg-muted p-4 rounded-lg relative">
              <Button variant="ghost" size="sm" className="absolute top-2 right-2" onClick={() => setShowMnemonic(!showMnemonic)}>
                {showMnemonic ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </Button>
              <div className="grid grid-cols-3 gap-2 mt-6">
                {words.map((word, i) => (
                  <div key={i} className="flex items-center gap-1 p-2 bg-background rounded text-sm">
                    <span className="text-muted-foreground text-xs">{i + 1}.</span>
                    <span className={showMnemonic ? '' : 'blur-sm'}>{word}</span>
                  </div>
                ))}
              </div>
            </div>
            
            <Button variant="outline" className="w-full" onClick={copyMnemonic}>
              {copied ? <><Check className="mr-2 h-4 w-4" /> Copied!</> : <><Copy className="mr-2 h-4 w-4" /> Copy</>}
            </Button>
            
            <label className="flex items-center gap-2 cursor-pointer">
              <input type="checkbox" checked={agreeTerms} onChange={(e) => setAgreeTerms(e.target.checked)} className="rounded" />
              <span className="text-sm">I have backed up my recovery phrase securely</span>
            </label>
          </CardContent>
          <CardFooter className="flex gap-2">
            <Button variant="outline" onClick={() => setStep(2)}>Back</Button>
            <Button className="flex-1" onClick={handleConfirmBackup} disabled={!agreeTerms}>
              Continue <ArrowRight className="ml-2 h-4 w-4" />
            </Button>
          </CardFooter>
        </Card>
      </div>
    )
  }

  // Step 4: Dashboard
  if (step === 4 && wallet) {
    return (
      <div className="max-w-2xl mx-auto p-6 space-y-6">
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <div>
                <CardTitle className="flex items-center gap-2">
                  <Wallet className="h-5 w-5" /> Your Wallet
                </CardTitle>
                <CardDescription>Connected to {selectedChain}</CardDescription>
              </div>
              <Badge variant="secondary" className="bg-green-100 text-green-800">Connected</Badge>
            </div>
          </CardHeader>
          <CardContent className="space-y-6">
            <div className="flex gap-2">
              {Object.keys(CHAIN_CONFIGS).map(chain => (
                <Button key={chain} variant={selectedChain === chain ? 'default' : 'outline'} size="sm" onClick={() => setSelectedChain(chain)}>
                  {chain.charAt(0).toUpperCase() + chain.slice(1)}
                </Button>
              ))}
            </div>
            
            <div className="bg-muted p-4 rounded-lg">
              <p className="text-sm text-muted-foreground mb-1">Your Address</p>
              <div className="flex items-center gap-2">
                <code className="text-sm flex-1 truncate">{wallet.addresses[selectedChain]}</code>
                <Button variant="ghost" size="sm" onClick={() => copyAddress(wallet.addresses[selectedChain], selectedChain)}>
                  <Copy className="h-4 w-4" />
                </Button>
              </div>
            </div>
            
            <div>
              <h3 className="font-medium mb-3">Balances</h3>
              <div className="grid grid-cols-2 gap-3">
                {balances.length > 0 ? balances.filter(b => b.asset.includes(selectedChain)).map((b) => (
                  <div key={b.asset} className="bg-muted p-3 rounded-lg">
                    <p className="text-xs text-muted-foreground">{b.asset}</p>
                    <p className="text-lg font-semibold">{b.balance}</p>
                  </div>
                )) : (
                  <div className="col-span-2 text-center py-4 text-muted-foreground">
                    <p className="text-sm">Balances will load automatically</p>
                  </div>
                )}
              </div>
            </div>
          </CardContent>
          <CardFooter className="flex gap-2">
            <Button variant="outline" className="flex-1" onClick={loadBalances}>
              <RefreshCw className="mr-2 h-4 w-4" /> Refresh
            </Button>
            <Button className="flex-1">
              <Zap className="mr-2 h-4 w-4" /> Send USDT
            </Button>
          </CardFooter>
        </Card>
      </div>
    )
  }

  return null
}

export default WDKWalletOnboarding
