"use client"

import { Keyboard } from "lucide-react"
import { useRouter } from "next/navigation"
import { useEffect, useRef } from "react"

import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { useAutopilotStore } from "@/stores/autopilot-store"
import { useUiStore } from "@/stores/ui-store"

const CHORD_ROUTES: Record<string, { href: string; label: string }> = {
  d: { href: "/dashboard", label: "Cosa Fare Oggi" },
  o: { href: "/orders", label: "Ordini in Corso" },
  s: { href: "/shipments", label: "Pacchi & Corrieri" },
  i: { href: "/inventory", label: "Magazzino & Costi" },
  f: { href: "/finance", label: "Soldi & Zero P.IVA" },
  v: { href: "/viral", label: "Idee & Video" },
  a: { href: "/ai-studio", label: "Aiuto IA (Gemini)" },
  c: { href: "/channels", label: "Canali & Rubrica" },
  p: { href: "/site-pulse", label: "Andamento Sito" },
  t: { href: "/trash", label: "Cestino & Storico" },
  ",": { href: "/settings", label: "Impostazioni & Backup" },
}

function isEditable(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  const tag = target.tagName
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || target.isContentEditable
}

export function KeyboardShortcuts() {
  const router = useRouter()
  const enabled = useAutopilotStore((s) => s.keyboardShortcutsEnabled)
  const shortcutsOpen = useUiStore((s) => s.shortcutsOpen)
  const setShortcutsOpen = useUiStore((s) => s.setShortcutsOpen)
  const setAutopilotDrawerOpen = useUiStore((s) => s.setAutopilotDrawerOpen)
  const openQuickAction = useUiStore((s) => s.openQuickAction)
  const chordArmedRef = useRef(false)
  const chordTimerRef = useRef<number | null>(null)

  useEffect(() => {
    const clearChord = () => {
      chordArmedRef.current = false
      if (chordTimerRef.current !== null) {
        window.clearTimeout(chordTimerRef.current)
        chordTimerRef.current = null
      }
    }

    const onKeyDown = (e: KeyboardEvent) => {
      if (!enabled) return
      if (e.key === "Escape") {
        clearChord()
        return
      }
      if (isEditable(e.target)) return

      // Alt+A toggle Autopilot Drawer
      if (e.altKey && !e.ctrlKey && !e.metaKey && e.key.toLowerCase() === "a") {
        e.preventDefault()
        setAutopilotDrawerOpen(!useUiStore.getState().autopilotDrawerOpen)
        return
      }

      if (e.ctrlKey || e.metaKey || e.altKey) return

      const key = e.key.toLowerCase()

      if (chordArmedRef.current) {
        const dest = CHORD_ROUTES[key]
        clearChord()
        if (dest) {
          e.preventDefault()
          router.push(dest.href)
        }
        return
      }

      if (key === "g") {
        chordArmedRef.current = true
        chordTimerRef.current = window.setTimeout(clearChord, 900)
        return
      }

      if (key === "n") {
        e.preventDefault()
        openQuickAction("sale")
        return
      }

      if (e.key === "?") {
        e.preventDefault()
        setShortcutsOpen(!useUiStore.getState().shortcutsOpen)
      }
    }

    window.addEventListener("keydown", onKeyDown)
    return () => {
      window.removeEventListener("keydown", onKeyDown)
      clearChord()
    }
  }, [enabled, openQuickAction, router, setAutopilotDrawerOpen, setShortcutsOpen])

  return (
    <Dialog open={shortcutsOpen} onOpenChange={setShortcutsOpen}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Keyboard className="size-4 text-gold" />
            Scorciatoie Tastiera
          </DialogTitle>
          <DialogDescription>
            Muoviti in tutto RetroAvia OS senza staccare le mani dalla tastiera. Disattivabili in Impostazioni.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="space-y-2">
            <p className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground">Azioni globali</p>
            <div className="grid gap-1.5 text-xs">
              {[
                { keys: ["Ctrl", "K"], desc: "Cerca / Calcolatrice / Azioni rapide" },
                { keys: ["Alt", "A"], desc: "Apri / Chiudi Centro Autopilot" },
                { keys: ["N"], desc: "Nuova Vendita Rapida" },
                { keys: ["Ctrl", "Z"], desc: "Annulla ultima modifica" },
                { keys: ["?"], desc: "Mostra questa guida scorciatoie" },
              ].map((row) => (
                <div key={row.desc} className="surface-inset flex items-center justify-between rounded-xl px-3 py-2">
                  <span>{row.desc}</span>
                  <span className="flex items-center gap-1">
                    {row.keys.map((k) => (
                      <kbd key={k} className="ra-kbd">{k}</kbd>
                    ))}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <p className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground">Navigazione rapida (premi G poi lettera)</p>
            <div className="grid gap-1.5 text-xs sm:grid-cols-2">
              {Object.entries(CHORD_ROUTES).map(([letter, info]) => (
                <div key={letter} className="surface-inset flex items-center justify-between rounded-lg px-2.5 py-1.5">
                  <span className="truncate">{info.label}</span>
                  <span className="flex shrink-0 items-center gap-1">
                    <kbd className="ra-kbd">G</kbd>
                    <kbd className="ra-kbd">{letter.toUpperCase()}</kbd>
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
