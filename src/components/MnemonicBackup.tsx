'use client'

import { useState, useCallback, useEffect } from 'react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { 
  Shield, AlertTriangle, Copy, Check, ChevronRight, RefreshCw,
  Eye, EyeOff, Lock, Key, ArrowLeft
} from 'lucide-react'
import { cn } from '@/lib/utils'

// ============================================
// Types
// ============================================

interface MnemonicBackupProps {
  mnemonic: string
  onConfirm: () => Promise<void>
  onSkip?: () => void
  isRegistering?: boolean
}

// ============================================
// Mnemonic Backup Component
// ============================================

export function MnemonicBackup({ 
  mnemonic, 
  onConfirm, 
  onSkip,
  isRegistering = true 
}: MnemonicBackupProps) {
  const [step, setStep] = useState<'display' | 'verify' | 'confirm'>('display')
  const [copied, setCopied] = useState(false)
  const [showMnemonic, setShowMnemonic] = useState(true)
  const [isConfirming, setIsConfirming] = useState(false)
  const [verifyInputs, setVerifyInputs] = useState<string[]>([])
  const [verifyError, setVerifyError] = useState('')
  
  const words = mnemonic.trim().split(/\s+/)
  
  // Generate random indices for verification
  const [verifyIndices, setVerifyIndices] = useState<number[]>([])
  
  useEffect(() => {
    // Select 3 random words to verify
    const indices: number[] = []
    while (indices.length < 3) {
      const idx = Math.floor(Math.random() * 12)
      if (!indices.includes(idx)) {
        indices.push(idx)
      }
    }
    setVerifyIndices(indices.sort((a, b) => a - b))
  }, [])
  
  // Copy mnemonic to clipboard
  const handleCopy = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(mnemonic)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch (error) {
      console.error('Failed to copy:', error)
    }
  }, [mnemonic])
  
  // Handle verification
  const handleVerify = useCallback(() => {
    const correct = verifyIndices.every((idx, i) => 
      verifyInputs[i]?.toLowerCase().trim() === words[idx].toLowerCase()
    )
    
    if (correct) {
      setVerifyError('')
      setStep('confirm')
    } else {
      setVerifyError('One or more words are incorrect. Please try again.')
    }
  }, [verifyInputs, verifyIndices, words])
  
  // Handle final confirmation
  const handleConfirm = useCallback(async () => {
    setIsConfirming(true)
    try {
      await onConfirm()
    } catch (error) {
      console.error('Confirmation failed:', error)
    } finally {
      setIsConfirming(false)
    }
  }, [onConfirm])
  
  return (
    <Card className="w-full max-w-2xl mx-auto bg-slate-900 border-slate-700 text-white">
      <CardHeader className="text-center">
        <div className="w-16 h-16 mx-auto mb-4 rounded-full bg-gradient-to-br from-purple-500 to-pink-500 flex items-center justify-center">
          <Shield className="h-8 w-8 text-white" />
        </div>
        <CardTitle className="text-2xl">Backup Your Wallet</CardTitle>
        <CardDescription className="text-white/60">
          {step === 'display' && 'Write down these 12 words in the exact order shown'}
          {step === 'verify' && 'Verify you backed up your mnemonic correctly'}
          {step === 'confirm' && 'Final confirmation'}
        </CardDescription>
      </CardHeader>
      
      <CardContent className="space-y-6">
        {/* Warning Alert */}
        <Alert className="bg-yellow-500/10 border-yellow-500/30">
          <AlertTriangle className="h-4 w-4 text-yellow-400" />
          <AlertTitle className="text-yellow-400">Important!</AlertTitle>
          <AlertDescription className="text-yellow-200/80">
            <ul className="list-disc list-inside space-y-1 mt-2 text-sm">
              <li>This is the <strong>only way</strong> to recover your wallet</li>
              <li>Never share your mnemonic with anyone</li>
              <li>Write it on paper, don't save digitally</li>
              <li>Store it in a secure, private location</li>
            </ul>
          </AlertDescription>
        </Alert>
        
        {/* Step 1: Display Mnemonic */}
        {step === 'display' && (
          <>
            {/* Mnemonic Grid */}
            <div className="relative">
              <div className="absolute top-2 right-2 z-10 flex gap-2">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setShowMnemonic(!showMnemonic)}
                  className="text-white/60 hover:text-white"
                >
                  {showMnemonic ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </Button>
              </div>
              
              <div className={cn(
                "grid grid-cols-3 gap-2 p-4 rounded-lg bg-slate-800 border border-slate-700",
                !showMnemonic && "blur-sm select-none"
              )}>
                {words.map((word, idx) => (
                  <div 
                    key={idx}
                    className="flex items-center gap-2 p-2 rounded bg-slate-700/50"
                  >
                    <span className="text-xs text-purple-400 font-mono w-5">
                      {idx + 1}.
                    </span>
                    <span className="font-mono text-white">{word}</span>
                  </div>
                ))}
              </div>
            </div>
            
            {/* Copy Button */}
            <Button 
              variant="outline" 
              className="w-full border-slate-600 text-white hover:bg-slate-800"
              onClick={handleCopy}
            >
              {copied ? (
                <>
                  <Check className="mr-2 h-4 w-4 text-green-400" />
                  Copied to Clipboard!
                </>
              ) : (
                <>
                  <Copy className="mr-2 h-4 w-4" />
                  Copy to Clipboard
                </>
              )}
            </Button>
            
            {/* Continue Button */}
            <div className="flex gap-3">
              {onSkip && (
                <Button 
                  variant="ghost"
                  className="flex-1 text-white/60 hover:text-white"
                  onClick={onSkip}
                >
                  <ArrowLeft className="mr-2 h-4 w-4" />
                  Back
                </Button>
              )}
              <Button 
                className="flex-1 bg-gradient-to-r from-purple-500 to-pink-500 hover:from-purple-600 hover:to-pink-600"
                onClick={() => setStep('verify')}
              >
                I've Written It Down
                <ChevronRight className="ml-2 h-4 w-4" />
              </Button>
            </div>
          </>
        )}
        
        {/* Step 2: Verify */}
        {step === 'verify' && (
          <>
            <p className="text-center text-white/60 text-sm">
              Enter the following words from your mnemonic to verify:
            </p>
            
            <div className="space-y-4">
              {verifyIndices.map((idx, i) => (
                <div key={idx} className="flex items-center gap-3">
                  <span className="text-purple-400 font-mono w-20">
                    Word #{idx + 1}:
                  </span>
                  <input
                    type="text"
                    className="flex-1 px-4 py-2 rounded-lg bg-slate-800 border border-slate-600 text-white font-mono focus:border-purple-500 focus:outline-none"
                    placeholder={`Enter word ${idx + 1}`}
                    value={verifyInputs[i] || ''}
                    onChange={(e) => {
                      const newInputs = [...verifyInputs]
                      newInputs[i] = e.target.value
                      setVerifyInputs(newInputs)
                      setVerifyError('')
                    }}
                    autoComplete="off"
                    autoCorrect="off"
                    autoCapitalize="off"
                    spellCheck="false"
                  />
                </div>
              ))}
            </div>
            
            {verifyError && (
              <Alert className="bg-red-500/10 border-red-500/30">
                <AlertTriangle className="h-4 w-4 text-red-400" />
                <AlertDescription className="text-red-400">
                  {verifyError}
                </AlertDescription>
              </Alert>
            )}
            
            <div className="flex gap-3">
              <Button 
                variant="outline"
                className="flex-1 border-slate-600 text-white hover:bg-slate-800"
                onClick={() => {
                  setStep('display')
                  setVerifyInputs([])
                  setVerifyError('')
                }}
              >
                <ArrowLeft className="mr-2 h-4 w-4" />
                Back to Mnemonic
              </Button>
              <Button 
                className="flex-1 bg-gradient-to-r from-purple-500 to-pink-500"
                onClick={handleVerify}
                disabled={verifyInputs.length < 3 || verifyInputs.some(i => !i?.trim())}
              >
                Verify
                <ChevronRight className="ml-2 h-4 w-4" />
              </Button>
            </div>
          </>
        )}
        
        {/* Step 3: Confirm */}
        {step === 'confirm' && (
          <>
            <div className="text-center py-6">
              <div className="w-20 h-20 mx-auto mb-4 rounded-full bg-green-500/20 flex items-center justify-center">
                <Check className="h-10 w-10 text-green-400" />
              </div>
              <h3 className="text-xl font-semibold mb-2">Verification Complete!</h3>
              <p className="text-white/60 max-w-md mx-auto">
                Your mnemonic has been verified. It will be encrypted and stored securely.
                You will not be able to see it again unless you provide your password.
              </p>
            </div>
            
            <Alert className="bg-blue-500/10 border-blue-500/30">
              <Lock className="h-4 w-4 text-blue-400" />
              <AlertDescription className="text-blue-200/80">
                Your mnemonic will be encrypted with AES-256-GCM. Keep your password safe!
              </AlertDescription>
            </Alert>
            
            <div className="flex gap-3">
              <Button 
                variant="outline"
                className="flex-1 border-slate-600 text-white hover:bg-slate-800"
                onClick={() => setStep('verify')}
                disabled={isConfirming}
              >
                <ArrowLeft className="mr-2 h-4 w-4" />
                Back
              </Button>
              <Button 
                className="flex-1 bg-gradient-to-r from-green-500 to-emerald-500"
                onClick={handleConfirm}
                disabled={isConfirming}
              >
                {isConfirming ? (
                  <>
                    <RefreshCw className="mr-2 h-4 w-4 animate-spin" />
                    Securing...
                  </>
                ) : (
                  <>
                    <Key className="mr-2 h-4 w-4" />
                    Encrypt & Continue
                  </>
                )}
              </Button>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  )
}

export default MnemonicBackup
