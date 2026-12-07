// Public PortOne identifiers the browser needs to open the payment window.
// The store id and channel key are not secrets (the API secret never leaves
// the server).
import { NextResponse } from 'next/server';

export async function GET() {
  const storeId = process.env.PORTONE_STORE_ID;
  const channelKey = process.env.PORTONE_CHANNEL_KEY;
  if (!storeId || !channelKey) {
    return NextResponse.json({ error: 'payment_not_configured' }, { status: 503 });
  }
  return NextResponse.json({ storeId, channelKey });
}
