import { NextRequest, NextResponse } from 'next/server'
import { SignJWT, jwtVerify } from 'jose'
import { randomBytes, pbkdf2Sync, createHash } from 'crypto'
import { prisma } from '@/lib/db'
import { Prisma } from '@prisma/client'

// ============================================
// Configuration
// ============================================

const JWT_SECRET = new TextEncoder().encode(
  process.env.JWT_SECRET || 'agentmesh-production-secret-change-in-production'
)

const JWT_EXPIRES_IN = '7d'
const SESSION_EXPIRES_DAYS = 7
const COOKIE_NAME = 'agentmesh_auth'

// ============================================
// Cookie Utilities
// ============================================

interface CookieOptions {
  httpOnly: boolean
  secure: boolean
  sameSite: 'strict' | 'lax' | 'none'
  maxAge: number
  path: string
}

function getCookieOptions(): CookieOptions {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    maxAge: SESSION_EXPIRES_DAYS * 24 * 60 * 60, // 7 days in seconds
    path: '/',
  }
}

function setAuthCookie(response: NextResponse, token: string): NextResponse {
  const options = getCookieOptions()
  response.cookies.set(COOKIE_NAME, token, options)
  return response
}

function clearAuthCookie(response: NextResponse): NextResponse {
  response.cookies.delete(COOKIE_NAME)
  return response
}

function getTokenFromCookie(request: NextRequest): string | null {
  return request.cookies.get(COOKIE_NAME)?.value || null
}

function getTokenFromHeader(request: NextRequest): string | null {
  const authHeader = request.headers.get('Authorization')
  return authHeader?.startsWith('Bearer ') ? authHeader.slice(7) : null
}

// ============================================
// Password Utilities
// ============================================

function hashPassword(password: string, salt?: string): { hash: string; salt: string } {
  const usedSalt = salt || randomBytes(16).toString('hex')
  const hash = pbkdf2Sync(password, usedSalt, 100000, 64, 'sha512').toString('hex')
  return { hash, salt: usedSalt }
}

function verifyPassword(password: string, hash: string, salt: string): boolean {
  const { hash: newHash } = hashPassword(password, salt)
  return hash === newHash
}

// ============================================
// JWT Utilities
// ============================================

interface CustomJWTPayload {
  userId: string
  email: string
  sessionToken: string
  [key: string]: unknown
}

async function signJWT(payload: CustomJWTPayload): Promise<string> {
  return new SignJWT(payload as Record<string, unknown>)
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime(JWT_EXPIRES_IN)
    .sign(JWT_SECRET)
}

async function verifyJWT(token: string): Promise<CustomJWTPayload | null> {
  try {
    const { payload } = await jwtVerify(token, JWT_SECRET)
    return payload as unknown as CustomJWTPayload
  } catch {
    return null
  }
}

// ============================================
// Token Generation
// ============================================

function generateSessionToken(): string {
  return randomBytes(32).toString('hex')
}

// ============================================
// Response Helpers
// ============================================

function createAuthResponse(
  user: { id: string; email: string; name: string | null; walletAddress: string | null },
  sessionToken: string,
  jwtToken: string,
  includeToken: boolean = false
): NextResponse {
  const response = NextResponse.json({
    success: true,
    user: {
      id: user.id,
      email: user.email,
      name: user.name,
      walletAddress: user.walletAddress,
    },
    // Only include token in body for backwards compatibility during transition
    ...(includeToken && { 
      token: jwtToken,
      sessionToken,
      expiresIn: SESSION_EXPIRES_DAYS * 24 * 60 * 60 * 1000,
    }),
  })
  
  // Always set httpOnly cookie
  return setAuthCookie(response, jwtToken)
}

// ============================================
// API Handlers
// ============================================

// GET - Verify session / Get current user
export async function GET(request: NextRequest) {
  try {
    // Try cookie first, then header for backwards compatibility
    const token = getTokenFromCookie(request) || getTokenFromHeader(request)

    if (!token) {
      return NextResponse.json(
        { success: false, error: 'No token provided' },
        { status: 401 }
      )
    }

    // Verify JWT
    const payload = await verifyJWT(token)
    if (!payload) {
      return NextResponse.json(
        { success: false, error: 'Invalid token' },
        { status: 401 }
      )
    }

    // Verify session in database
    const session = await prisma.session.findUnique({
      where: { sessionToken: payload.sessionToken },
      include: {
        user: {
          include: {
            reputation: true,
          },
        },
      },
    })

    if (!session || session.expires < new Date()) {
      return NextResponse.json(
        { success: false, error: 'Session expired' },
        { status: 401 }
      )
    }

    const sessionUser = session.user as { id: string; email: string; name: string | null; walletAddress: string | null; reputation?: { overall: number } | null }
    
    const response = NextResponse.json({
      success: true,
      user: {
        id: sessionUser.id,
        email: sessionUser.email,
        name: sessionUser.name,
        walletAddress: sessionUser.walletAddress,
        reputation: sessionUser.reputation?.overall || 5.0,
      },
    })
    
    // Refresh cookie expiry
    return setAuthCookie(response, token)
  } catch (error) {
    console.error('Auth GET error:', error)
    return NextResponse.json(
      { success: false, error: 'Authentication failed' },
      { status: 500 }
    )
  }
}

// POST - Login / Register / Logout
export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const { action, email, password, name, walletAddress } = body

    switch (action) {
      case 'register': {
        if (!email || !password) {
          return NextResponse.json(
            { success: false, error: 'Email dan password diperlukan' },
            { status: 400 }
          )
        }

        if (password.length < 6) {
          return NextResponse.json(
            { success: false, error: 'Password minimal 6 karakter' },
            { status: 400 }
          )
        }

        // Check if user already exists
        const existingUser = await prisma.user.findUnique({
          where: { email },
        })

        if (existingUser) {
          return NextResponse.json(
            { success: false, error: 'Email sudah terdaftar' },
            { status: 400 }
          )
        }

        // Hash password
        const { hash, salt } = hashPassword(password)

        // Create user with transaction
        const user = await prisma.$transaction(async (tx) => {
          const newUser = await tx.user.create({
            data: {
              email,
              name: name || email.split('@')[0],
            },
          })

          // Store password in Account table
          await tx.account.create({
            data: {
              userId: newUser.id,
              type: 'credentials',
              provider: 'email',
              providerAccountId: email,
              token: hash, // Store password hash
              scope: salt,  // Store salt
            },
          })

          // Create reputation
          await tx.reputation.create({
            data: {
              userId: newUser.id,
            },
          })

          return newUser
        })

        // Create session
        const sessionToken = generateSessionToken()
        const expires = new Date(Date.now() + SESSION_EXPIRES_DAYS * 24 * 60 * 60 * 1000)

        await prisma.session.create({
          data: {
            userId: user.id,
            sessionToken,
            expires,
          },
        })

        // Generate JWT
        const jwtToken = await signJWT({
          userId: user.id,
          email: user.email,
          sessionToken,
        })

        // Include token in response for wallet creation (needs password)
        const response = NextResponse.json({
          success: true,
          user: {
            id: user.id,
            email: user.email,
            name: user.name,
            walletAddress: user.walletAddress,
          },
          token: jwtToken, // Include for wallet creation step
          needsWallet: true, // Signal that wallet needs to be created
          message: 'Account created. Now create your wallet.',
        })
        
        return setAuthCookie(response, jwtToken)
      }

      case 'login': {
        if (!email || !password) {
          return NextResponse.json(
            { success: false, error: 'Email dan password diperlukan' },
            { status: 400 }
          )
        }

        // Find user
        const user = await prisma.user.findUnique({
          where: { email },
        })

        if (!user) {
          return NextResponse.json(
            { success: false, error: 'Email atau password salah' },
            { status: 401 }
          )
        }

        // Find account with password
        const account = await prisma.account.findFirst({
          where: {
            userId: user.id,
            provider: 'email',
          },
        })

        if (!account || !account.token || !account.scope) {
          return NextResponse.json(
            { success: false, error: 'Akun tidak memiliki password. Coba login dengan wallet.' },
            { status: 401 }
          )
        }

        // Verify password
        if (!verifyPassword(password, account.token, account.scope)) {
          return NextResponse.json(
            { success: false, error: 'Email atau password salah' },
            { status: 401 }
          )
        }

        // Delete old sessions
        await prisma.session.deleteMany({
          where: { userId: user.id },
        })

        // Create session
        const sessionToken = generateSessionToken()
        const expires = new Date(Date.now() + SESSION_EXPIRES_DAYS * 24 * 60 * 60 * 1000)

        await prisma.session.create({
          data: {
            userId: user.id,
            sessionToken,
            expires,
          },
        })

        // Get reputation
        const reputation = await prisma.reputation.findUnique({
          where: { userId: user.id },
        })

        // Generate JWT
        const jwtToken = await signJWT({
          userId: user.id,
          email: user.email,
          sessionToken,
        })

        // Check if user has wallet
        const wallet = await prisma.wallet.findUnique({
          where: { userId: user.id }
        })

        const response = NextResponse.json({
          success: true,
          user: {
            id: user.id,
            email: user.email,
            name: user.name,
            walletAddress: user.walletAddress,
            reputation: reputation?.overall || 5.0,
          },
          hasWallet: !!wallet,
        })
        
        return setAuthCookie(response, jwtToken)
      }

      case 'wallet-login': {
        if (!walletAddress) {
          return NextResponse.json(
            { success: false, error: 'Wallet address diperlukan' },
            { status: 400 }
          )
        }

        // Find or create user by wallet
        let user = await prisma.user.findFirst({
          where: { walletAddress },
        })

        if (!user) {
          // Create new user with wallet
          user = await prisma.$transaction(async (tx) => {
            const newUser = await tx.user.create({
              data: {
                email: `${walletAddress}@agentmesh.io`,
                name: `User_${walletAddress.slice(0, 8)}`,
                walletAddress,
              },
            })

            await tx.reputation.create({
              data: {
                userId: newUser.id,
              },
            })

            return newUser
          })
        }

        // Delete old sessions
        await prisma.session.deleteMany({
          where: { userId: user.id },
        })

        // Create session
        const sessionToken = generateSessionToken()
        const expires = new Date(Date.now() + SESSION_EXPIRES_DAYS * 24 * 60 * 60 * 1000)

        await prisma.session.create({
          data: {
            userId: user.id,
            sessionToken,
            expires,
          },
        })

        // Generate JWT
        const jwtToken = await signJWT({
          userId: user.id,
          email: user.email,
          sessionToken,
        })

        const response = NextResponse.json({
          success: true,
          user: {
            id: user.id,
            email: user.email,
            name: user.name,
            walletAddress: user.walletAddress,
          },
        })
        
        return setAuthCookie(response, jwtToken)
      }

      case 'logout': {
        // Try to get token from cookie or header
        const token = getTokenFromCookie(request) || getTokenFromHeader(request)

        if (token) {
          const payload = await verifyJWT(token)
          if (payload?.sessionToken) {
            await prisma.session.delete({
              where: { sessionToken: payload.sessionToken },
            }).catch(() => {})
          }
        }

        const response = NextResponse.json({
          success: true,
          message: 'Berhasil logout',
        })
        
        return clearAuthCookie(response)
      }

      case 'refresh': {
        const token = getTokenFromCookie(request) || getTokenFromHeader(request)

        if (!token) {
          return NextResponse.json(
            { success: false, error: 'No token provided' },
            { status: 401 }
          )
        }

        const payload = await verifyJWT(token)
        if (!payload) {
          return NextResponse.json(
            { success: false, error: 'Invalid token' },
            { status: 401 }
          )
        }

        // Check session
        const session = await prisma.session.findUnique({
          where: { sessionToken: payload.sessionToken },
          include: { user: true },
        })

        if (!session) {
          return NextResponse.json(
            { success: false, error: 'Session not found' },
            { status: 401 }
          )
        }

        // Extend session
        const newExpires = new Date(Date.now() + SESSION_EXPIRES_DAYS * 24 * 60 * 60 * 1000)
        await prisma.session.update({
          where: { sessionToken: payload.sessionToken },
          data: { expires: newExpires },
        })

        // Generate new JWT
        const sessionUser = session.user as { id: string; email: string; name: string | null; walletAddress: string | null }
        const newJwtToken = await signJWT({
          userId: session.userId,
          email: sessionUser.email,
          sessionToken: payload.sessionToken,
        })

        const response = NextResponse.json({
          success: true,
          user: {
            id: sessionUser.id,
            email: sessionUser.email,
            name: sessionUser.name,
            walletAddress: sessionUser.walletAddress,
          },
        })
        
        return setAuthCookie(response, newJwtToken)
      }

      default:
        return NextResponse.json(
          { success: false, error: 'Invalid action' },
          { status: 400 }
        )
    }
  } catch (error) {
    console.error('Auth POST error:', error)
    return NextResponse.json(
      { success: false, error: 'Authentication failed' },
      { status: 500 }
    )
  }
}

// PUT - Update user profile
export async function PUT(request: NextRequest) {
  try {
    const token = getTokenFromCookie(request) || getTokenFromHeader(request)

    if (!token) {
      return NextResponse.json(
        { success: false, error: 'No token provided' },
        { status: 401 }
      )
    }

    const payload = await verifyJWT(token)
    if (!payload) {
      return NextResponse.json(
        { success: false, error: 'Invalid token' },
        { status: 401 }
      )
    }

    const body = await request.json()
    const { name, walletAddress } = body

    const updateData: Prisma.UserUpdateInput = {}
    if (name) updateData.name = name
    if (walletAddress) updateData.walletAddress = walletAddress

    const user = await prisma.user.update({
      where: { id: payload.userId },
      data: updateData,
    })

    return NextResponse.json({
      success: true,
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        walletAddress: user.walletAddress,
      },
    })
  } catch (error) {
    console.error('Auth PUT error:', error)
    return NextResponse.json(
      { success: false, error: 'Profile update failed' },
      { status: 500 }
    )
  }
}

// DELETE - Delete account
export async function DELETE(request: NextRequest) {
  try {
    const token = getTokenFromCookie(request) || getTokenFromHeader(request)

    if (!token) {
      return NextResponse.json(
        { success: false, error: 'No token provided' },
        { status: 401 }
      )
    }

    const payload = await verifyJWT(token)
    if (!payload) {
      return NextResponse.json(
        { success: false, error: 'Invalid token' },
        { status: 401 }
      )
    }

    // Delete session
    await prisma.session.delete({
      where: { sessionToken: payload.sessionToken },
    }).catch(() => {})

    // Delete user (cascade will handle related records)
    await prisma.user.delete({
      where: { id: payload.userId },
    })

    const response = NextResponse.json({
      success: true,
      message: 'Account deleted successfully',
    })
    
    return clearAuthCookie(response)
  } catch (error) {
    console.error('Auth DELETE error:', error)
    return NextResponse.json(
      { success: false, error: 'Account deletion failed' },
      { status: 500 }
    )
  }
}
