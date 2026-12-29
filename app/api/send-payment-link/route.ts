import { NextResponse } from 'next/server';

export async function POST() {
  return NextResponse.json(
    { error: 'Payment-link email is unavailable until a verified payment provider and email configuration are set up.' },
    { status: 503 }
  );
}
