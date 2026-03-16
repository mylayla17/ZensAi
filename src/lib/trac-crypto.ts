/**
 * Trac Network Crypto Utilities
 * 
 * Provides Trac address generation and signing capabilities
 * Compatible with Trac Network mainnet (trac1... addresses)
 */

import { createHash, randomBytes } from 'crypto'
import * as bip39 from 'bip39'
import * as ed25519 from '@noble/ed25519'

// ============================================
// Constants
// ============================================

export const TRAC_BECH32_PREFIX = 'trac'
export const TRAC_BECH32_CHARSET = 'qpzry9x8gf2tvdw0s3jn54khce6mua7l'

// ============================================
// Bech32m Implementation
// ============================================

const BECH32M_CONST = 0x2bc830a3

function bech32Polymod(values: number[]): number {
  let GEN = [0x3b6a57b2, 0x26508e6d, 0x1ea119fa, 0x3d4233dd, 0x2a1462b3]
  let chk = 1
  for (let v of values) {
    let b = chk >> 25
    chk = ((chk & 0x1ffffff) << 5) ^ v
    for (let i = 0; i < 5; i++) {
      if ((b >> i) & 1) {
        chk ^= GEN[i]
      }
    }
  }
  return chk
}

function bech32HrpExpand(hrp: string): number[] {
  let ret: number[] = []
  for (let c of hrp) {
    ret.push(c.charCodeAt(0) >> 5)
  }
  ret.push(0)
  for (let c of hrp) {
    ret.push(c.charCodeAt(0) & 31)
  }
  return ret
}

function bech32CreateChecksum(hrp: string, data: number[], spec: number): number[] {
  let values = bech32HrpExpand(hrp).concat(data).concat([0, 0, 0, 0, 0, 0])
  let mod = bech32Polymod(values) ^ spec
  let ret: number[] = []
  for (let i = 0; i < 6; i++) {
    ret.push((mod >> (5 * (5 - i))) & 31)
  }
  return ret
}

function convertBits(data: Buffer, fromBits: number, toBits: number, pad: boolean): number[] | null {
  let acc = 0
  let bits = 0
  let ret: number[] = []
  let maxv = (1 << toBits) - 1
  
  for (let i = 0; i < data.length; i++) {
    let value = data[i]
    if (value < 0 || value >> fromBits !== 0) {
      return null
    }
    acc = (acc << fromBits) | value
    bits += fromBits
    while (bits >= toBits) {
      bits -= toBits
      ret.push((acc >> bits) & maxv)
    }
  }
  
  if (pad) {
    if (bits > 0) {
      ret.push((acc << (toBits - bits)) & maxv)
    }
  } else if (bits >= fromBits || ((acc << (toBits - bits)) & maxv)) {
    return null
  }
  
  return ret
}

/**
 * Encode a Buffer to Bech32m address
 */
export function encodeBech32m(hrp: string, data: Buffer): string {
  let converted = convertBits(data, 8, 5, true)
  if (!converted) {
    throw new Error('Failed to convert bits for Bech32m encoding')
  }
  
  let checksum = bech32CreateChecksum(hrp, converted, BECH32M_CONST)
  let combined = converted.concat(checksum)
  
  let ret = hrp + '1'
  for (let c of combined) {
    ret += TRAC_BECH32_CHARSET[c]
  }
  
  return ret
}

/**
 * Decode a Bech32m address to Buffer
 */
export function decodeBech32m(address: string): { hrp: string; data: Buffer } {
  let lower = address.toLowerCase()
  
  // Find separator
  let pos = lower.lastIndexOf('1')
  if (pos < 1 || pos + 7 > lower.length) {
    throw new Error('Invalid Bech32m address format')
  }
  
  let hrp = lower.slice(0, pos)
  let dataPart = lower.slice(pos + 1)
  
  // Decode data part
  let data: number[] = []
  for (let c of dataPart) {
    let idx = TRAC_BECH32_CHARSET.indexOf(c)
    if (idx === -1) {
      throw new Error('Invalid character in Bech32m address')
    }
    data.push(idx)
  }
  
  // Verify checksum
  let expected = bech32Polymod(bech32HrpExpand(hrp).concat(data))
  if (expected !== BECH32M_CONST) {
    throw new Error('Invalid Bech32m checksum')
  }
  
  // Remove checksum (last 6 chars)
  data = data.slice(0, -6)
  
  // Convert from 5-bit to 8-bit
  let converted = convertBits(Buffer.from(data.map(n => n)), 5, 8, false)
  if (!converted) {
    throw new Error('Failed to convert bits from Bech32m')
  }
  
  return {
    hrp,
    data: Buffer.from(converted),
  }
}

// ============================================
// Trac Key Derivation
// ============================================

/**
 * Derive Trac keypair from BIP39 mnemonic
 * 
 * Trac uses a simple derivation: SHA256(mnemonic) as seed for ED25519
 */
export async function deriveTracKeypair(mnemonic: string): Promise<{
  publicKey: Buffer
  secretKey: Buffer
  address: string
}> {
  // Normalize mnemonic
  const normalizedMnemonic = bip39.normalize(mnemonic)
  
  // Validate mnemonic
  if (!bip39.validateMnemonic(normalizedMnemonic)) {
    throw new Error('Invalid mnemonic')
  }
  
  // Generate seed from mnemonic (similar to Trac's approach)
  // Trac uses trac-crypto-api which derives from mnemonic directly
  const seed = await bip39.mnemonicToSeed(normalizedMnemonic, 'trac')
  
  // Use first 32 bytes as private key seed
  const privateKeySeed = seed.slice(0, 32)
  
  // Derive ED25519 keypair
  const secretKey = Buffer.from(privateKeySeed)
  const publicKey = Buffer.from(await ed25519.getPublicKeyAsync(secretKey))
  
  // Combine for full secret key (64 bytes: 32 seed + 32 public)
  const fullSecretKey = Buffer.concat([secretKey, publicKey])
  
  // Generate address
  const address = encodeBech32m(TRAC_BECH32_PREFIX, publicKey)
  
  return {
    publicKey,
    secretKey: fullSecretKey,
    address,
  }
}

/**
 * Sign a message with Trac private key
 */
export async function signTracMessage(
  message: Buffer | string,
  secretKey: Buffer
): Promise<Buffer> {
  const msg = typeof message === 'string' ? Buffer.from(message) : message
  
  // ED25519 private key is first 32 bytes
  const privKey = secretKey.slice(0, 32)
  
  const signature = await ed25519.signAsync(msg, privKey)
  return Buffer.from(signature)
}

/**
 * Verify a Trac signature
 */
export async function verifyTracSignature(
  message: Buffer | string,
  signature: Buffer,
  publicKey: Buffer
): Promise<boolean> {
  const msg = typeof message === 'string' ? Buffer.from(message) : message
  
  try {
    return await ed25519.verifyAsync(signature, msg, publicKey)
  } catch {
    return false
  }
}

// ============================================
// Trac Wallet Generation
// ============================================

export interface TracWallet {
  mnemonic: string
  publicKey: string  // hex
  secretKey: string  // hex (encrypted separately)
  address: string    // trac1...
}

/**
 * Generate a new Trac wallet
 */
export async function generateTracWallet(): Promise<TracWallet> {
  const mnemonic = bip39.generateMnemonic(128) // 12 words
  const keypair = await deriveTracKeypair(mnemonic)
  
  return {
    mnemonic,
    publicKey: keypair.publicKey.toString('hex'),
    secretKey: keypair.secretKey.toString('hex'),
    address: keypair.address,
  }
}

/**
 * Restore Trac wallet from mnemonic
 */
export async function restoreTracWallet(mnemonic: string): Promise<TracWallet> {
  const keypair = await deriveTracKeypair(mnemonic)
  
  return {
    mnemonic,
    publicKey: keypair.publicKey.toString('hex'),
    secretKey: keypair.secretKey.toString('hex'),
    address: keypair.address,
  }
}

export default {
  encodeBech32m,
  decodeBech32m,
  deriveTracKeypair,
  signTracMessage,
  verifyTracSignature,
  generateTracWallet,
  restoreTracWallet,
}
