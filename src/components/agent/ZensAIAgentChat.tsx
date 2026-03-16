'use client'

import React, { useState, useRef, useEffect } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Badge } from '@/components/ui/badge'
import { Send, Bot, User, Loader2, Wallet, ArrowRightLeft, CheckCircle2, AlertCircle } from 'lucide-react'

interface Message {
  id: string
  role: 'user' | 'assistant'
  content: string
  timestamp: number
  action?: { type: string; status: 'pending' | 'success' | 'error' }
}

interface Props {
  walletId?: string
  userAddress?: string
  chain?: 'polygon' | 'arbitrum' | 'ethereum'
  onActionComplete?: (action: string, result: any) => void
}

export function ZensAIAgentChat({ walletId, userAddress, chain = 'polygon', onActionComplete }: Props) {
  const [messages, setMessages] = useState<Message[]>([
    {
      id: '1',
      role: 'assistant',
      content: `👋 Hi! I'm ZensAI Agent. I can help you with:\n\n• Creating escrow contracts\n• Checking wallet balances\n• Sending USDT payments\n• Managing your AI agent escrows\n\nWhat would you like to do?`,
      timestamp: Date.now()
    }
  ])
  const [input, setInput] = useState('')
  const [loading, setLoading] = useState(false)
  const scrollRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight
    }
  }, [messages])

  const sendMessage = async () => {
    if (!input.trim() || loading) return

    const userMessage: Message = {
      id: Date.now().toString(),
      role: 'user',
      content: input,
      timestamp: Date.now()
    }

    setMessages(prev => [...prev, userMessage])
    setInput('')
    setLoading(true)

    try {
      const response = await fetch('/api/agent/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: input,
          walletId,
          userAddress,
          chain,
          history: messages.map(m => ({ role: m.role, content: m.content }))
        })
      })

      const data = await response.json()

      const assistantMessage: Message = {
        id: (Date.now() + 1).toString(),
        role: 'assistant',
        content: data.response || data.message || 'I processed your request.',
        timestamp: Date.now(),
        action: data.action ? { type: data.action.type, status: data.action.success ? 'success' : 'error' } : undefined
      }

      setMessages(prev => [...prev, assistantMessage])
      if (data.action && onActionComplete) onActionComplete(data.action.type, data.action)

    } catch (error: any) {
      setMessages(prev => [...prev, {
        id: (Date.now() + 1).toString(),
        role: 'assistant',
        content: `❌ Error: ${error.message || 'Something went wrong.'}`,
        timestamp: Date.now()
      }])
    } finally {
      setLoading(false)
    }
  }

  const quickActions = [
    { label: 'Balance', message: 'What is my USDT balance?' },
    { label: 'Escrow', message: 'I want to create an escrow' },
    { label: 'Status', message: 'Show my escrows' },
  ]

  return (
    <Card className="h-[600px] flex flex-col">
      <CardHeader className="border-b">
        <div className="flex items-center justify-between">
          <CardTitle className="flex items-center gap-2 text-lg">
            <Bot className="h-5 w-5" /> ZensAI Agent
          </CardTitle>
          <Badge variant="outline" className="bg-green-50 text-green-700">
            <Wallet className="h-3 w-3 mr-1" /> {chain}
          </Badge>
        </div>
      </CardHeader>

      <CardContent className="flex-1 flex flex-col p-0">
        <ScrollArea className="flex-1 p-4" ref={scrollRef}>
          <div className="space-y-4">
            {messages.map((msg) => (
              <div key={msg.id} className={`flex gap-3 ${msg.role === 'user' ? 'flex-row-reverse' : ''}`}>
                <div className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 ${msg.role === 'user' ? 'bg-primary text-primary-foreground' : 'bg-muted'}`}>
                  {msg.role === 'user' ? <User className="h-4 w-4" /> : <Bot className="h-4 w-4" />}
                </div>
                <div className={`max-w-[80%] rounded-lg px-4 py-2 ${msg.role === 'user' ? 'bg-primary text-primary-foreground' : 'bg-muted'}`}>
                  <p className="text-sm whitespace-pre-wrap">{msg.content}</p>
                  {msg.action && (
                    <div className="mt-2 pt-2 border-t border-border/50 flex items-center gap-1 text-xs">
                      {msg.action.status === 'success' ? <CheckCircle2 className="h-3 w-3 text-green-500" /> : <AlertCircle className="h-3 w-3 text-red-500" />}
                      <span>{msg.action.type}</span>
                    </div>
                  )}
                </div>
              </div>
            ))}
            {loading && (
              <div className="flex gap-3">
                <div className="w-8 h-8 rounded-full bg-muted flex items-center justify-center"><Bot className="h-4 w-4" /></div>
                <div className="bg-muted rounded-lg px-4 py-2"><Loader2 className="h-4 w-4 animate-spin" /></div>
              </div>
            )}
          </div>
        </ScrollArea>

        <div className="px-4 py-2 border-t flex gap-2 flex-wrap">
          {quickActions.map((action) => (
            <Button key={action.label} variant="outline" size="sm" onClick={() => setInput(action.message)}>
              <ArrowRightLeft className="h-3 w-3 mr-1" /> {action.label}
            </Button>
          ))}
        </div>

        <div className="p-4 border-t">
          <form onSubmit={(e) => { e.preventDefault(); sendMessage(); }} className="flex gap-2">
            <Input value={input} onChange={(e) => setInput(e.target.value)} placeholder="Ask about escrows, payments, balances..." disabled={loading} />
            <Button type="submit" disabled={loading || !input.trim()}>
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
            </Button>
          </form>
        </div>
      </CardContent>
    </Card>
  )
}

export default ZensAIAgentChat
