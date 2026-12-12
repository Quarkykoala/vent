import { NextRequest } from 'next/server';
import { handleRazorpayWebhookPost } from '../../../../features/payments/payment-handlers';

export async function POST(req: NextRequest) {
  return handleRazorpayWebhookPost(req);
}
