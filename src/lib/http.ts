import { NextResponse } from 'next/server'

export class HttpError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

export function ok(data: unknown, init?: ResponseInit) {
  return NextResponse.json(data, init)
}

export function fail(err: unknown) {
  if (err instanceof HttpError) {
    return NextResponse.json({ error: err.message }, { status: err.status })
  }
  console.error('[dawr]', err)
  const message = err instanceof Error ? err.message : 'unexpected error'
  return NextResponse.json({ error: message }, { status: 500 })
}

export function num(value: string | null | undefined, fallback = 0) {
  const n = Number(value)
  return Number.isFinite(n) ? n : fallback
}
