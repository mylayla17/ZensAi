/**
 * Trac Network Chat Component
 * 
 * Real-time P2P messaging via Trac Network sidechannels
 */

'use client'

import { useState, useEffect, useRef } from 'react'
import { useTrac } from '@/lib/store'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { ScrollArea } from '@/components/ui/scroll-area'
import { 
  MessageSquare, 
  Send, 
  Users, 
  Hash, 
  Plus,
  Clock,
  User
} from 'lucide-react'

export function TracChat() {
  const { 
    tracConnected, 
    activeChannel,
    messages,
    tracPeerCount,
    sendTracMessage 
  } = useTrac()
  
  const [input, setInput] = useState('')
  const [newChannel, setNewChannel] = useState('')
  const [showNewChannel, setShowNewChannel] = useState(false)
  const messagesEndRef = useRef<HTMLDivElement>(null)

  // Auto-scroll to bottom on new messages
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages])

  const handleSend = async () => {
    if (!input.trim() || !tracConnected) return
    
    await sendTracMessage(activeChannel, input.trim())
    setInput('')
  }

  const handleKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      handleSend()
    }
  }

  const formatTime = (ts: number) => {
    return new Date(ts).toLocaleTimeString('en-US', {
      hour: '2-digit',
      minute: '2-digit',
    })
  }

  const formatAddress = (addr: string) => {
    if (!addr) return 'Anonymous'
    if (addr.startsWith('trac1')) {
      return `${addr.slice(0, 8)}...${addr.slice(-4)}`
    }
    return addr.length > 12 ? `${addr.slice(0, 8)}...${addr.slice(-4)}` : addr
  }

  return (
    <Card className="bg-gradient-to-br from-slate-900 to-slate-800 border-slate-700 h-[600px] flex flex-col">
      <CardHeader className="pb-3 flex-shrink-0">
        <CardTitle className="flex items-center justify-between text-white">
          <div className="flex items-center gap-2">
            <MessageSquare className="h-5 w-5 text-green-400" />
            <span className="flex items-center gap-2">
              <Hash className="h-4 w-4 text-slate-400" />
              {activeChannel}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <Badge variant="outline" className="border-slate-600 text-slate-300">
              <Users className="h-3 w-3 mr-1" />
              {tracPeerCount} peers
            </Badge>
          </div>
        </CardTitle>
      </CardHeader>
      
      <CardContent className="flex-1 flex flex-col min-h-0 p-4 pt-0">
        {/* Messages */}
        <ScrollArea className="flex-1 pr-4">
          <div className="space-y-3">
            {messages.length === 0 ? (
              <div className="text-center text-slate-400 py-8">
                <MessageSquare className="h-8 w-8 mx-auto mb-2 opacity-50" />
                <p className="text-sm">No messages yet</p>
                <p className="text-xs mt-1">Be the first to say hello!</p>
              </div>
            ) : (
              messages.map((msg) => (
                <div 
                  key={msg.id} 
                  className="group flex gap-3 p-2 rounded-lg hover:bg-slate-800/50 transition-colors"
                >
                  {/* Avatar */}
                  <div className="flex-shrink-0">
                    <div className="h-8 w-8 rounded-full bg-gradient-to-br from-blue-500 to-purple-500 flex items-center justify-center">
                      <User className="h-4 w-4 text-white" />
                    </div>
                  </div>
                  
                  {/* Content */}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-1">
                      <span className="font-medium text-sm text-blue-400 truncate">
                        {formatAddress(msg.from)}
                      </span>
                      <span className="text-xs text-slate-500 flex items-center gap-1">
                        <Clock className="h-3 w-3" />
                        {formatTime(msg.ts)}
                      </span>
                    </div>
                    <p className="text-sm text-slate-200 break-words whitespace-pre-wrap">
                      {msg.message}
                    </p>
                  </div>
                </div>
              ))
            )}
            <div ref={messagesEndRef} />
          </div>
        </ScrollArea>
        
        {/* Input */}
        <div className="flex-shrink-0 pt-4 border-t border-slate-700">
          <div className="flex gap-2">
            <Input
              placeholder={tracConnected ? "Type a message..." : "Connecting..."}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyPress={handleKeyPress}
              disabled={!tracConnected}
              className="flex-1 bg-slate-800 border-slate-600 text-white placeholder:text-slate-500"
            />
            <Button
              onClick={handleSend}
              disabled={!tracConnected || !input.trim()}
              className="bg-green-600 hover:bg-green-700 text-white"
            >
              <Send className="h-4 w-4" />
            </Button>
          </div>
          
          {/* Status */}
          <div className="mt-2 flex items-center justify-between text-xs text-slate-500">
            <span>
              {tracConnected ? (
                <span className="text-green-400">● Connected to Trac Network</span>
              ) : (
                <span className="text-yellow-400">● Connecting...</span>
              )}
            </span>
            <span>
              Subnet: <span className="text-slate-400">agentmesh</span>
            </span>
          </div>
        </div>
      </CardContent>
    </Card>
  )
}
