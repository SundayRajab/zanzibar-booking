import { NextResponse } from 'next/server'

export async function POST() {
  return NextResponse.json(
    { error: 'Payment webhooks are unavailable until a provider and verified webhook configuration are set up.' },
    { status: 503 }
  )
}
