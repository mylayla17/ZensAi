'use client'

import { useState, useEffect, useCallback, useRef } from 'react'
import { SIDECHANNEL_CONFIG, SidechannelMessage, Channel } from './agentmesh'

// WebSocket connection states
export type ConnectionState = 'connecting' | 'connected' | 'disconnected' | 'error'

// Sidechannel WebSocket client
export function useSidechannel(token?: string) {
  const [connectionState, setConnectionState] = useState<ConnectionState>('disconnected')
  const [channels, setChannels] = useState<Channel[]>([])
  const [messages, setMessages] = useState<SidechannelMessage[]>([])
  const [peerInfo, setPeerInfo] = useState<{
    peer: string
    address: string
    entryChannel: string
  } | null>(null)
  
  const wsRef = useRef<WebSocket | null>(null)
  const reconnectTimeoutRef = useRef<NodeJS.Timeout | null>(null)
  const messageQueueRef = useRef<Array<Record<string, unknown>>>([])
  const tokenRef = useRef(token)
  const connectRef = useRef<() => void>(() => {})

  // Keep token ref updated
  useEffect(() => {
    tokenRef.current = token
  }, [token])

  // Handle incoming messages
  const handleMessage = useCallback((data: Record<string, unknown>) => {
    switch (data.type as string) {
      case 'hello':
        setPeerInfo({
          peer: data.peer as string || '',
          address: data.address as string || '',
          entryChannel: data.entryChannel as string || SIDECHANNEL_CONFIG.entryChannel
        })
        break

      case 'auth_ok':
        console.log('Authenticated successfully')
        break

      case 'sidechannel_message':
        setMessages(prev => [data as unknown as SidechannelMessage, ...prev].slice(0, 100))
        break

      case 'joined':
        console.log('Joined channel:', data.channel)
        break

      case 'left':
        console.log('Left channel:', data.channel)
        break

      case 'stats':
        setChannels((data.channels as Channel[]) || [])
        break

      case 'error':
        console.error('Server error:', data.error)
        break
    }
  }, [])

  // Connect to SC-Bridge
  const connect = useCallback(() => {
    if (wsRef.current?.readyState === WebSocket.OPEN) return

    setConnectionState('connecting')
    
    const wsUrl = `ws://127.0.0.1:${SIDECHANNEL_CONFIG.defaultPort}`
    const ws = new WebSocket(wsUrl)
    wsRef.current = ws

    ws.onopen = () => {
      setConnectionState('connected')
      
      // Send auth if token provided
      if (tokenRef.current) {
        ws.send(JSON.stringify({ type: 'auth', token: tokenRef.current }))
      }

      // Send queued messages
      while (messageQueueRef.current.length > 0) {
        const msg = messageQueueRef.current.shift()
        if (msg) ws.send(JSON.stringify(msg))
      }
    }

    ws.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data)
        handleMessage(data)
      } catch (error) {
        console.error('Failed to parse message:', error)
      }
    }

    ws.onerror = (error) => {
      console.error('WebSocket error:', error)
      setConnectionState('error')
    }

    ws.onclose = () => {
      setConnectionState('disconnected')
      
      // Attempt reconnect after 5 seconds using ref
      reconnectTimeoutRef.current = setTimeout(() => {
        connectRef.current()
      }, 5000)
    }
  }, [handleMessage])

  // Update connect ref
  useEffect(() => {
    connectRef.current = connect
  }, [connect])

  // Send message
  const send = useCallback((message: Record<string, unknown>) => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify(message))
    } else {
      messageQueueRef.current.push(message)
    }
  }, [])

  // Join channel
  const joinChannel = useCallback((channel: string, invite?: string, welcome?: string) => {
    send({
      type: 'join',
      channel,
      ...(invite && { invite }),
      ...(welcome && { welcome })
    })
  }, [send])

  // Leave channel
  const leaveChannel = useCallback((channel: string) => {
    send({
      type: 'leave',
      channel
    })
  }, [send])

  // Send sidechannel message
  const sendMessage = useCallback((channel: string, message: unknown, invite?: string) => {
    send({
      type: 'send',
      channel,
      message,
      ...(invite && { invite })
    })
  }, [send])

  // Request channel open
  const openChannel = useCallback((channel: string, via?: string, invite?: string, welcome?: string) => {
    send({
      type: 'open',
      channel,
      ...(via && { via }),
      ...(invite && { invite }),
      ...(welcome && { welcome })
    })
  }, [send])

  // Get stats
  const getStats = useCallback(() => {
    send({ type: 'stats' })
  }, [send])

  // Get info
  const getInfo = useCallback(() => {
    send({ type: 'info' })
  }, [send])

  // Set filter
  const setFilter = useCallback((filter: string) => {
    send({ type: 'set_filter', filter })
  }, [send])

  // Subscribe to specific channels
  const subscribe = useCallback((channelList: string | string[]) => {
    send({
      type: 'subscribe',
      channels: Array.isArray(channelList) ? channelList : [channelList]
    })
  }, [send])

  // Disconnect
  const disconnect = useCallback(() => {
    if (reconnectTimeoutRef.current) {
      clearTimeout(reconnectTimeoutRef.current)
    }
    wsRef.current?.close()
    wsRef.current = null
    setConnectionState('disconnected')
  }, [])

  // Auto-connect on mount
  useEffect(() => {
    return () => {
      disconnect()
    }
  }, [disconnect])

  return {
    connectionState,
    channels,
    messages,
    peerInfo,
    connect,
    disconnect,
    joinChannel,
    leaveChannel,
    sendMessage,
    openChannel,
    getStats,
    getInfo,
    setFilter,
    subscribe
  }
}

// Polling-based fallback for demo (no actual WebSocket server)
export function useSidechannelPolling() {
  const [channels, setChannels] = useState<Channel[]>([])
  const [messages, setMessages] = useState<SidechannelMessage[]>([])
  const [stats, setStats] = useState<{
    totalPeers: number
    totalMessages: number
  } | null>(null)

  // Fetch initial data
  useEffect(() => {
    const fetchData = async () => {
      try {
        const response = await fetch('/api/sidechannel?action=stats')
        const data = await response.json()
        if (data.success) {
          setChannels(data.channels || [])
          setStats({
            totalPeers: data.totalPeers || 0,
            totalMessages: data.totalMessages || 0
          })
        }
      } catch (error) {
        console.error('Failed to fetch sidechannel data:', error)
      }
    }

    fetchData()
    const interval = setInterval(fetchData, 10000)
    return () => clearInterval(interval)
  }, [])

  // Join channel
  const joinChannel = useCallback(async (channel: string, invite?: string, welcome?: string) => {
    try {
      const response = await fetch('/api/sidechannel', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'join',
          channel,
          invite,
          welcome
        })
      })
      return await response.json()
    } catch {
      return { success: false, error: 'Failed to join channel' }
    }
  }, [])

  // Leave channel
  const leaveChannel = useCallback(async (channel: string) => {
    try {
      const response = await fetch('/api/sidechannel', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'leave',
          channel
        })
      })
      return await response.json()
    } catch {
      return { success: false, error: 'Failed to leave channel' }
    }
  }, [])

  // Send message
  const sendMessage = useCallback(async (channel: string, message: unknown, from: string, invite?: string) => {
    try {
      const response = await fetch('/api/sidechannel', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'send',
          channel,
          message,
          from,
          invite
        })
      })
      return await response.json()
    } catch {
      return { success: false, error: 'Failed to send message' }
    }
  }, [])

  // Get messages
  const getMessages = useCallback(async (channel?: string) => {
    try {
      const url = channel 
        ? `/api/sidechannel?channel=${channel}`
        : '/api/sidechannel'
      const response = await fetch(url)
      const data = await response.json()
      if (data.success) {
        setMessages(data.messages || [])
      }
      return data
    } catch {
      return { success: false, error: 'Failed to get messages' }
    }
  }, [])

  return {
    channels,
    messages,
    stats,
    joinChannel,
    leaveChannel,
    sendMessage,
    getMessages
  }
}
