import { NextResponse, type NextRequest } from "next/server"
import { api, FrappeError } from "@/lib/frappe/client"
import { FRAPPE_PUBLIC_URL } from "@/lib/frappe/config"

/**
 * Open Desk already signed in, by way of a one-time key that lasts a minute.
 * Only System Managers and holders of the "Full System User" role may; anyone else who follows an
 * old link or types the address lands on the portal's "not part of your role" page.
 */
export async function GET(request: NextRequest) {
  const to = request.nextUrl.searchParams.get("to") ?? undefined
  try {
    const { key } = await api<{ key: string }>("desk_link", { body: { to } })
    const target = new URL(`${FRAPPE_PUBLIC_URL}/api/method/quality_care.api.v1.open_desk`)
    target.searchParams.set("key", key)
    return NextResponse.redirect(target)
  } catch (error) {
    if (error instanceof FrappeError && error.status === 403) return NextResponse.redirect(new URL("/no-access", request.url))
    throw error
  }
}
