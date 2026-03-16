/**
 * Agent Chat Interface Component
 * 
 * Conversational interface for executing agent tasks
 * with message history and formatted responses.
 */

'use client'

import { useState, useRef, useEffect } from 'react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { 
  Bot, 
  Send, 
  User, 
  Loader2,
  Copy,
  CheckCircle,
  RefreshCw,
  Sparkles,
  AlertCircle
} from 'lucide-react'
import { cn } from '@/lib/utils'

// ============================================
// Types
// ============================================

interface ChatMessage {
  id: string
  role: 'user' | 'assistant' | 'system'
  content: string
  timestamp: Date
  isError?: boolean
  isRetry?: boolean
  metadata?: {
    task?: string
    result?: any
    duration?: number
    retryCount?: number
  }
}

interface AgentChatProps {
  agentId: string
  agentName: string
  agentType: string
  onExecuteTask: (task: string, context?: Record<string, unknown>) => Promise<any>
  disabled?: boolean
}

// ============================================
// Component
// ============================================

export function AgentChat({
  agentId,
  agentName,
  agentType,
  onExecuteTask,
  disabled = false,
}: AgentChatProps) {
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [input, setInput] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [copiedId, setCopiedId] = useState<string | null>(null)
  const messagesEndRef = useRef<HTMLDivElement>(null)

  // Auto-scroll to bottom
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages])

  // Send message with auto-retry support
  const handleSend = async (retryCount = 0, originalTask?: string) => {
    const taskContent = originalTask || input.trim()
    if (!taskContent || isLoading || disabled) return

    // Only add user message on first attempt
    if (retryCount === 0) {
      const userMessage: ChatMessage = {
        id: `user-${Date.now()}`,
        role: 'user',
        content: taskContent,
        timestamp: new Date(),
      }
      setMessages(prev => [...prev, userMessage])
      setInput('')
    }

    setIsLoading(true)
    const startTime = Date.now()

    try {
      const result = await onExecuteTask(taskContent, {
        agentId,
        agentType,
        history: messages.slice(-5),
        retryCount,
      })

      const assistantMessage: ChatMessage = {
        id: `assistant-${Date.now()}`,
        role: 'assistant',
        content: typeof result?.result === 'string' 
          ? result.result 
          : JSON.stringify(result?.result || result, null, 2),
        timestamp: new Date(),
        metadata: {
          task: taskContent,
          result: result?.data || result,
          duration: Date.now() - startTime,
          retryCount,
        },
      }

      setMessages(prev => [...prev, assistantMessage])
    } catch (error: any) {
      const retryInfo = error?.retry || {}
      
      // Check if should auto-retry
      if (retryInfo.shouldRetry && retryInfo.retryDelay) {
        // Show retry message
        const retryMessage: ChatMessage = {
          id: `retry-${Date.now()}`,
          role: 'system',
          content: `Retrying in ${retryInfo.retryDelay}s... (Attempt ${retryInfo.retryCount}/${retryInfo.maxRetries})`,
          timestamp: new Date(),
          isRetry: true,
        }
        setMessages(prev => [...prev, retryMessage])
        
        // Schedule retry
        setTimeout(() => {
          handleSend(retryInfo.retryCount, taskContent)
        }, retryInfo.retryDelay * 1000)
        return
      }

      // No more retries, show error
      const errorMessage: ChatMessage = {
        id: `error-${Date.now()}`,
        role: 'system',
        content: error instanceof Error ? error.message : (error?.error || 'An error occurred'),
        timestamp: new Date(),
        isError: true,
        metadata: {
          retryCount: retryInfo.retryCount || retryCount,
        },
      }

      setMessages(prev => [...prev, errorMessage])
    } finally {
      setIsLoading(false)
    }
  }

  // Handle key press
  const handleKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      handleSend()
    }
  }

  // Copy message
  const copyMessage = async (id: string, content: string) => {
    await navigator.clipboard.writeText(content)
    setCopiedId(id)
    setTimeout(() => setCopiedId(null), 2000)
  }

  // Clear chat
  const clearChat = () => {
    setMessages([])
  }

  return (
    <Card className="bg-slate-900 border-slate-700 flex flex-col h-[600px]">
      <CardHeader className="pb-3 border-b border-slate-700">
        <div className="flex items-center justify-between">
          <CardTitle className="text-white text-lg flex items-center gap-2">
            <Bot className="h-5 w-5 text-purple-400" />
            {agentName}
          </CardTitle>
          <div className="flex items-center gap-2">
            <Badge variant="outline" className="text-xs border-slate-600 text-slate-400">
              {agentType.replace(/_/g, ' ')}
            </Badge>
            {messages.length > 0 && (
              <Button
                variant="ghost"
                size="sm"
                onClick={clearChat}
                className="h-7 text-slate-400 hover:text-white"
              >
                <RefreshCw className="h-3 w-3 mr-1" />
                Clear
              </Button>
            )}
          </div>
        </div>
      </CardHeader>

      <CardContent className="flex-1 flex flex-col min-h-0 p-0">
        {/* Messages */}
        <ScrollArea className="flex-1 p-4">
          <div className="space-y-4">
            {messages.length === 0 && (
              <div className="text-center py-12">
                <Bot className="h-12 w-12 text-slate-600 mx-auto mb-3" />
                <p className="text-slate-400 text-sm">Start a conversation with your agent</p>
                <p className="text-slate-500 text-xs mt-1">
                  Type a task or question below
                </p>
              </div>
            )}

            {messages.map((message) => (
              <div
                key={message.id}
                className={cn(
                  'flex gap-3',
                  message.role === 'user' && 'flex-row-reverse'
                )}
              >
                <Avatar className="h-8 w-8 flex-shrink-0">
                  <AvatarFallback className={cn(
                    message.role === 'user'
                      ? 'bg-blue-500'
                      : message.isError
                        ? 'bg-red-500'
                        : 'bg-purple-500'
                  )}>
                    {message.role === 'user' ? (
                      <User className="h-4 w-4 text-white" />
                    ) : message.isError ? (
                      <AlertCircle className="h-4 w-4 text-white" />
                    ) : (
                      <Bot className="h-4 w-4 text-white" />
                    )}
                  </AvatarFallback>
                </Avatar>

                <div className={cn(
                  'flex-1 max-w-[80%]',
                  message.role === 'user' && 'flex flex-col items-end'
                )}>
                  <div className={cn(
                    'rounded-lg p-3 text-sm',
                    message.role === 'user'
                      ? 'bg-blue-500/20 text-blue-100'
                      : message.isError
                        ? 'bg-red-500/20 text-red-200'
                        : 'bg-slate-800 text-slate-200'
                  )}>
                    <pre className="whitespace-pre-wrap font-sans">
                      {message.content}
                    </pre>
                  </div>

                  <div className={cn(
                    'flex items-center gap-2 mt-1 text-xs text-slate-500',
                    message.role === 'user' && 'flex-row-reverse'
                  )}>
                    <span>{message.timestamp.toLocaleTimeString()}</span>
                    {message.metadata?.duration && (
                      <span>• {message.metadata.duration}ms</span>
                    )}
                    {message.role === 'assistant' && !message.isError && (
                      <button
                        onClick={() => copyMessage(message.id, message.content)}
                        className="text-slate-400 hover:text-white transition-colors"
                      >
                        {copiedId === message.id ? (
                          <CheckCircle className="h-3 w-3" />
                        ) : (
                          <Copy className="h-3 w-3" />
                        )}
                      </button>
                    )}
                  </div>
                </div>
              </div>
            ))}

            {isLoading && (
              <div className="flex gap-3">
                <Avatar className="h-8 w-8 flex-shrink-0">
                  <AvatarFallback className="bg-purple-500">
                    <Bot className="h-4 w-4 text-white" />
                  </AvatarFallback>
                </Avatar>
                <div className="bg-slate-800 rounded-lg p-3">
                  <div className="flex items-center gap-2 text-slate-400">
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span className="text-sm">Processing...</span>
                  </div>
                </div>
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>
        </ScrollArea>

        {/* Input */}
        <div className="border-t border-slate-700 p-4">
          <div className="flex gap-2">
            <Input
              placeholder={disabled ? "Agent not active..." : "Type a task or question..."}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyPress}
              disabled={disabled || isLoading}
              className="flex-1 bg-slate-800 border-slate-600 text-white placeholder:text-slate-500"
            />
            <Button
              onClick={handleSend}
              disabled={disabled || isLoading || !input.trim()}
              className="bg-purple-500 hover:bg-purple-600"
            >
              {isLoading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Send className="h-4 w-4" />
              )}
            </Button>
          </div>
        </div>
      </CardContent>
    </Card>
  )
}
