import QRCode from 'qrcode'
import { fail, ok } from '@/lib/http'

export const runtime = 'nodejs'

export async function GET(req: Request) {
  try {
    const url = new URL(req.url)
    const text = url.searchParams.get('text') ?? ''
    if (!text) return ok({ error: 'text required' }, { status: 400 })
    const svg = await QRCode.toString(text, {
      type: 'svg',
      margin: 1,
      width: 320,
      color: { dark: '#06080f', light: '#ffffff' }
    })
    return new Response(svg, {
      headers: { 'content-type': 'image/svg+xml', 'cache-control': 'public, max-age=86400' }
    })
  } catch (err) {
    return fail(err)
  }
}
