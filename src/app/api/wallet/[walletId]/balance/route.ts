import { NextRequest, NextResponse } from 'next/server'
import { JsonRpcProvider, Contract, formatUnits } from 'ethers'

// Chain configurations
const CHAIN_CONFIGS: Record<string, { rpc: string; usdt: string }> = {
  polygon: {
    rpc: 'https://rpc-amoy.polygon.technology',
    usdt: '0x0CE3debb9Ff5975C9617e6276f020E7fDdE249B6'
  },
  arbitrum: {
    rpc: 'https://sepolia-rollup.arbitrum.io/rpc',
    usdt: '0xe6B817E3bf3a97fFf5037855DADAd7328c7876e4'
  },
  ethereum: {
    rpc: 'https://eth-sepolia.public.blastapi.io',
    usdt: '0x7169D38820dfd117C3FA1f22a697dBA58d90BA06'
  }
}

// USDT ABI (minimal)
const USDT_ABI = [
  'function balanceOf(address owner) view returns (uint256)',
  'function decimals() view returns (uint8)',
  'function symbol() view returns (string)'
]

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ walletId: string }> }
) {
  try {
    const { walletId } = await params
    const searchParams = request.nextUrl.searchParams
    const chain = searchParams.get('chain') || 'polygon'
    const asset = searchParams.get('asset') || 'USDT'
    const address = searchParams.get('address')

    if (!address) {
      return NextResponse.json(
        { success: false, error: 'Address is required' },
        { status: 400 }
      )
    }

    const chainConfig = CHAIN_CONFIGS[chain]
    if (!chainConfig) {
      return NextResponse.json(
        { success: false, error: 'Unsupported chain' },
        { status: 400 }
      )
    }

    const provider = new JsonRpcProvider(chainConfig.rpc)
    let balance = '0'

    if (asset.toUpperCase() === 'USDT') {
      const usdtContract = new Contract(chainConfig.usdt, USDT_ABI, provider)
      const [rawBalance, decimals] = await Promise.all([
        usdtContract.balanceOf(address),
        usdtContract.decimals()
      ])
      balance = formatUnits(rawBalance, decimals)
    } else {
      const rawBalance = await provider.getBalance(address)
      balance = formatUnits(rawBalance, 18)
    }

    return NextResponse.json({
      success: true,
      walletId,
      chain,
      asset,
      address,
      balance
    })

  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message },
      { status: 500 }
    )
  }
}
