'use client'

import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import { usePdfiumEngine } from '@embedpdf/engines/react'
import type { PdfEngine } from '@embedpdf/models'

type Engine = PdfEngine<Blob> | null

const EngineContext = createContext<{ engine: Engine; requestEngine: () => void } | null>(null)

function EngineLoader({ onEngine }: { onEngine: (engine: Engine) => void }) {
  const { engine } = usePdfiumEngine()
  useEffect(() => onEngine(engine), [engine, onEngine])
  return null
}

export function PdfEngineProvider({ children }: { children: ReactNode }) {
  const [engine, setEngine] = useState<Engine>(null)
  const [requested, setRequested] = useState(false)
  const requestEngine = useCallback(() => setRequested(true), [])

  // The loader stays mounted across tab changes. Original and Reading get the
  // same PDFium worker even though each tab manages its own document lifetime.
  return (
    <EngineContext.Provider value={{ engine, requestEngine }}>
      {children}
      {requested && <EngineLoader onEngine={setEngine} />}
    </EngineContext.Provider>
  )
}

export function useSharedPdfEngine(): Engine {
  const context = useContext(EngineContext)
  const requestEngine = context?.requestEngine
  useEffect(() => requestEngine?.(), [requestEngine])
  return context?.engine ?? null
}
