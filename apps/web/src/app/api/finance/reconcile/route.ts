import { NextRequest, NextResponse } from 'next/server';
import { generateReconciliationReport } from '@vent/domain';
import { requireFinanceAuth } from '@/lib/auth/finance-guard';

export async function GET(req: NextRequest) {
  const auth = await requireFinanceAuth(req, 'canApprovePayouts');
  if (!auth.ok) {
    return auth.response;
  }

  const report = generateReconciliationReport(
    [
      { providerPaymentId: 'pay_001', amountPaise: 19900n, status: 'captured' },
      { providerPaymentId: 'pay_002', amountPaise: 19900n, status: 'captured' },
    ],
    [
      { providerPaymentId: 'pay_001', amountPaise: 19900n, status: 'captured' },
      { providerPaymentId: 'pay_002', amountPaise: 19900n, status: 'captured' },
    ]
  );

  return NextResponse.json(report);
}
