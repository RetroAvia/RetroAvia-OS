"use client"

import { AlertTriangle, Copy, Sparkles } from "lucide-react"
import { useState } from "react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { NativeSelect } from "@/components/ui/native-select"
import { Textarea } from "@/components/ui/textarea"
import { checkBrandCompliance } from "@/config/retroavia-presets"
import { parseRawInsightsText } from "@/features/automation/engine/autopilot-engine"
import { logActivity } from "@/features/safety/api/safety-api"
import { computeViralScore } from "@/features/viral/engine/viral-score"
import { createClient } from "@/lib/supabase/client"
import {
  parseChecklist,
  parseScript,
  type ContentFormat,
  type ContentStatus,
  type HookCategory,
  type RosContentItem,
  type RosHook,
  type SocialPlatform,
} from "@/types/domain"

export const FORMAT_LABELS: Record<ContentFormat, string> = {
  reel_hero: "Reel Hero (Mar 20–30s)",
  reel_flash: "Extra SMM (Ven 8–15s)",
  carousel: "Carosello 4:5 (Gio)",
  short: "YouTube Short",
  pin: "Pinterest Pin",
}

export const STATUS_LABELS: Record<ContentStatus, string> = {
  idea: "Idea",
  scripted: "Script pronto",
  filming: "Da girare",
  editing: "Montaggio",
  scheduled: "Programmato",
  published: "Pubblicato",
}

export const HOOK_CATEGORY_LABELS: Record<HookCategory, string> = {
  visual: "Visivo / Macro",
  audio_orus: "Voce Hook (Orus)",
  asmr: "ASMR / Suono Reale",
  before_after: "Prima / Dopo",
  question: "Domanda Binaria",
  controversy: "Opinione Forte",
}

const PLATFORM_OPTIONS: Array<{ id: SocialPlatform; label: string }> = [
  { id: "instagram", label: "Instagram" },
  { id: "tiktok", label: "TikTok" },
  { id: "youtube", label: "YT Shorts" },
  { id: "pinterest", label: "Pinterest" },
]

export function ContentModal({
  open,
  onOpenChange,
  item,
  defaultFormat,
  defaultScheduledFor,
  hooks,
  onSaved,
}: {
  open: boolean
  onOpenChange: (o: boolean) => void
  item: RosContentItem | null
  defaultFormat?: ContentFormat
  defaultScheduledFor?: string
  hooks: RosHook[]
  onSaved: (msg: string, act: Awaited<ReturnType<typeof logActivity>>) => void
}) {
  const sc = parseScript(item?.script_json)
  const ch = parseChecklist(item?.checklist_json)

  const [title, setTitle] = useState(item?.title ?? "")
  const [theme, setTheme] = useState(item?.theme ?? "")
  const [format, setFormat] = useState<ContentFormat>((item?.format as ContentFormat) ?? defaultFormat ?? "reel_hero")
  const [status, setStatus] = useState<ContentStatus>((item?.status as ContentStatus) ?? "idea")
  const [platforms, setPlatforms] = useState<SocialPlatform[]>(
    (item?.platforms as SocialPlatform[] | undefined)?.length
      ? (item!.platforms as SocialPlatform[])
      : defaultFormat === "carousel"
        ? ["instagram"]
        : ["instagram", "tiktok"],
  )
  const [scheduledFor, setScheduledFor] = useState(item?.scheduled_for ?? defaultScheduledFor ?? "")
  const [hookText, setHookText] = useState(sc.hook_0_3s)
  const [body, setBody] = useState(sc.body)
  const [shots, setShots] = useState(sc.shots)
  const [cta, setCta] = useState(sc.cta)
  const [caption, setCaption] = useState(item?.caption ?? "")
  const [hashtags, setHashtags] = useState(item?.hashtags ?? "")
  const [noQr, setNoQr] = useState(ch.no_qr_tiktok)
  const [coverSafe, setCoverSafe] = useState(ch.cover_safe_3_4)
  const [brightMacro, setBrightMacro] = useState(ch.bright_macro)
  const [brandOk, setBrandOk] = useState(ch.brand_guard)
  const [pinned, setPinned] = useState(ch.pinned_comment)
  const [busy, setBusy] = useState(false)

  const liveWarnings = checkBrandCompliance(`${title} ${caption} ${hashtags} ${hookText} ${body}`)

  const togglePlatform = (p: SocialPlatform) => {
    setPlatforms((prev) => (prev.includes(p) ? (prev.length > 1 ? prev.filter((x) => x !== p) : prev) : [...prev, p]))
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>{item ? "Script & Checklist Anti-Penalizzazione" : "Nuovo Contenuto Viral"}</DialogTitle>
          <DialogDescription>Progetta hook 0–3s, ritmo e verifica le regole IG/TikTok prima di pubblicare.</DialogDescription>
        </DialogHeader>
        <form
          className="space-y-3"
          onSubmit={async (e) => {
            e.preventDefault()
            setBusy(true)
            try {
              const supabase = createClient()
              const payload = {
                title: title.trim(),
                theme: theme.trim(),
                format,
                status,
                platforms,
                scheduled_for: scheduledFor || null,
                published_at: status === "published" && !item?.published_at ? new Date().toISOString() : item?.published_at ?? null,
                script_json: { hook_0_3s: hookText, body, shots, cta },
                checklist_json: { no_qr_tiktok: noQr, cover_safe_3_4: coverSafe, bright_macro: brightMacro, brand_guard: brandOk, pinned_comment: pinned },
                caption,
                hashtags,
              }
              let act: Awaited<ReturnType<typeof logActivity>> = null
              if (item) {
                const { error } = await supabase.from("ros_content_items").update(payload).eq("id", item.id)
                if (error) throw new Error(error.message)
                act = await logActivity({
                  entityType: "ros_content_items",
                  entityId: item.id,
                  action: "update",
                  summary: `Modificato contenuto: ${payload.title}`,
                  beforeData: { title: item.title, status: item.status, format: item.format, scheduled_for: item.scheduled_for },
                })
              } else {
                const { data, error } = await supabase.from("ros_content_items").insert(payload).select("id").single()
                if (error) throw new Error(error.message)
                if (data) {
                  act = await logActivity({
                    entityType: "ros_content_items",
                    entityId: data.id,
                    action: "create",
                    summary: `Nuovo contenuto: ${payload.title}`,
                  })
                }
              }
              onSaved("Contenuto salvato", act)
              onOpenChange(false)
            } catch (err) {
              toast.error(err instanceof Error ? err.message : "Errore salvataggio")
            } finally {
              setBusy(false)
            }
          }}
        >
          {liveWarnings.length > 0 && (
            <div className="flex items-start gap-2 rounded-xl border border-crimson/40 bg-crimson/10 p-3 text-xs text-crimson">
              <AlertTriangle className="mt-0.5 size-4 shrink-0" />
              <div>
                <p className="font-semibold">Brand Guard attivo</p>
                <p>{liveWarnings.join(" ")}</p>
              </div>
            </div>
          )}

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <Label>Titolo</Label>
              <Input required value={title} onChange={(e) => setTitle(e.target.value)} />
            </div>
            <div className="space-y-1">
              <Label>Tema</Label>
              <Input value={theme} onChange={(e) => setTheme(e.target.value)} />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div className="space-y-1">
              <Label>Formato</Label>
              <NativeSelect value={format} onChange={(e) => setFormat(e.target.value as ContentFormat)}>
                {Object.entries(FORMAT_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </NativeSelect>
            </div>
            <div className="space-y-1">
              <Label>Stato</Label>
              <NativeSelect value={status} onChange={(e) => setStatus(e.target.value as ContentStatus)}>
                {Object.entries(STATUS_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </NativeSelect>
            </div>
            <div className="space-y-1">
              <Label>Data prevista</Label>
              <Input type="date" value={scheduledFor} onChange={(e) => setScheduledFor(e.target.value)} />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label>Piattaforme</Label>
            <div className="flex flex-wrap gap-2">
              {PLATFORM_OPTIONS.map((p) => {
                const active = platforms.includes(p.id)
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => togglePlatform(p.id)}
                    className={`cursor-pointer rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                      active ? "border-gold/45 bg-gold/15 text-gold" : "border-border bg-secondary/50 text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {p.label}
                  </button>
                )
              })}
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Label>Hook 0–3 secondi</Label>
              {hooks.length > 0 && (
                <NativeSelect
                  value=""
                  onChange={(e) => {
                    if (e.target.value) setHookText(e.target.value)
                  }}
                  className="h-7 w-auto max-w-[240px] text-[11px]"
                >
                  <option value="">Inserisci hook salvato...</option>
                  {hooks.map((h) => (
                    <option key={h.id} value={h.text}>
                      {h.text.slice(0, 48)}
                    </option>
                  ))}
                </NativeSelect>
              )}
            </div>
            <Input value={hookText} onChange={(e) => setHookText(e.target.value)} placeholder="Apertura visiva o vocale..." />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <Label>Corpo / Storytelling</Label>
              <Textarea rows={3} value={body} onChange={(e) => setBody(e.target.value)} />
            </div>
            <div className="space-y-1">
              <Label>Inquadrature / Ritmo</Label>
              <Textarea rows={3} value={shots} onChange={(e) => setShots(e.target.value)} />
            </div>
          </div>

          <div className="space-y-1">
            <Label>CTA (Commenti / Salvataggi / DM)</Label>
            <Input value={cta} onChange={(e) => setCta(e.target.value)} />
          </div>

          <div className="space-y-1">
            <div className="flex items-center justify-between">
              <Label>Caption Social</Label>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-6 px-2 text-[11px] text-gold"
                onClick={() => {
                  const full = [caption.trim(), hashtags.trim()].filter(Boolean).join("\n\n")
                  if (!full) return toast.info("Scrivi prima una caption o hashtag.")
                  void navigator.clipboard.writeText(full)
                  toast.success("Caption + Hashtag copiati!")
                }}
              >
                <Copy className="size-3" /> Copia Caption + Hashtag
              </Button>
            </div>
            <Textarea rows={2} value={caption} onChange={(e) => setCaption(e.target.value)} />
          </div>

          <div className="space-y-1">
            <Label>Hashtag</Label>
            <Input value={hashtags} onChange={(e) => setHashtags(e.target.value)} placeholder="#retroavia #casio #casiomod ..." />
          </div>

          <div className="surface-inset grid gap-2 rounded-xl p-3 text-xs sm:grid-cols-2">
            <label className="flex items-center gap-2"><input type="checkbox" checked={noQr} onChange={(e) => setNoQr(e.target.checked)} className="accent-[#f2bc52]" /> Nessun QR visibile su TikTok</label>
            <label className="flex items-center gap-2"><input type="checkbox" checked={coverSafe} onChange={(e) => setCoverSafe(e.target.checked)} className="accent-[#f2bc52]" /> Cover safe-zone 3:4 IG</label>
            <label className="flex items-center gap-2"><input type="checkbox" checked={brightMacro} onChange={(e) => setBrightMacro(e.target.checked)} className="accent-[#f2bc52]" /> Clip luminose e nitide</label>
            <label className="flex items-center gap-2"><input type="checkbox" checked={brandOk} onChange={(e) => setBrandOk(e.target.checked)} className="accent-[#f2bc52]" /> Brand Guard verificato</label>
            <label className="flex items-center gap-2"><input type="checkbox" checked={pinned} onChange={(e) => setPinned(e.target.checked)} className="accent-[#f2bc52]" /> Commento pinnato pronto</label>
          </div>

          <DialogFooter>
            <Button type="button" variant="secondary" onClick={() => onOpenChange(false)}>
              Annulla
            </Button>
            <Button type="submit" variant="brand" disabled={busy}>
              {busy ? "Salvataggio..." : "Salva"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

export function MetricModal({ item, onClose, onSaved }: { item: RosContentItem; onClose: () => void; onSaved: () => void }) {
  const defaultPlatform = ((item.platforms?.[0] as SocialPlatform | undefined) ?? "instagram")
  const [platform, setPlatform] = useState<SocialPlatform>(defaultPlatform)
  const [snapshotLabel, setSnapshotLabel] = useState("48h")
  const [views, setViews] = useState("0")
  const [duration, setDuration] = useState("28")
  const [avgWatch, setAvgWatch] = useState("0")
  const [hookPct, setHookPct] = useState("0")
  const [likes, setLikes] = useState("0")
  const [comments, setComments] = useState("0")
  const [saves, setSaves] = useState("0")
  const [shares, setShares] = useState("0")
  const [dms, setDms] = useState("0")
  const [orders, setOrders] = useState("0")
  const [whatWorked, setWhatWorked] = useState("")
  const [whatToImprove, setWhatToImprove] = useState("")
  const [smartPaste, setSmartPaste] = useState("")
  const [busy, setBusy] = useState(false)

  const handleInstantParse = () => {
    if (!smartPaste.trim()) {
      toast.info("Incolla prima il testo copiato da Insights.")
      return
    }
    const { parsed, matchedFields } = parseRawInsightsText(smartPaste)
    if (matchedFields === 0) {
      toast.error("Nessun numero riconosciuto. Prova formato es. 'Views 1.450, Like 98, Save 24, Share 12'.")
      return
    }
    if (parsed.views > 0) setViews(String(parsed.views))
    if (parsed.duration_sec > 0) setDuration(String(parsed.duration_sec))
    if (parsed.avg_watch_sec > 0) setAvgWatch(String(parsed.avg_watch_sec))
    if (parsed.hook_3s_pct > 0) setHookPct(String(parsed.hook_3s_pct))
    if (parsed.likes > 0) setLikes(String(parsed.likes))
    if (parsed.comments > 0) setComments(String(parsed.comments))
    if (parsed.saves > 0) setSaves(String(parsed.saves))
    if (parsed.shares > 0) setShares(String(parsed.shares))
    if (parsed.dm_received > 0) setDms(String(parsed.dm_received))
    if (parsed.orders_generated > 0) setOrders(String(parsed.orders_generated))
    toast.success(`Estratti ${matchedFields} campi istantaneamente (0 chiamate API)!`)
  }

  const previewScore = computeViralScore({
    views: Number(views) || 0,
    duration_sec: Math.max(1, Number(duration) || 30),
    avg_watch_sec: Number(avgWatch) || 0,
    hook_3s_pct: Number(hookPct) || 0,
    likes: Number(likes) || 0,
    comments: Number(comments) || 0,
    saves: Number(saves) || 0,
    shares: Number(shares) || 0,
    dm_received: Number(dms) || 0,
    orders_generated: Number(orders) || 0,
  })

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Insights rapidi — {item.title}</DialogTitle>
          <DialogDescription>
            Viral Score stimato live: <strong className="text-gold">{previewScore}/100</strong>
          </DialogDescription>
        </DialogHeader>
        <form
          className="space-y-3"
          onSubmit={async (e) => {
            e.preventDefault()
            setBusy(true)
            try {
              const supabase = createClient()
              const { error } = await supabase.from("ros_content_metrics").insert({
                content_id: item.id,
                platform,
                snapshot_label: snapshotLabel,
                views: Math.max(0, Number(views) || 0),
                duration_sec: Math.max(1, Number(duration) || 30),
                avg_watch_sec: Math.max(0, Number(avgWatch) || 0),
                hook_3s_pct: Math.max(0, Math.min(100, Number(hookPct) || 0)),
                likes: Math.max(0, Number(likes) || 0),
                comments: Math.max(0, Number(comments) || 0),
                saves: Math.max(0, Number(saves) || 0),
                shares: Math.max(0, Number(shares) || 0),
                dm_received: Math.max(0, Number(dms) || 0),
                orders_generated: Math.max(0, Number(orders) || 0),
                viral_score: previewScore,
                what_worked: whatWorked.trim(),
                what_to_improve: whatToImprove.trim(),
              })
              if (error) throw new Error(error.message)
              toast.success(`Metriche salvate (Score ${previewScore}/100)!`)
              onSaved()
              onClose()
            } catch (err) {
              toast.error(err instanceof Error ? err.message : "Errore salvataggio metriche")
            } finally {
              setBusy(false)
            }
          }}
        >
          <details className="surface-inset rounded-xl p-3 text-xs">
            <summary className="flex cursor-pointer items-center gap-1.5 font-semibold text-gold">
              <Sparkles className="size-3.5" /> Incolla Smart da Insights (estrazione istantanea)
            </summary>
            <div className="mt-2 space-y-2">
              <Textarea
                rows={2}
                value={smartPaste}
                onChange={(e) => setSmartPaste(e.target.value)}
                placeholder="Es. Views 2.4k · Watch time 0:19 · Hook 68% · Like 140 · Save 38 · Share 22 · Commenti 11"
                className="font-mono text-[11px]"
              />
              <Button type="button" variant="secondary" size="sm" onClick={handleInstantParse}>
                <Sparkles className="size-3.5 text-gold" /> Estrai Numeri (0 API)
              </Button>
            </div>
          </details>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label>Piattaforma</Label>
              <NativeSelect value={platform} onChange={(e) => setPlatform(e.target.value as SocialPlatform)}>
                <option value="instagram">Instagram</option>
                <option value="tiktok">TikTok</option>
                <option value="youtube">YouTube Shorts</option>
                <option value="pinterest">Pinterest</option>
              </NativeSelect>
            </div>
            <div className="space-y-1">
              <Label>Momento lettura</Label>
              <NativeSelect value={snapshotLabel} onChange={(e) => setSnapshotLabel(e.target.value)}>
                <option value="24h">24 ore</option>
                <option value="48h">48 ore</option>
                <option value="7d">7 giorni</option>
                <option value="30d">30 giorni</option>
              </NativeSelect>
            </div>
          </div>
          <div className="grid grid-cols-3 gap-2">
            <div><Label>Views</Label><Input value={views} onChange={(e) => setViews(e.target.value)} inputMode="numeric" /></div>
            <div><Label>Durata (s)</Label><Input value={duration} onChange={(e) => setDuration(e.target.value)} inputMode="decimal" /></div>
            <div><Label>Watch medio (s)</Label><Input value={avgWatch} onChange={(e) => setAvgWatch(e.target.value)} inputMode="decimal" /></div>
            <div><Label>Hook 3s %</Label><Input value={hookPct} onChange={(e) => setHookPct(e.target.value)} inputMode="decimal" /></div>
            <div><Label>Like</Label><Input value={likes} onChange={(e) => setLikes(e.target.value)} inputMode="numeric" /></div>
            <div><Label>Commenti</Label><Input value={comments} onChange={(e) => setComments(e.target.value)} inputMode="numeric" /></div>
            <div><Label>Salvataggi</Label><Input value={saves} onChange={(e) => setSaves(e.target.value)} inputMode="numeric" /></div>
            <div><Label>Condivisioni</Label><Input value={shares} onChange={(e) => setShares(e.target.value)} inputMode="numeric" /></div>
            <div><Label>DM ricevuti</Label><Input value={dms} onChange={(e) => setDms(e.target.value)} inputMode="numeric" /></div>
          </div>
          <div className="space-y-1">
            <Label>Ordini generati</Label>
            <Input value={orders} onChange={(e) => setOrders(e.target.value)} inputMode="numeric" />
          </div>
          <div className="grid gap-2 sm:grid-cols-2">
            <div className="space-y-1">
              <Label>Cosa ha funzionato</Label>
              <Input value={whatWorked} onChange={(e) => setWhatWorked(e.target.value)} placeholder="Es. Macro luminosa + suono" />
            </div>
            <div className="space-y-1">
              <Label>Cosa migliorare</Label>
              <Input value={whatToImprove} onChange={(e) => setWhatToImprove(e.target.value)} placeholder="Es. Tagliare intro di 1s" />
            </div>
          </div>
          <DialogFooter>
            <Button type="button" variant="secondary" onClick={onClose}>
              Annulla
            </Button>
            <Button type="submit" variant="brand" disabled={busy}>
              {busy ? "Salvataggio..." : "Salva Insights"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

export function HookModal({
  open,
  onOpenChange,
  hook,
  onSaved,
}: {
  open: boolean
  onOpenChange: (o: boolean) => void
  hook: RosHook | null
  onSaved: (msg: string, act: Awaited<ReturnType<typeof logActivity>>) => void
}) {
  const [text, setText] = useState(hook?.text ?? "")
  const [category, setCategory] = useState<HookCategory>((hook?.category as HookCategory) ?? "visual")
  const [notes, setNotes] = useState(hook?.notes ?? "")
  const [busy, setBusy] = useState(false)

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{hook ? "Modifica Hook (0–3s)" : "Nuovo Hook Vincente (0–3s)"}</DialogTitle>
        </DialogHeader>
        <form
          className="space-y-3"
          onSubmit={async (e) => {
            e.preventDefault()
            setBusy(true)
            try {
              const supabase = createClient()
              const payload = { text: text.trim(), category, notes: notes.trim() }
              let act: Awaited<ReturnType<typeof logActivity>> = null
              if (hook) {
                const { error } = await supabase.from("ros_hooks").update(payload).eq("id", hook.id)
                if (error) throw new Error(error.message)
                act = await logActivity({
                  entityType: "ros_hooks",
                  entityId: hook.id,
                  action: "update",
                  summary: `Modificato hook: ${payload.text.slice(0, 45)}`,
                  beforeData: { text: hook.text, category: hook.category, notes: hook.notes },
                })
              } else {
                const { data, error } = await supabase.from("ros_hooks").insert(payload).select("id").single()
                if (error) throw new Error(error.message)
                if (data) {
                  act = await logActivity({
                    entityType: "ros_hooks",
                    entityId: data.id,
                    action: "create",
                    summary: `Nuovo hook: ${payload.text.slice(0, 45)}`,
                  })
                }
              }
              onSaved(hook ? "Hook aggiornato" : "Hook salvato", act)
              onOpenChange(false)
            } catch (err) {
              toast.error(err instanceof Error ? err.message : "Errore")
            } finally {
              setBusy(false)
            }
          }}
        >
          <div className="space-y-1">
            <Label>Testo</Label>
            <Input required value={text} onChange={(e) => setText(e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label>Categoria</Label>
            <NativeSelect value={category} onChange={(e) => setCategory(e.target.value as HookCategory)}>
              {Object.entries(HOOK_CATEGORY_LABELS).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </NativeSelect>
          </div>
          <div className="space-y-1">
            <Label>Note</Label>
            <Textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
          </div>
          <DialogFooter>
            <Button type="button" variant="secondary" onClick={() => onOpenChange(false)}>
              Annulla
            </Button>
            <Button type="submit" variant="brand" disabled={busy}>
              {busy ? "Salvataggio..." : "Salva"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
