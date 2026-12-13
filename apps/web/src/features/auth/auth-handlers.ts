import { NextRequest, NextResponse } from 'next/server';
import { SendOtpSchema, VerifyOtpSchema } from '@vent/validation';
import {
  AuthConfigurationError,
  AuthVerificationError,
  authService as defaultAuthService,
  type IAuthService,
} from './auth-service';

export interface AuthHandlerDeps {
  authService?: IAuthService;
}

export async function handleSendOtpPost(
  req: NextRequest,
  deps: AuthHandlerDeps = {}
): Promise<NextResponse> {
  const service = deps.authService ?? defaultAuthService;

  let json: unknown;
  try {
    json = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload' }, { status: 400 });
  }

  const parsed = SendOtpSchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: 'Invalid phone number format. Must be Indian E.164 (+91...).',
        details: parsed.error.format(),
      },
      { status: 400 }
    );
  }

  try {
    const result = await service.sendOtp(parsed.data.phone);
    return NextResponse.json(result, { status: 200 });
  } catch (err: unknown) {
    if (err instanceof AuthConfigurationError) {
      return NextResponse.json(
        { error: 'Authentication service unavailable' },
        { status: 500 }
      );
    }

    return NextResponse.json(
      { error: 'Failed to send OTP' },
      { status: 500 }
    );
  }
}

export async function handleVerifyOtpPost(
  req: NextRequest,
  deps: AuthHandlerDeps = {}
): Promise<NextResponse> {
  const service = deps.authService ?? defaultAuthService;

  let json: unknown;
  try {
    json = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload' }, { status: 400 });
  }

  const parsed = VerifyOtpSchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Invalid verification payload', details: parsed.error.format() },
      { status: 400 }
    );
  }

  const ageConfirmed =
    typeof json === 'object' &&
    json !== null &&
    (json as Record<string, unknown>).ageConfirmed === true;

  if (!ageConfirmed) {
    return NextResponse.json(
      { error: '18+ age verification required' },
      { status: 400 }
    );
  }

  try {
    const result = await service.verifyOtp({
      phone: parsed.data.phone,
      code: parsed.data.code,
      ageConfirmed: true,
    });

    return NextResponse.json(result, { status: 200 });
  } catch (err: unknown) {
    if (err instanceof AuthConfigurationError) {
      return NextResponse.json(
        { error: 'Authentication service unavailable' },
        { status: 500 }
      );
    }

    if (err instanceof AuthVerificationError) {
      return NextResponse.json({ error: err.message }, { status: 401 });
    }

    return NextResponse.json(
      { error: 'OTP verification failed' },
      { status: 401 }
    );
  }
}

export async function handleGetAuthMe(
  req: NextRequest,
  deps: AuthHandlerDeps = {}
): Promise<NextResponse> {
  const service = deps.authService ?? defaultAuthService;

  const authHeader = req.headers.get('authorization');
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const session = await service.getSession(token);
  if (!session) {
    return NextResponse.json(
      { error: 'Invalid or expired session' },
      { status: 401 }
    );
  }

  // PRIVACY INVARIANT: Return pseudonymous handle, never phone or email!
  return NextResponse.json({
    userId: session.userId,
    handle: session.handle,
    role: session.role,
    mfaVerified: session.mfaVerified,
  });
}
