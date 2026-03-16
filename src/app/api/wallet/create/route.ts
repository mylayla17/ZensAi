import { NextRequest, NextResponse } from 'next/server'
import { generateMnemonic, validateMnemonic, mnemonicToSeed } from 'bip39'
import { HDKey } from '@scure/bip32'
import { Wallet as EthWallet } from 'ethers'

// Simple in-memory wallet store (in production, use database)
const walletStore = new Map<string, any>()

export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const { type = 'user' } = body

    // Generate mnemonic
    const mnemonic = generateMnemonic(128) // 12 words
    const seed = await mnemonicToSeed(mnemonic)
    const hdKey = HDKey.fromMasterSeed(seed)
    
    // Derive EVM address
    const derived = hdKey.derive("m/44'/60'/0'/0/0")
    
    if (!derived.privateKey) {
      throw new Error('Failed to derive private key')
    }
    
    const ethWallet = new EthWallet(derived.privateKey)
    const address = ethWallet.address
    
    // Create wallet object
    const walletId = `wdk_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`
    
    const wallet = {
      id: walletId,
      mnemonic,
      addresses: {
        ethereum: address,
        polygon: address,
        arbitrum: address
      },
      createdAt: Date.now(),
      type
    }
    
    // Store wallet (in production, encrypt and store securely)
    walletStore.set(walletId, wallet)
    
    return NextResponse.json({
      success: true,
      ...wallet
    })
    
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message },
      { status: 500 }
    )
  }
}
