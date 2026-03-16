import { NextRequest, NextResponse } from 'next/server'
import { jwtVerify } from 'jose'

// ============================================
// Configuration
// ============================================

const JWT_SECRET = new TextEncoder().encode(
  process.env.JWT_SECRET || 'agentmesh-production-secret-change-in-production'
)

const COOKIE_NAME = 'agentmesh_auth'

// Routes that don't require authentication
const PUBLIC_ROUTES = [
  '/',
  '/api/auth',
  '/api/health',
]

// Routes that require authentication
const PROTECTED_ROUTES = [
  '/api/wallet',
  '/api/agents',
  '/api/marketplace',
  '/api/sidechannel',
  '/api/escrow',
]

// ============================================
// JWT Verification
// ============================================

interface JWTPayload {
  userId: string
  email: string
  sessionToken: string
  [key: string]: unknown
}

async function verifyJWT(token: string): Promise<JWTPayload | null> {
  try {
    const { payload } = await jwtVerify(token, JWT_SECRET)
    return payload as unknown as JWTPayload
  } catch {
    return null
  }
}

// ============================================
// Proxy Handler (Next.js 16+)
// ============================================

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl

  // Check if it's a public route
  const isPublicRoute = PUBLIC_ROUTES.some(route => 
    pathname === route || pathname.startsWith(route + '/')
  )

  // Check if it's a protected route
  const isProtectedRoute = PROTECTED_ROUTES.some(route =>
    pathname.startsWith(route)
  )

  // Allow public routes
  if (isPublicRoute && !isProtectedRoute) {
    return NextResponse.next()
  }

  // For protected routes, verify authentication
  if (isProtectedRoute) {
    const token = request.cookies.get(COOKIE_NAME)?.value

    if (!token) {
      return NextResponse.json(
        { success: false, error: 'Authentication required' },
        { status: 401 }
      )
    }

    const payload = await verifyJWT(token)

    if (!payload) {
      // Clear invalid cookie
      const response = NextResponse.json(
        { success: false, error: 'Invalid or expired token' },
        { status: 401 }
      )
      response.cookies.delete(COOKIE_NAME)
      return response
    }

    // Add user info to headers for API routes
    const response = NextResponse.next()
    response.headers.set('x-user-id', payload.userId)
    response.headers.set('x-user-email', payload.email)
    response.headers.set('x-session-token', payload.sessionToken)

    return response
  }

  // For other routes, just continue
  return NextResponse.next()
}

// ============================================
// Matcher Configuration
// ============================================

export const config = {
  matcher: [
    /*
     * Match all request paths except:
     * - _next/static (static files)
     * - _next/image (image optimization files)
     * - favicon.ico (favicon file)
     * - public folder files
     */
    '/((?!_next/static|_next/image|favicon.ico|public/).*)',
  ],
}
