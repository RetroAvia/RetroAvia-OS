import {
  Activity,
  Bot,
  Boxes,
  Clapperboard,
  KanbanSquare,
  LayoutDashboard,
  type LucideIcon,
  Rocket,
  Settings,
  Store,
  Trash2,
  Truck,
  Wallet,
} from "lucide-react"

export interface NavItem {
  href: string
  label: string
  shortLabel: string
  description: string
  icon: LucideIcon
}

export interface NavGroup {
  label: string
  items: NavItem[]
}

export const NAV_GROUPS: NavGroup[] = [
  {
    label: "Oggi",
    items: [
      {
        href: "/dashboard",
        label: "Cosa Fare Oggi",
        shortLabel: "Oggi",
        description: "Le priorità di oggi spiegate in 5 secondi",
        icon: LayoutDashboard,
      },
      {
        href: "/site-pulse",
        label: "Andamento Sito",
        shortLabel: "Sito",
        description: "Visite, sondaggio attivo, sfida e Banco Live",
        icon: Activity,
      },
    ],
  },
  {
    label: "Video & IA",
    items: [
      {
        href: "/viral",
        label: "Idee & Video",
        shortLabel: "Video",
        description: "Idee, copioni, calendario e punteggio risultati",
        icon: Clapperboard,
      },
      {
        href: "/ai-studio",
        label: "Aiuto IA (Gemini)",
        shortLabel: "IA",
        description: "Prompt pronti per Gemini Pro e aiuto veloce",
        icon: Bot,
      },
    ],
  },
  {
    label: "Ordini & Pezzi",
    items: [
      {
        href: "/orders",
        label: "Ordini in Corso",
        shortLabel: "Ordini",
        description: "Stato di ogni ordine, ricevute private e scarico pezzi",
        icon: KanbanSquare,
      },
      {
        href: "/shipments",
        label: "Pacchi & Corrieri",
        shortLabel: "Pacchi",
        description: "Tracking clienti in uscita e materiali in arrivo",
        icon: Truck,
      },
      {
        href: "/inventory",
        label: "Magazzino & Costi",
        shortLabel: "Pezzi",
        description: "Scorte, lista materiali, guadagni e riordini",
        icon: Boxes,
      },
    ],
  },
  {
    label: "Soldi & Contatti",
    items: [
      {
        href: "/finance",
        label: "Soldi & Zero P.IVA",
        shortLabel: "Soldi",
        description: "Cassa, 3 salvadanai, soglie DAC7 e anno solare",
        icon: Wallet,
      },
      {
        href: "/channels",
        label: "Canali & Rubrica",
        shortLabel: "Contatti",
        description: "Marketplace, risposte pronte e clienti",
        icon: Store,
      },
    ],
  },
]

export const SYSTEM_ITEMS: NavItem[] = [
  {
    href: "/trash",
    label: "Cestino & Storico",
    shortLabel: "Cestino",
    description: "Recupera cose eliminate o annulla modifiche",
    icon: Trash2,
  },
  {
    href: "/onboarding",
    label: "Configurazione Iniziale",
    shortLabel: "Setup",
    description: "Carica catalogo, scorte attuali e CSV in 3 minuti",
    icon: Rocket,
  },
  {
    href: "/settings",
    label: "Impostazioni & Backup",
    shortLabel: "Opzioni",
    description: "Obiettivi, stampa 3D, soglie Zero P.IVA e salvataggi",
    icon: Settings,
  },
]

export const ALL_NAV_ITEMS: NavItem[] = [...NAV_GROUPS.flatMap((g) => g.items), ...SYSTEM_ITEMS]

export const MOBILE_PRIMARY_NAV: NavItem[] = [
  NAV_GROUPS[0].items[0],
  NAV_GROUPS[1].items[0],
  NAV_GROUPS[2].items[0],
  NAV_GROUPS[2].items[2],
  NAV_GROUPS[3].items[0],
]

export function isActivePath(pathname: string, href: string): boolean {
  if (href === "/dashboard") return pathname === "/" || pathname === "/dashboard"
  return pathname === href || pathname.startsWith(`${href}/`)
}
