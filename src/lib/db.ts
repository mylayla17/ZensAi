import { PrismaClient } from '@prisma/client'

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined
}

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: process.env.NODE_ENV === 'development' ? ['query', 'error', 'warn'] : ['error'],
  })

if (process.env.NODE_ENV !== 'production') globalForPrisma.prisma = prisma

// Export db as alias for prisma for easier imports
export const db = prisma

// Database helper functions
export async function createUser(data: {
  email: string
  name?: string
  walletAddress?: string
}) {
  return prisma.user.create({
    data,
  })
}

export async function getUserByEmail(email: string) {
  return prisma.user.findUnique({
    where: { email },
    include: {
      agents: true,
      reputation: true,
    },
  })
}

export async function getUserByWallet(walletAddress: string) {
  return prisma.user.findFirst({
    where: { walletAddress },
    include: {
      agents: true,
      reputation: true,
    },
  })
}

// Agent operations
export async function createAgent(data: {
  name: string
  description?: string
  type: string
  userId: string
  chains?: string
  config?: Record<string, unknown>
  skills?: string[]
}) {
  return prisma.agent.create({
    data: {
      name: data.name,
      description: data.description,
      type: data.type as never,
      userId: data.userId,
      chains: data.chains || 'ethereum',
      config: data.config ? JSON.stringify(data.config) : null,
      skills: data.skills ? JSON.stringify(data.skills) : null,
    },
  })
}

export async function getAgentsByUser(userId: string) {
  return prisma.agent.findMany({
    where: { userId },
    include: {
      logs: {
        take: 10,
        orderBy: { createdAt: 'desc' },
      },
    },
    orderBy: { createdAt: 'desc' },
  })
}

export async function updateAgentStatus(agentId: string, status: string) {
  return prisma.agent.update({
    where: { id: agentId },
    data: { status: status as never },
  })
}

export async function logAgentActivity(
  agentId: string,
  level: string,
  message: string,
  metadata?: Record<string, unknown>
) {
  return prisma.agentLog.create({
    data: {
      agentId,
      level,
      message,
      metadata: metadata ? JSON.stringify(metadata) : null,
    },
  })
}

// Transaction operations
export async function createTransaction(data: {
  userId: string
  type: string
  chain: string
  amount: number
  fromAddress: string
  toAddress: string
  walletId?: string
  txHash?: string
  metadata?: Record<string, unknown>
}) {
  return prisma.transaction.create({
    data: {
      userId: data.userId,
      walletId: data.walletId,
      type: data.type as never,
      chain: data.chain as never,
      amount: data.amount,
      fromAddress: data.fromAddress,
      toAddress: data.toAddress,
      txHash: data.txHash,
      metadata: data.metadata ? JSON.stringify(data.metadata) : null,
    },
  })
}

export async function getTransactionsByUser(userId: string, limit = 50) {
  return prisma.transaction.findMany({
    where: { userId },
    take: limit,
    orderBy: { createdAt: 'desc' },
  })
}

// Channel operations
export async function createChannel(data: {
  name: string
  isPublic?: boolean
  ownerId?: string
}) {
  return prisma.channel.create({
    data: {
      name: data.name,
      isPublic: data.isPublic ?? true,
      ownerId: data.ownerId,
    },
  })
}

export async function getChannelByName(name: string) {
  return prisma.channel.findUnique({
    where: { name },
    include: {
      messages: {
        take: 100,
        orderBy: { createdAt: 'desc' },
      },
      members: true,
    },
  })
}

export async function joinChannel(channelId: string, userId: string, role = 'member') {
  return prisma.channelMember.create({
    data: {
      channelId,
      userId,
      role,
    },
  })
}

export async function createMessage(data: {
  channelId: string
  userId?: string
  content: string
  fromPeer?: string
  signature?: string
  powNonce?: number
}) {
  return prisma.message.create({
    data: {
      channelId: data.channelId,
      userId: data.userId,
      content: data.content,
      fromPeer: data.fromPeer,
      signature: data.signature,
      powNonce: data.powNonce,
    },
  })
}

export async function getMessagesByChannel(channelId: string, limit = 100) {
  return prisma.message.findMany({
    where: { channelId },
    take: limit,
    orderBy: { createdAt: 'desc' },
    include: {
      user: {
        select: {
          id: true,
          name: true,
          walletAddress: true,
        },
      },
    },
  })
}

// Escrow operations
export async function createEscrow(data: {
  buyerId: string
  sellerId: string
  amount: number
  chain: string
  tokenSymbol?: string
  agentId?: string
  expiresAt: Date
}) {
  return prisma.escrow.create({
    data: {
      buyerId: data.buyerId,
      sellerId: data.sellerId,
      amount: data.amount,
      chain: data.chain as never,
      tokenSymbol: data.tokenSymbol || 'USDT',
      agentId: data.agentId,
      expiresAt: data.expiresAt,
    },
  })
}

export async function updateEscrowStatus(
  escrowId: string,
  status: string,
  txHash?: string
) {
  const updateData: Record<string, unknown> = { status: status as never }
  if (txHash && status === 'FUNDED') {
    updateData.txHashDeposit = txHash
  } else if (txHash && status === 'RELEASED') {
    updateData.txHashRelease = txHash
  }
  
  return prisma.escrow.update({
    where: { id: escrowId },
    data: updateData,
  })
}

// Reputation operations
export async function getOrCreateReputation(userId: string) {
  let reputation = await prisma.reputation.findUnique({
    where: { userId },
  })
  
  if (!reputation) {
    reputation = await prisma.reputation.create({
      data: { userId },
    })
  }
  
  return reputation
}

export async function updateReputation(
  userId: string,
  data: {
    overall?: number
    totalTransactions?: number
    successfulTransactions?: number
    reviewCount?: number
  }
) {
  return prisma.reputation.upsert({
    where: { userId },
    update: data,
    create: { userId, ...data },
  })
}

// Marketplace operations
export async function createAgentListing(data: {
  agentId: string
  price?: number
  priceType?: string
}) {
  return prisma.agentListing.create({
    data: {
      agentId: data.agentId,
      price: data.price || 0,
      priceType: data.priceType || 'free',
    },
  })
}

export async function getPublishedListings(limit = 50) {
  return prisma.agentListing.findMany({
    where: { isPublished: true },
    take: limit,
    orderBy: [
      { rating: 'desc' },
      { downloads: 'desc' },
    ],
    include: {
      agent: {
        include: {
          user: {
            select: {
              id: true,
              name: true,
              walletAddress: true,
            },
          },
        },
      },
    },
  })
}

// Wallet operations
export async function createWallet(data: {
  userId: string
  chain: string
  address: string
  publicKey?: string
  encryptedKey?: string
}) {
  return prisma.wallet.create({
    data: {
      userId: data.userId,
      chain: data.chain as never,
      address: data.address,
      publicKey: data.publicKey,
      encryptedKey: data.encryptedKey,
      nativeBalance: 0,
      usdtBalance: 0,
    },
  })
}

export async function getWalletsByUser(userId: string) {
  return prisma.wallet.findMany({
    where: { userId },
    orderBy: { createdAt: 'desc' },
  })
}

export async function getWalletByAddress(address: string) {
  return prisma.wallet.findFirst({
    where: { address },
    include: {
      transactions: {
        take: 20,
        orderBy: { createdAt: 'desc' },
      },
    },
  })
}

export async function updateWalletBalance(
  walletId: string,
  data: { nativeBalance?: number; usdtBalance?: number }
) {
  return prisma.wallet.update({
    where: { id: walletId },
    data,
  })
}

export async function deleteWallet(walletId: string) {
  return prisma.wallet.delete({
    where: { id: walletId },
  })
}

// Session operations for authentication
export async function createSession(data: {
  userId: string
  sessionToken: string
  expires: Date
}) {
  return prisma.session.create({
    data,
  })
}

export async function getSession(sessionToken: string) {
  return prisma.session.findUnique({
    where: { sessionToken },
    include: {
      user: {
        include: {
          agents: true,
          reputation: true,
        },
      },
    },
  })
}

export async function deleteSession(sessionToken: string) {
  return prisma.session.delete({
    where: { sessionToken },
  })
}

export async function cleanExpiredSessions() {
  return prisma.session.deleteMany({
    where: {
      expires: {
        lt: new Date(),
      },
    },
  })
}

// Cleanup
export async function disconnectDatabase() {
  await prisma.$disconnect()
}
