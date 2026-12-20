"use client"

import { BookOpen, Scale, Search } from "lucide-react"
import { useMemo, useState } from "react"

import { Badge } from "@/components/ui/badge"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { GLOSSARY_LIST } from "@/config/glossary"

export function GlossaryDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const [search, setSearch] = useState("")

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return GLOSSARY_LIST
    return GLOSSARY_LIST.filter(
      (g) => g.title.toLowerCase().includes(q) || g.text.toLowerCase().includes(q) || g.category.toLowerCase().includes(q),
    )
  }, [search])

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <BookOpen className="size-4 text-gold" /> Guida Semplice & Regole Zero P.IVA
          </DialogTitle>
          <DialogDescription>
            Tutto spiegato in italiano semplice, senza parole complicate. Questa guida è informativa e non sostituisce il parere di un commercialista.
          </DialogDescription>
        </DialogHeader>

        <Tabs defaultValue="vocab">
          <TabsList>
            <TabsTrigger value="vocab">
              <BookOpen className="size-3.5" /> Vocabolario Facile
            </TabsTrigger>
            <TabsTrigger value="legal">
              <Scale className="size-3.5" /> Come restare in regola (Zero P.IVA)
            </TabsTrigger>
          </TabsList>

          <TabsContent value="vocab" className="space-y-3">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-2.5 size-4 text-muted-foreground" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cerca una parola (es. DAC7, hook, materiali, salvadanai)..."
                className="pl-9"
              />
            </div>
            <div className="max-h-[52dvh] space-y-2.5 overflow-y-auto pr-1">
              {filtered.map((item) => (
                <div key={item.key} className="surface-inset rounded-xl p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-sm font-semibold">{item.title}</p>
                    <Badge variant="outline">{item.category}</Badge>
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{item.text}</p>
                </div>
              ))}
            </div>
          </TabsContent>

          <TabsContent value="legal" className="max-h-[56dvh] space-y-3 overflow-y-auto pr-1 text-xs leading-relaxed">
            <div className="surface-inset space-y-1.5 rounded-xl border-gold/30 p-3.5">
              <p className="text-sm font-semibold text-gold">1. Sito pubblico = solo portfolio hobbistico</p>
              <p className="text-muted-foreground">
                Su <strong>retroavia.github.io/RetroAvia/</strong> non ci sono prezzi fissi, né carrello, né scritte da negozio online. Resta un archivio creativo gratuito con sandbox interattiva e link ai tuoi profili ufficiali.
              </p>
            </div>
            <div className="surface-inset space-y-1.5 rounded-xl p-3.5">
              <p className="text-sm font-semibold">2. Niente pubblicità a pagamento né organizzazione da impresa</p>
              <p className="text-muted-foreground">
                Per la legge italiana (art. 2082 c.c.) conta soprattutto l&apos;abitualità e l&apos;organizzazione: niente Meta/Google Ads a pagamento, niente promesse di disponibilità illimitata continua. Crescita solo organica (Reel, caroselli, passaparola) e pezzi singoli/collezionistici.
              </p>
            </div>
            <div className="surface-inset space-y-1.5 rounded-xl p-3.5">
              <p className="text-sm font-semibold">3. Controlla sempre le soglie DAC7 e la soglia annua (5.000 €)</p>
              <p className="text-muted-foreground">
                Le piattaforme come eBay e Wallapop comunicano al fisco chi supera in un anno solare <strong>30 cessioni</strong> oppure <strong>2.000 €</strong> su quella singola piattaforma (regola UE DAC7). Dentro <strong>Soldi &amp; Zero P.IVA</strong> e in Dashboard trovi le barre automatiche per tenere tutto sotto controllo.
              </p>
            </div>
            <div className="surface-inset space-y-1.5 rounded-xl p-3.5">
              <p className="text-sm font-semibold">4. Usa la Ricevuta di Cessione Occasionale (mai &ldquo;fattura&rdquo;)</p>
              <p className="text-muted-foreground">
                Senza Partita IVA non si emettono fatture e non si applica IVA. Da ogni ordine puoi copiare con 1 clic la <strong>Ricevuta di Cessione Occasionale tra Privati</strong> (art. 5 D.P.R. 633/1972) da conservare insieme alle ricevute degli acquisti dei materiali.
              </p>
            </div>
            <div className="surface-inset space-y-1.5 rounded-xl border-crimson/30 p-3.5">
              <p className="text-sm font-semibold text-crimson">5. Se l&apos;attività cresce stabilmente</p>
              <p className="text-muted-foreground">
                Quando le richieste diventano costanti e regolari mese dopo mese (anche sotto i 5.000 €), il passo corretto e sereno è confrontarsi con un commercialista (es. valutazione Regime Forfettario). Questa app ti avvisa molto prima che succeda.
              </p>
            </div>
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  )
}
