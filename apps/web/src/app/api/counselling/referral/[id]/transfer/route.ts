import { NextRequest, NextResponse } from 'next/server';
import { IndianPhoneNumberSchema } from '@vent/validation';
import { authenticateRequest, handleAuthError } from '@/features/auth/auth-guard';
import { getSupabaseAdmin } from '@/lib/supabase-server';

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await authenticateRequest(req);
    const { id } = await params;
    const adminClient = getSupabaseAdmin();

    const { data: referral, error: refErr } = await adminClient
      .from('counselling_referrals' as any)
      .select('*')
      .eq('id', id)
      .maybeSingle();

    if (refErr || !referral) {
      return NextResponse.json({ error: 'Referral not found' }, { status: 404 });
    }

    // Ownership: only the referred user may transfer their own referral.
    // UUID secrecy is not authorization; a different ordinary user learns
    // nothing and changes nothing.
    if ((referral as any).user_id !== session.userId) {
      return NextResponse.json({ error: 'Forbidden: Only the referred user can transfer this referral' }, { status: 403 });
    }

    // Transition to transferred: exactly one row must move from accepted.
    // A replay on an already-transferred row returns the persisted truth, so
    // it runs before the consent gate (a transferred row is no longer in
    // 'accepted' state). Terminal non-transfer states (declined, or consent
    // withdrawn) cannot transfer: report honestly instead of a consent error.
    if ((referral as any).state === 'transferred') {
      return NextResponse.json({
        referralId: id,
        state: 'transferred',
        transferredAt: (referral as any).transferred_at,
        partnerPayload: {
          category: (referral as any).category,
          consentedContact: (referral as any).consented_contact,
          languagePreference: (referral as any).sessions?.language || 'English',
        },
        idempotentReplay: true,
        message: 'Referral was already transferred.',
      }, { status: 200 });
    }

    // STRICT PRIVACY INVARIANT: Partner transfer requires explicit user consent!
    if (!(referral as any).user_consented || (referral as any).state !== 'accepted') {
      return NextResponse.json({
        error: 'Strict Privacy Invariant: User consent required before partner transfer.',
        code: 'USER_CONSENT_REQUIRED',
      }, { status: 400 });
    }

    const now = new Date().toISOString();

    // Optional body: the owner may set/update the contact at transfer time.
    // Validated as the existing supported contact shape (+91 E.164, <=20
    // chars): no new sensitive field, no empty/structured/oversized values.
    const json = await req.json().catch(() => ({}));
    let consentedContact = (referral as any).consented_contact as string | null;
    if (typeof json?.consentedContact !== 'undefined') {
      const parsed = IndianPhoneNumberSchema.safeParse(json.consentedContact);
      if (!parsed.success) {
        return NextResponse.json(
          { error: 'Invalid consented contact: must be a valid Indian mobile number in E.164 format', code: 'INVALID_CONSENTED_CONTACT' },
          { status: 400 }
        );
      }
      consentedContact = parsed.data;
    }
    if (!consentedContact) {
      return NextResponse.json(
        { error: 'Strict Privacy Invariant: a consented contact is required before partner transfer.', code: 'USER_CONSENT_REQUIRED' },
        { status: 400 }
      );
    }

    // Terminal rows that will never transfer report honestly.
    const { data: transferred, error: updErr } = await (adminClient.from('counselling_referrals' as any) as any)
      .update({
        state: 'transferred',
        consented_contact: consentedContact,
        transferred_at: now,
        updated_at: now,
      })
      .eq('id', id)
      .eq('user_id', session.userId)
      .eq('state', 'accepted')
      .select()
      .maybeSingle();

    if (updErr || !transferred) {
      return NextResponse.json({ error: updErr?.message || 'Referral could not be transferred from its current state', code: 'TRANSFER_FAILED' }, { status: 409 });
    }

    // Audit log: a failed write must not report success.
    const { error: auditErr } = await (adminClient.from('audit_events') as any).insert({
      actor_id: session.userId,
      actor_role: session.role,
      action: 'counselling_referral_transferred',
      entity_type: 'counselling_referral',
      entity_id: id,
      metadata: { partnerId: (referral as any).partner_id, category: (referral as any).category },
      created_at: now,
    });
    if (auditErr) {
      return NextResponse.json({
        referralId: id,
        state: 'transferred',
        transferredAt: now,
        auditPersisted: false,
        code: 'AUDIT_WRITE_FAILED',
        error: 'Referral transferred but the audit write failed; operator review required.',
      }, { status: 500 });
    }

    // MINIMAL NECESSARY PAYLOAD: No session notes, no transcripts, only consented contact and category
    return NextResponse.json({
      referralId: id,
      state: (transferred as any).state,
      transferredAt: (transferred as any).transferred_at,
      partnerPayload: {
        category: (transferred as any).category,
        consentedContact: (transferred as any).consented_contact,
        languagePreference: (referral as any).sessions?.language || 'English',
      },
      message: 'Referral transferred to partner with user consent.',
    }, { status: 200 });
  } catch (err: any) {
    if (err.name === 'AuthError') {
      return handleAuthError(err);
    }
    return NextResponse.json({ error: err.message || 'Transfer failed' }, { status: 500 });
  }
}
