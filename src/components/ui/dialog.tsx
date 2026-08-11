import * as React from "react"

export function Dialog({ open, onClose, children }: { open: boolean, onClose: () => void, children: React.ReactNode }) {
  if (!open) return null
  
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="fixed inset-0 bg-background/80 backdrop-blur-sm transition-opacity duration-300" onClick={onClose} />
      <div className="relative z-50 w-full max-w-md rounded-2xl border border-border/50 bg-background p-6 shadow-2xl animate-in zoom-in-95 duration-200">
        {children}
      </div>
    </div>
  )
}
