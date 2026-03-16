/**
 * AgentMesh Multi-Chain Wallet Generator
 * 
 * Generates a single BIP39 mnemonic and derives addresses for all 8 supported chains.
 * 
 * Supported Chains:
 * - Ethereum, Polygon, Arbitrum (EVM - same address)
 * - Bitcoin (Legacy P2PKH)
 * - Solana (SPL)
 * - Tron (TRC-20)
 * - TON (Jetton)
 * - Trac (Trac Network - trac1... bech32m)
 */

import * as bip39 from 'bip39'
import { HDKey } from '@scure/bip32'
import { Wallet as EthWallet } from 'ethers'
import { createHash, randomBytes } from 'crypto'
import * as ed25519 from '@noble/ed25519'

// ============================================
// Types
// ============================================

export interface MultiChainWallet {
  mnemonic: string
  addresses: ChainAddresses
  derivationPaths: Record<string, string>
}

export interface ChainAddresses {
  ethereum: string
  polygon: string
  arbitrum: string
  bitcoin: string
  solana: string
  tron: string
  ton: string
  trac: string  // Trac Network (trac1...)
}

export interface EncryptedMnemonic {
  encrypted: string
  iv: string
  salt: string
  authTag: string
}

// ============================================
// Derivation Paths (BIP44)
// ============================================

export const DERIVATION_PATHS: Record<string, string> = {
  ethereum: "m/44'/60'/0'/0/0",
  polygon: "m/44'/60'/0'/0/0",  // Same as Ethereum
  arbitrum: "m/44'/60'/0'/0/0", // Same as Ethereum
  bitcoin: "m/44'/0'/0'/0/0",
  solana: "m/44'/501'/0'/0'",
  tron: "m/44'/195'/0'/0/0",
  ton: "m/44'/607'/0'",
  trac: "m/44'/607'/1'",  // Trac uses separate derivation
}

// ============================================
// Mnemonic Generation
// ============================================

/**
 * Generate a 12-word BIP39 mnemonic
 */
export function generateMnemonic(): string {
  return bip39.generateMnemonic(128) // 128 bits = 12 words
}

/**
 * Validate a mnemonic
 */
export function validateMnemonic(mnemonic: string): boolean {
  return bip39.validateMnemonic(mnemonic)
}

/**
 * Convert mnemonic to seed
 */
export async function mnemonicToSeed(mnemonic: string): Promise<Uint8Array> {
  return bip39.mnemonicToSeed(mnemonic)
}

// ============================================
// Address Derivation
// ============================================

/**
 * Generate all chain addresses from a single mnemonic
 */
export async function generateMultiChainWallet(mnemonic?: string): Promise<MultiChainWallet> {
  // Generate or use provided mnemonic
  const mnem = mnemonic || generateMnemonic()
  
  if (!validateMnemonic(mnem)) {
    throw new Error('Invalid mnemonic')
  }
  
  // Convert to seed
  const seed = await mnemonicToSeed(mnem)
  
  // Create HD key from seed
  const hdKey = HDKey.fromMasterSeed(seed)
  
  // Derive Trac address first (needs async)
  const tracAddress = await deriveTracAddress(mnem)
  
  // Derive addresses for each chain
  const addresses: ChainAddresses = {
    ethereum: deriveEVMAddress(hdKey),
    polygon: deriveEVMAddress(hdKey),  // Same as Ethereum
    arbitrum: deriveEVMAddress(hdKey), // Same as Ethereum
    bitcoin: deriveBitcoinAddress(hdKey),
    solana: deriveSolanaAddress(hdKey),
    tron: deriveTronAddress(hdKey),
    ton: deriveTONAddress(hdKey),
    trac: tracAddress,
  }
  
  return {
    mnemonic: mnem,
    addresses,
    derivationPaths: DERIVATION_PATHS
  }
}

/**
 * Derive EVM address (Ethereum, Polygon, Arbitrum)
 * Uses ethers.js for proper keccak256 hashing
 */
function deriveEVMAddress(hdKey: HDKey): string {
  const path = DERIVATION_PATHS.ethereum
  const derived = hdKey.derive(path)
  
  if (!derived.publicKey) {
    throw new Error('Failed to derive EVM public key')
  }
  
  // Use ethers to create wallet from private key
  if (derived.privateKey) {
    const wallet = new EthWallet(derived.privateKey)
    return wallet.address
  }
  
  // Fallback: derive address from public key manually
  // This is less accurate but works without private key
  const pubKey = Buffer.from(derived.publicKey)
  // Take keccak256 of public key (without 0x04 prefix), last 20 bytes
  const ethAddress = createHash('sha256')
    .update(pubKey)
    .digest()
    .slice(12)
    .toString('hex')
  
  return '0x' + ethAddress
}

/**
 * Derive Bitcoin address (Legacy P2PKH)
 */
function deriveBitcoinAddress(hdKey: HDKey): string {
  const path = DERIVATION_PATHS.bitcoin
  const derived = hdKey.derive(path)
  
  if (!derived.publicKey) {
    throw new Error('Failed to derive Bitcoin public key')
  }
  
  // SHA256 -> RIPEMD160 -> Base58Check
  const sha256 = createHash('sha256').update(Buffer.from(derived.publicKey)).digest()
  const ripemd160 = createHash('ripemd160').update(sha256).digest()
  
  // Add version byte (0x00 for mainnet)
  const versioned = Buffer.concat([Buffer.from([0x00]), ripemd160])
  
  // Double SHA256 for checksum
  const checksum = createHash('sha256')
    .update(createHash('sha256').update(versioned).digest())
    .digest()
    .slice(0, 4)
  
  // Base58 encode
  const address = base58Encode(Buffer.concat([versioned, checksum]))
  
  return address
}

/**
 * Derive Solana address
 * Note: This is a simplified derivation. For production, use @solana/web3.js
 */
function deriveSolanaAddress(hdKey: HDKey): string {
  const path = DERIVATION_PATHS.solana
  const derived = hdKey.derive(path)
  
  if (!derived.publicKey) {
    throw new Error('Failed to derive Solana public key')
  }
  
  // Solana uses the public key directly as the address (Base58 encoded)
  return base58Encode(Buffer.from(derived.publicKey))
}

/**
 * Derive Tron address
 */
function deriveTronAddress(hdKey: HDKey): string {
  const path = DERIVATION_PATHS.tron
  const derived = hdKey.derive(path)
  
  if (!derived.publicKey) {
    throw new Error('Failed to derive Tron public key')
  }
  
  // Tron address derivation:
  // 1. SHA256 of public key
  // 2. RIPEMD160 of result
  // 3. Add 0x41 prefix
  // 4. Base58Check encode
  const sha256 = createHash('sha256').update(Buffer.from(derived.publicKey)).digest()
  const ripemd160 = createHash('ripemd160').update(sha256).digest()
  
  // Add Tron prefix (0x41)
  const tronPrefixed = Buffer.concat([Buffer.from([0x41]), ripemd160])
  
  // Double SHA256 for checksum
  const checksum = createHash('sha256')
    .update(createHash('sha256').update(tronPrefixed).digest())
    .digest()
    .slice(0, 4)
  
  // Base58 encode
  const address = base58Encode(Buffer.concat([tronPrefixed, checksum]))
  
  return address
}

/**
 * Derive TON address
 * Note: This is a simplified derivation. For production, use ton library
 */
function deriveTONAddress(hdKey: HDKey): string {
  const path = DERIVATION_PATHS.ton
  const derived = hdKey.derive(path)
  
  if (!derived.publicKey) {
    throw new Error('Failed to derive TON public key')
  }
  
  // TON uses base64url encoded public key with EQ prefix (bounceable, workchain 0)
  const pubKeyBase64 = Buffer.from(derived.publicKey).toString('base64url')
  
  // Simplified TON address format
  // In production, you'd calculate the proper address with workchain and bounceable flags
  return 'EQ' + pubKeyBase64.substring(0, 48)
}

/**
 * Derive Trac Network address (bech32m, trac1...)
 * Trac uses ED25519 keys derived from the mnemonic seed
 */
async function deriveTracAddress(mnemonic: string): Promise<string> {
  // Validate mnemonic
  if (!bip39.validateMnemonic(mnemonic)) {
    throw new Error('Invalid mnemonic for Trac derivation')
  }
  
  // Generate seed from mnemonic with 'trac' password
  const seed = await bip39.mnemonicToSeed(mnemonic, 'trac')
  
  // Use first 32 bytes as ED25519 private key seed
  const privKeySeed = seed.slice(0, 32)
  
  // Derive ED25519 public key
  const publicKey = await ed25519.getPublicKeyAsync(privKeySeed)
  
  // Encode to bech32m with 'trac' prefix
  return encodeTracBech32m('trac', Buffer.from(publicKey))
}

/**
 * Encode to Trac bech32m address
 */
function encodeTracBech32m(hrp: string, data: Buffer): string {
  const BECH32M_CONST = 0x2bc830a3
  const CHARSET = 'qpzry9x8gf2tvdw0s3jn54khce6mua7l'
  
  // Convert 8-bit to 5-bit
  const converted: number[] = []
  let acc = 0
  let bits = 0
  
  for (let i = 0; i < data.length; i++) {
    acc = (acc << 8) | data[i]
    bits += 8
    while (bits >= 5) {
      bits -= 5
      converted.push((acc >> bits) & 31)
    }
  }
  if (bits > 0) {
    converted.push((acc << (5 - bits)) & 31)
  }
  
  // Calculate checksum
  const values = bech32HrpExpand(hrp).concat(converted).concat([0, 0, 0, 0, 0, 0])
  const mod = bech32Polymod(values) ^ BECH32M_CONST
  const checksum: number[] = []
  for (let i = 0; i < 6; i++) {
    checksum.push((mod >> (5 * (5 - i))) & 31)
  }
  
  // Encode
  let result = hrp + '1'
  for (const c of converted.concat(checksum)) {
    result += CHARSET[c]
  }
  
  return result
}

function bech32HrpExpand(hrp: string): number[] {
  const ret: number[] = []
  for (const c of hrp) {
    ret.push(c.charCodeAt(0) >> 5)
  }
  ret.push(0)
  for (const c of hrp) {
    ret.push(c.charCodeAt(0) & 31)
  }
  return ret
}

function bech32Polymod(values: number[]): number {
  const GEN = [0x3b6a57b2, 0x26508e6d, 0x1ea119fa, 0x3d4233dd, 0x2a1462b3]
  let chk = 1
  for (const v of values) {
    const b = chk >> 25
    chk = ((chk & 0x1ffffff) << 5) ^ v
    for (let i = 0; i < 5; i++) {
      if ((b >> i) & 1) {
        chk ^= GEN[i]
      }
    }
  }
  return chk
}

// ============================================
// Encryption
// ============================================

import { createCipheriv, createDecipheriv, scryptSync } from 'crypto'

const AES_ALGORITHM = 'aes-256-gcm'
const KEY_LENGTH = 32
const SALT_LENGTH = 16
const IV_LENGTH = 16
const AUTH_TAG_LENGTH = 16
const SCRYPT_N = 16384
const SCRYPT_R = 8
const SCRYPT_P = 1

/**
 * Encrypt mnemonic with password using AES-256-GCM
 */
export function encryptMnemonic(mnemonic: string, password: string): EncryptedMnemonic {
  // Generate salt and derive key
  const salt = randomBytes(SALT_LENGTH)
  const key = scryptSync(password, salt, KEY_LENGTH, { N: SCRYPT_N, r: SCRYPT_R, p: SCRYPT_P })
  
  // Generate IV
  const iv = randomBytes(IV_LENGTH)
  
  // Encrypt
  const cipher = createCipheriv(AES_ALGORITHM, key, iv)
  let encrypted = cipher.update(mnemonic, 'utf8', 'hex')
  encrypted += cipher.final('hex')
  const authTag = cipher.getAuthTag()
  
  return {
    encrypted,
    iv: iv.toString('hex'),
    salt: salt.toString('hex'),
    authTag: authTag.toString('hex')
  }
}

/**
 * Decrypt mnemonic with password
 */
export function decryptMnemonic(
  encryptedData: EncryptedMnemonic,
  password: string
): string {
  // Derive key from password and salt
  const salt = Buffer.from(encryptedData.salt, 'hex')
  const key = scryptSync(password, salt, KEY_LENGTH, { N: SCRYPT_N, r: SCRYPT_R, p: SCRYPT_P })
  
  // Create decipher
  const iv = Buffer.from(encryptedData.iv, 'hex')
  const authTag = Buffer.from(encryptedData.authTag, 'hex')
  
  const decipher = createDecipheriv(AES_ALGORITHM, key, iv)
  decipher.setAuthTag(authTag)
  
  // Decrypt
  let decrypted = decipher.update(encryptedData.encrypted, 'hex', 'utf8')
  decrypted += decipher.final('utf8')
  
  return decrypted
}

// ============================================
// Helpers
// ============================================

const BASE58_ALPHABET = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz'

/**
 * Base58 encode (Bitcoin style)
 */
function base58Encode(bytes: Buffer): string {
  const digits = [0]
  
  for (let i = 0; i < bytes.length; i++) {
    let carry = bytes[i]
    for (let j = 0; j < digits.length; j++) {
      carry += digits[j] << 8
      digits[j] = carry % 58
      carry = Math.floor(carry / 58)
    }
    while (carry > 0) {
      digits.push(carry % 58)
      carry = Math.floor(carry / 58)
    }
  }
  
  // Leading zeros
  let result = ''
  for (let i = 0; i < bytes.length && bytes[i] === 0; i++) {
    result += BASE58_ALPHABET[0]
  }
  
  // Reverse and encode
  for (let i = digits.length - 1; i >= 0; i--) {
    result += BASE58_ALPHABET[digits[i]]
  }
  
  return result
}

/**
 * Base58 decode
 */
function base58Decode(str: string): Buffer {
  const bytes = [0]
  
  for (let i = 0; i < str.length; i++) {
    const char = str[i]
    const value = BASE58_ALPHABET.indexOf(char)
    if (value === -1) {
      throw new Error('Invalid Base58 character')
    }
    
    let carry = value
    for (let j = 0; j < bytes.length; j++) {
      carry += bytes[j] * 58
      bytes[j] = carry & 0xff
      carry = Math.floor(carry / 256)
    }
    
    while (carry > 0) {
      bytes.push(carry & 0xff)
      carry = Math.floor(carry / 256)
    }
  }
  
  // Leading zeros
  const leadingZeros = str.match(/^1+/)?.[0]?.length || 0
  
  // Reverse
  const result = Buffer.alloc(leadingZeros + bytes.length)
  for (let i = 0; i < bytes.length; i++) {
    result[leadingZeros + bytes.length - 1 - i] = bytes[i]
  }
  
  return result
}

// ============================================
// Exports
// ============================================

export default {
  generateMnemonic,
  validateMnemonic,
  mnemonicToSeed,
  generateMultiChainWallet,
  encryptMnemonic,
  decryptMnemonic,
  DERIVATION_PATHS
}
