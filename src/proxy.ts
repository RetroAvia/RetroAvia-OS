/** Next.js 16+: proxy.ts sostituisce middleware.ts. */
import type { NextRequest } from "next/server"

import { updateSession } from "@/lib/supabase/session"

export default async function proxy(request: NextRequest) {
  return updateSession(request)
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|icon.svg|apple-icon.png|manifest.webmanifest|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
}
