/**
 * AgentMesh Wallet API
 * 
 * Multi-chain wallet with BIP39 mnemonic generation and real balance queries.
 */

import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/db'
import { 
  generateMultiChainWallet, 
  encryptMnemonic, 
  decryptMnemonic,
  validateMnemonic,
  type EncryptedMnemonic
} from '@/lib/wallet-generator'
import { 
  getBalanceWithCache, 
  clearBalanceCache,
  USDT_ADDRESSES 
} from '@/lib/rpc-client'

// ============================================
// Helper Functions
// ============================================

/**
 * Verify JWT token and get user ID
 */
async function verifyAuth(request: NextRequest): Promise<string | null> {
  const authHeader = request.headers.get('Authorization')
  if (!authHeader?.startsWith('Bearer ')) return null
  
  const token = authHeader.slice(7)
  
  // Import jose dynamically
  const { jwtVerify } = await import('jose')
  const JWT_SECRET = new TextEncoder().encode(
    process.env.JWT_SECRET || 'agentmesh-production-secret-change-in-production'
  )
  
  try {
    const { payload } = await jwtVerify(token, JWT_SECRET)
    return payload.userId as string
  } catch {
    return null
  }
}

/**
 * Parse encrypted mnemonic from wallet
 */
function parseEncryptedMnemonic(wallet: { 
  mnemonic?: string | null
  mnemonicIv?: string | null
  mnemonicSalt?: string | null
  mnemonicAuth?: string | null
}): EncryptedMnemonic | null {
  if (!wallet.mnemonic || !wallet.mnemonicIv || !wallet.mnemonicSalt || !wallet.mnemonicAuth) {
    return null
  }
  
  return {
    encrypted: wallet.mnemonic,
    iv: wallet.mnemonicIv,
    salt: wallet.mnemonicSalt,
    authTag: wallet.mnemonicAuth
  }
}

// ============================================
// GET Handler - List Wallets / Get Balance
// ============================================

export async function GET(request: NextRequest) {
  try {
    const userId = await verifyAuth(request)
    if (!userId) {
      return NextResponse.json(
        { success: false, error: 'Unauthorized' },
        { status: 401 }
      )
    }
    
    const { searchParams } = new URL(request.url)
    const action = searchParams.get('action')
    const chain = searchParams.get('chain')
    const refresh = searchParams.get('refresh') === 'true'
    
    // Get user's wallet
    const wallet = await prisma.wallet.findUnique({
      where: { userId }
    })
    
    if (!wallet) {
      return NextResponse.json({
        success: true,
        wallets: [],
        message: 'No wallet found. Create one with POST /api/wallet'
      })
    }
    
    // Parse addresses
    const addresses = wallet.addresses 
      ? JSON.parse(wallet.addresses) 
      : { ethereum: wallet.address }
    
    if (action === 'list') {
      // Return wallet info for all chains
      const walletList = []
      const chains = ['ethereum', 'polygon', 'arbitrum', 'bitcoin', 'solana', 'tron', 'ton']
      
      for (const c of chains) {
        const addr = addresses[c]
        if (!addr) continue
        
        // Get balance (with caching)
        if (refresh) {
          clearBalanceCache(c, addr)
        }
        
        const balance = await getBalanceWithCache(c, addr)
        
        walletList.push({
          id: wallet.id,
          chain: c.toUpperCase(),
          address: addr,
          nativeBalance: parseFloat(balance.native) || 0,
          usdtBalance: parseFloat(balance.usdt) || 0,
          lastUpdated: balance.timestamp
        })
      }
      
      return NextResponse.json({
        success: true,
        wallets: walletList,
        primaryAddress: wallet.address
      })
    }
    
    if (action === 'balance' && chain) {
      const address = addresses[chain.toLowerCase()]
      if (!address) {
        return NextResponse.json({
          success: false,
          error: `No address for chain ${chain}`
        }, { status: 400 })
      }
      
      if (refresh) {
        clearBalanceCache(chain.toLowerCase(), address)
      }
      
      const balance = await getBalanceWithCache(chain.toLowerCase(), address)
      
      // Update wallet balance in database
      await prisma.wallet.update({
        where: { id: wallet.id },
        data: {
          nativeBalance: parseFloat(balance.native) || 0,
          usdtBalance: parseFloat(balance.usdt) || 0,
          updatedAt: new Date()
        }
      })
      
      return NextResponse.json({
        success: true,
        balance: {
          chain,
          address,
          native: balance.native,
          usdt: balance.usdt,
          timestamp: balance.timestamp
        }
      })
    }
    
    // Default: return wallet summary
    return NextResponse.json({
      success: true,
      wallet: {
        id: wallet.id,
        addresses,
        primaryChain: wallet.chain,
        primaryAddress: wallet.address,
        createdAt: wallet.createdAt
      }
    })
  } catch (error) {
    console.error('Wallet GET error:', error)
    return NextResponse.json(
      { success: false, error: 'Failed to get wallet info' },
      { status: 500 }
    )
  }
}

// ============================================
// POST Handler - Create / Import Wallet
// ============================================

export async function POST(request: NextRequest) {
  try {
    const userId = await verifyAuth(request)
    if (!userId) {
      return NextResponse.json(
        { success: false, error: 'Unauthorized' },
        { status: 401 }
      )
    }
    
    const body = await request.json()
    const { action, password, mnemonic: importMnemonic } = body
    
    // Check if user already has a wallet
    const existingWallet = await prisma.wallet.findUnique({
      where: { userId }
    })
    
    if (action === 'create' || action === 'generate') {
      if (existingWallet) {
        return NextResponse.json({
          success: false,
          error: 'Wallet already exists. Use /api/wallet to view it.'
        }, { status: 400 })
      }
      
      if (!password) {
        return NextResponse.json({
          success: false,
          error: 'Password required for wallet encryption'
        }, { status: 400 })
      }
      
      // Generate multi-chain wallet
      const walletData = await generateMultiChainWallet(importMnemonic)
      
      // Encrypt mnemonic
      const encrypted = encryptMnemonic(walletData.mnemonic, password)
      
      // Store in database
      const wallet = await prisma.wallet.create({
        data: {
          userId,
          mnemonic: encrypted.encrypted,
          mnemonicIv: encrypted.iv,
          mnemonicSalt: encrypted.salt,
          mnemonicAuth: encrypted.authTag,
          addresses: JSON.stringify(walletData.addresses),
          chain: 'ETHEREUM',
          address: walletData.addresses.ethereum,
        }
      })
      
      // Update user's wallet address
      await prisma.user.update({
        where: { id: userId },
        data: { walletAddress: walletData.addresses.ethereum }
      })
      
      return NextResponse.json({
        success: true,
        wallet: {
          id: wallet.id,
          addresses: walletData.addresses,
          derivationPaths: walletData.derivationPaths
        },
        // IMPORTANT: Mnemonic is only returned ONCE during creation!
        mnemonic: walletData.mnemonic,
        warning: '🔒 SIMPAN MNEMONIC INI DENGAN AMAN! Tidak akan ditampilkan lagi.',
        instructions: [
          '1. Tulis mnemonic di kertas (jangan screenshot/digital)',
          '2. Simpan di tempat aman dan rahasia',
          '3. Mnemonic adalah satu-satunya cara recovery wallet',
          '4. Jangan bagikan ke siapapun'
        ]
      })
    }
    
    if (action === 'import') {
      if (existingWallet) {
        return NextResponse.json({
          success: false,
          error: 'Wallet already exists. Delete existing wallet first.'
        }, { status: 400 })
      }
      
      if (!importMnemonic || !password) {
        return NextResponse.json({
          success: false,
          error: 'Mnemonic and password required'
        }, { status: 400 })
      }
      
      // Validate mnemonic
      if (!validateMnemonic(importMnemonic)) {
        return NextResponse.json({
          success: false,
          error: 'Invalid mnemonic. Check your 12-word phrase.'
        }, { status: 400 })
      }
      
      // Generate wallet from existing mnemonic
      const walletData = await generateMultiChainWallet(importMnemonic)
      
      // Encrypt mnemonic
      const encrypted = encryptMnemonic(walletData.mnemonic, password)
      
      // Store in database
      const wallet = await prisma.wallet.create({
        data: {
          userId,
          mnemonic: encrypted.encrypted,
          mnemonicIv: encrypted.iv,
          mnemonicSalt: encrypted.salt,
          mnemonicAuth: encrypted.authTag,
          addresses: JSON.stringify(walletData.addresses),
          chain: 'ETHEREUM',
          address: walletData.addresses.ethereum,
        }
      })
      
      // Update user's wallet address
      await prisma.user.update({
        where: { id: userId },
        data: { walletAddress: walletData.addresses.ethereum }
      })
      
      return NextResponse.json({
        success: true,
        wallet: {
          id: wallet.id,
          addresses: walletData.addresses
        },
        message: 'Wallet imported successfully'
      })
    }
    
    if (action === 'reveal') {
      if (!existingWallet) {
        return NextResponse.json({
          success: false,
          error: 'No wallet found'
        }, { status: 404 })
      }
      
      if (!password) {
        return NextResponse.json({
          success: false,
          error: 'Password required to reveal mnemonic'
        }, { status: 400 })
      }
      
      const encrypted = parseEncryptedMnemonic(existingWallet)
      if (!encrypted) {
        return NextResponse.json({
          success: false,
          error: 'Wallet not properly encrypted'
        }, { status: 500 })
      }
      
      try {
        const mnemonic = decryptMnemonic(encrypted, password)
        
        return NextResponse.json({
          success: true,
          mnemonic,
          warning: '⚠️ Keep your mnemonic secure! Never share it.'
        })
      } catch {
        return NextResponse.json({
          success: false,
          error: 'Invalid password'
        }, { status: 401 })
      }
    }
    
    if (action === 'x402-prepare') {
      const { amount, recipient, chain = 'ethereum', memo } = body
      
      if (!amount || !recipient) {
        return NextResponse.json({
          success: false,
          error: 'Amount and recipient required'
        }, { status: 400 })
      }
      
      // Generate x402 payment URL
      const paymentId = Buffer.from(Date.now().toString()).toString('base64url')
      const paymentUrl = `x402://${chain}/${recipient}?amount=${amount}&id=${paymentId}${memo ? `&memo=${encodeURIComponent(memo)}` : ''}`
      
      return NextResponse.json({
        success: true,
        payment: {
          id: paymentId,
          url: paymentUrl,
          amount,
          recipient,
          chain,
          memo,
          expiresAt: Date.now() + 300000 // 5 minutes
        }
      })
    }
    
    return NextResponse.json({
      success: false,
      error: 'Invalid action. Use: create, import, reveal, or x402-prepare'
    }, { status: 400 })
  } catch (error) {
    console.error('Wallet POST error:', error)
    return NextResponse.json(
      { success: false, error: 'Failed to process wallet action' },
      { status: 500 }
    )
  }
}

// ============================================
// DELETE Handler - Remove Wallet
// ============================================

export async function DELETE(request: NextRequest) {
  try {
    const userId = await verifyAuth(request)
    if (!userId) {
      return NextResponse.json(
        { success: false, error: 'Unauthorized' },
        { status: 401 }
      )
    }
    
    const { searchParams } = new URL(request.url)
    const confirmed = searchParams.get('confirm') === 'true'
    
    if (!confirmed) {
      return NextResponse.json({
        success: false,
        error: 'Wallet deletion requires confirmation. Add ?confirm=true',
        warning: '⚠️ This action is IRREVERSIBLE. Make sure you have your mnemonic backed up!'
      }, { status: 400 })
    }
    
    // Delete wallet
    await prisma.wallet.delete({
      where: { userId }
    })
    
    // Clear user's wallet address
    await prisma.user.update({
      where: { id: userId },
      data: { walletAddress: null }
    })
    
    return NextResponse.json({
      success: true,
      message: 'Wallet deleted. Create a new wallet with POST /api/wallet'
    })
  } catch (error) {
    console.error('Wallet DELETE error:', error)
    return NextResponse.json(
      { success: false, error: 'Failed to delete wallet' },
      { status: 500 }
    )
  }
}
