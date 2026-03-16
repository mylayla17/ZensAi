/**
 * Agent Logs Component
 * 
 * Displays execution history and logs for an agent
 */

'use client'

import { useState, useEffect } from 'react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { 
  History,
  Search,
  Trash2,
  Download,
  RefreshCw,
  AlertCircle,
  Info,
  AlertTriangle,
  Bug,
  Clock
} from 'lucide-react'
import { cn } from '@/lib/utils'

// ============================================
// Types
// ============================================

interface LogEntry {
  id: string
  level: 'debug' | 'info' | 'warn' | 'error'
  message: string
  metadata?: string
  createdAt: string | Date
}

interface AgentLogsProps {
  agentId: string
  onLoadLogs: (agentId: string) => Promise<LogEntry[]>
  onClearLogs?: (agentId: string) => Promise<void>
  autoRefresh?: boolean
  refreshInterval?: number
}

// ============================================
// Level Configuration
// ============================================

const LEVEL_CONFIG = {
  debug: { icon: Bug, color: 'text-slate-400', bg: 'bg-slate-500/20' },
  info: { icon: Info, color: 'text-blue-400', bg: 'bg-blue-500/20' },
  warn: { icon: AlertTriangle, color: 'text-yellow-400', bg: 'bg-yellow-500/20' },
  error: { icon: AlertCircle, color: 'text-red-400', bg: 'bg-red-500/20' },
}

// ============================================
// Component
// ============================================

export function AgentLogs({
  agentId,
  onLoadLogs,
  onClearLogs,
  autoRefresh = false,
  refreshInterval = 5000,
}: AgentLogsProps) {
  const [logs, setLogs] = useState<LogEntry[]>([])
  const [isLoading, setIsLoading] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')
  const [levelFilter, setLevelFilter] = useState<string>('all')

  // Load logs
  const loadLogs = async () => {
    setIsLoading(true)
    try {
      const loadedLogs = await onLoadLogs(agentId)
      setLogs(loadedLogs)
    } catch (error) {
      console.error('Failed to load logs:', error)
    } finally {
      setIsLoading(false)
    }
  }

  // Initial load
  useEffect(() => {
    loadLogs()
  }, [agentId])

  // Auto refresh
  useEffect(() => {
    if (!autoRefresh) return

    const interval = setInterval(loadLogs, refreshInterval)
    return () => clearInterval(interval)
  }, [autoRefresh, refreshInterval, agentId])

  // Clear logs
  const handleClear = async () => {
    if (!onClearLogs) return
    await onClearLogs(agentId)
    setLogs([])
  }

  // Export logs
  const handleExport = () => {
    const content = logs.map(log => 
      `[${new Date(log.createdAt).toISOString()}] [${log.level.toUpperCase()}] ${log.message}${log.metadata ? `\n  ${log.metadata}` : ''}`
    ).join('\n')

    const blob = new Blob([content], { type: 'text/plain' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `agent-${agentId}-logs-${Date.now()}.txt`
    a.click()
    URL.revokeObjectURL(url)
  }

  // Filter logs
  const filteredLogs = logs.filter(log => {
    const matchesSearch = !searchQuery || 
      log.message.toLowerCase().includes(searchQuery.toLowerCase()) ||
      log.metadata?.toLowerCase().includes(searchQuery.toLowerCase())
    
    const matchesLevel = levelFilter === 'all' || log.level === levelFilter

    return matchesSearch && matchesLevel
  })

  return (
    <Card className="bg-slate-900 border-slate-700">
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between">
          <CardTitle className="text-white text-lg flex items-center gap-2">
            <History className="h-5 w-5 text-blue-400" />
            Execution Logs
            <Badge variant="outline" className="ml-2 text-xs border-slate-600 text-slate-400">
              {filteredLogs.length} entries
            </Badge>
          </CardTitle>
          <div className="flex items-center gap-2">
            <Button
              variant="ghost"
              size="sm"
              onClick={loadLogs}
              disabled={isLoading}
              className="text-slate-400 hover:text-white"
            >
              <RefreshCw className={cn('h-4 w-4', isLoading && 'animate-spin')} />
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={handleExport}
              disabled={logs.length === 0}
              className="text-slate-400 hover:text-white"
            >
              <Download className="h-4 w-4" />
            </Button>
            {onClearLogs && (
              <Button
                variant="ghost"
                size="sm"
                onClick={handleClear}
                disabled={logs.length === 0}
                className="text-red-400 hover:text-red-300"
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            )}
          </div>
        </div>

        {/* Filters */}
        <div className="flex gap-2 mt-3">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <Input
              placeholder="Search logs..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-9 bg-slate-800 border-slate-600 text-white"
            />
          </div>
          <Select value={levelFilter} onValueChange={setLevelFilter}>
            <SelectTrigger className="w-32 bg-slate-800 border-slate-600 text-white">
              <SelectValue />
            </SelectTrigger>
            <SelectContent className="bg-slate-800 border-slate-700">
              <SelectItem value="all" className="text-white">All Levels</SelectItem>
              <SelectItem value="info" className="text-blue-400">Info</SelectItem>
              <SelectItem value="warn" className="text-yellow-400">Warning</SelectItem>
              <SelectItem value="error" className="text-red-400">Error</SelectItem>
              <SelectItem value="debug" className="text-slate-400">Debug</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </CardHeader>

      <CardContent>
        <ScrollArea className="h-[400px]">
          {filteredLogs.length === 0 ? (
            <div className="text-center py-12">
              <History className="h-12 w-12 text-slate-600 mx-auto mb-3" />
              <p className="text-slate-400 text-sm">No logs found</p>
              {searchQuery && (
                <p className="text-slate-500 text-xs mt-1">Try a different search term</p>
              )}
            </div>
          ) : (
            <div className="space-y-2">
              {filteredLogs.map((log) => {
                const levelConfig = LEVEL_CONFIG[log.level]
                const LevelIcon = levelConfig.icon

                return (
                  <div
                    key={log.id}
                    className={cn(
                      'p-3 rounded-lg',
                      levelConfig.bg
                    )}
                  >
                    <div className="flex items-start gap-2">
                      <LevelIcon className={cn('h-4 w-4 mt-0.5', levelConfig.color)} />
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 mb-1">
                          <Badge 
                            variant="outline" 
                            className={cn('text-xs border-current', levelConfig.color)}
                          >
                            {log.level.toUpperCase()}
                          </Badge>
                          <span className="text-xs text-slate-500 flex items-center gap-1">
                            <Clock className="h-3 w-3" />
                            {new Date(log.createdAt).toLocaleString()}
                          </span>
                        </div>
                        <p className="text-sm text-slate-200">{log.message}</p>
                        {log.metadata && (
                          <pre className="mt-2 text-xs text-slate-400 whitespace-pre-wrap overflow-x-auto">
                            {log.metadata}
                          </pre>
                        )}
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </ScrollArea>
      </CardContent>
    </Card>
  )
}
