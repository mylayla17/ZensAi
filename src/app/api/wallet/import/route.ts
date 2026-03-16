import { NextRequest, NextResponse } from 'next/server'
import { validateMnemonic, mnemonicToSeed } from 'bip39'
import { HDKey } from '@scure/bip32'
import { Wallet as EthWallet } from 'ethers'

// Simple in-memory wallet store (shared with create route)
const walletStore = new Map<string, any>()

export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const { mnemonic, type = 'user' } = body

    if (!mnemonic || typeof mnemonic !== 'string') {
      return NextResponse.json(
        { success: false, error: 'Mnemonic is required' },
        { status: 400 }
      )
    }

    const trimmedMnemonic = mnemonic.trim().toLowerCase()

    // Validate mnemonic
    if (!validateMnemonic(trimmedMnemonic)) {
      return NextResponse.json(
        { success: false, error: 'Invalid mnemonic phrase' },
        { status: 400 }
      )
    }

    // Derive wallet from mnemonic
    const seed = await mnemonicToSeed(trimmedMnemonic)
    const hdKey = HDKey.fromMasterSeed(seed)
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
      mnemonic: trimmedMnemonic,
      addresses: {
        ethereum: address,
        polygon: address,
        arbitrum: address
      },
      createdAt: Date.now(),
      type
    }

    // Store wallet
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
