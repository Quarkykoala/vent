import { NextRequest, NextResponse } from 'next/server';
import { emitFinanceAuditLog, requireFinanceAuth } from '@/lib/auth/finance-guard';

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireFinanceAuth(req, 'canApprovePayouts');
  if (!auth.ok) {
    return auth.response;
  }

  try {
    const { id } = await params;
    const batchId = id?.trim();
    if (!batchId) {
      return NextResponse.json({ error: 'Payout batch ID is required' }, { status: 400 });
    }

    // INVARIANT: Always derive financeReviewerId from verified server-side session, never request body.
    const financeReviewerId = auth.actor.userId;

    emitFinanceAuditLog({
      actor_id: auth.actor.userId,
      role: auth.actor.role,
      action: 'payout_batch_approved',
      resource_id: batchId,
    });

    return NextResponse.json({
      batchId,
      approvedByFinance: true,
      financeReviewerId,
      approvedAt: new Date().toISOString(),
      message: 'Payout batch approved by finance lead. Ready for execution.',
    });
  } catch {
    return NextResponse.json({ error: 'Approval failed' }, { status: 500 });
  }
}
