import { NextRequest } from 'next/server';
import { handleCreatePaymentOrderPost } from '../../../../features/payments/payment-handlers';

export async function POST(req: NextRequest) {
  return handleCreatePaymentOrderPost(req);
}
