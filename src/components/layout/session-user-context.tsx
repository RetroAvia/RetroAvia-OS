"use client"

import { createContext, useContext } from "react"

export interface SessionUser {
  id: string
  email: string
}

const SessionUserContext = createContext<SessionUser | null>(null)

export function SessionUserProvider({ user, children }: { user: SessionUser; children: React.ReactNode }) {
  return <SessionUserContext.Provider value={user}>{children}</SessionUserContext.Provider>
}

export function useSessionUser(): SessionUser {
  const ctx = useContext(SessionUserContext)
  if (!ctx) throw new Error("useSessionUser usato fuori da SessionUserProvider")
  return ctx
}
