import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { NextRequest } from 'next/server';
import type { TypedSupabaseClient } from '@vent/db';
import { UserRole } from '@vent/domain';
import {
  AuthConfigurationError,
  AuthVerificationError,
  SupabaseAuthService,
  authService,
} from '../src/features/auth/auth-service';
import {
  handleGetAuthMe,
  handleSendOtpPost,
  handleVerifyOtpPost,
} from '../src/features/auth/auth-handlers';
import { GET as authMeRouteGET } from '../src/app/api/auth/me/route';
import { POST as otpSendRoutePOST } from '../src/app/api/auth/otp/send/route';
import { POST as otpVerifyRoutePOST } from '../src/app/api/auth/otp/verify/route';
import { MockAuthService } from './helpers/mock-auth-service';

function makeJsonRequest(
  url: string,
  body: unknown,
  headers: Record<string, string> = {}
): NextRequest {
  return new NextRequest(url, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      ...headers,
    },
    body: JSON.stringify(body),
  });
}

describe('Phase 1 — Auth Integration & Privacy Guarantees', () => {
  const originalSupabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const originalAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const originalServiceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  beforeEach(() => {
    delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    delete process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    delete process.env.SUPABASE_SERVICE_ROLE_KEY;
  });

  afterEach(() => {
    if (originalSupabaseUrl === undefined) {
      delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    } else {
      process.env.NEXT_PUBLIC_SUPABASE_URL = originalSupabaseUrl;
    }
    if (originalAnonKey === undefined) {
      delete process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    } else {
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = originalAnonKey;
    }
    if (originalServiceRoleKey === undefined) {
      delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    } else {
      process.env.SUPABASE_SERVICE_ROLE_KEY = originalServiceRoleKey;
    }
  });

  it('exports SupabaseAuthService as the default runtime authService', () => {
    expect(authService).toBeInstanceOf(SupabaseAuthService);
    expect(authService).not.toBeInstanceOf(MockAuthService);
  });

  it('allows user to sign in with injected MockAuthService and receives pseudonymous handle', async () => {
    const service = new MockAuthService();
    const phone = '+919876543210';

    const sendRes = await handleSendOtpPost(
      makeJsonRequest('http://localhost/api/auth/otp/send', { phone }),
      { authService: service }
    );
    expect(sendRes.status).toBe(200);
    const sendBody = (await sendRes.json()) as { success: boolean };
    expect(sendBody.success).toBe(true);

    const verifyRes = await handleVerifyOtpPost(
      makeJsonRequest('http://localhost/api/auth/otp/verify', {
        phone,
        code: '123456',
        ageConfirmed: true,
      }),
      { authService: service }
    );
    expect(verifyRes.status).toBe(200);
    const verifyBody = (await verifyRes.json()) as {
      session: {
        userId: string;
        handle: string;
        token: string;
        role: string;
        mfaVerified: boolean;
      };
    };

    expect(verifyBody.session).toBeDefined();
    expect(verifyBody.session.userId).toBeDefined();
    expect(verifyBody.session.handle).toMatch(/^[A-Z][a-z]+[A-Z][a-z]+\d{3}$/);
    expect(verifyBody.session.token).toBeDefined();

    // Verify handle contains NO phone number or sensitive email
    expect(verifyBody.session.handle).not.toContain('9876543210');
    expect(verifyBody.session.handle).not.toContain('@');

    const meRes = await handleGetAuthMe(
      new NextRequest('http://localhost/api/auth/me', {
        headers: {
          authorization: `Bearer ${verifyBody.session.token}`,
        },
      }),
      { authService: service }
    );
    expect(meRes.status).toBe(200);
    const meBody = (await meRes.json()) as Record<string, unknown>;
    expect(meBody).toEqual({
      userId: verifyBody.session.userId,
      handle: verifyBody.session.handle,
      role: UserRole.USER,
      mfaVerified: false,
    });
    expect(meBody).not.toHaveProperty('phone');
    expect(meBody).not.toHaveProperty('email');
  });

  it('rejects OTP verification when age confirmation is not provided', async () => {
    const service = new MockAuthService();
    const phone = '+919876543210';
    await service.sendOtp(phone);

    await expect(
      service.verifyOtp({
        phone,
        code: '123456',
        ageConfirmed: false,
      })
    ).rejects.toThrow(/Age confirmation required/);
  });

  describe('SupabaseAuthService fail-closed and Supabase-backed behavior', () => {
    it('fails closed when Supabase environment variables are missing', async () => {
      const service = new SupabaseAuthService();

      await expect(service.sendOtp('+919000000001')).rejects.toBeInstanceOf(
        AuthConfigurationError
      );

      await expect(
        service.verifyOtp({
          phone: '+919000000001',
          code: '123456',
          ageConfirmed: true,
        })
      ).rejects.toBeInstanceOf(AuthConfigurationError);

      await expect(
        service.getSession('mock_jwt_usr_000001')
      ).resolves.toBeNull();
    });

    it('rejects static OTP 123456 and forged mock_jwt_* tokens on default production routes', async () => {
      const sendRes = await otpSendRoutePOST(
        makeJsonRequest('http://localhost/api/auth/otp/send', {
          phone: '+919000000001',
        })
      );
      expect(sendRes.status).toBe(500);

      const verifyRes = await otpVerifyRoutePOST(
        makeJsonRequest('http://localhost/api/auth/otp/verify', {
          phone: '+919000000001',
          code: '123456',
          ageConfirmed: true,
        })
      );
      expect(verifyRes.status).toBe(500);
      const verifyBody = (await verifyRes.json()) as Record<string, unknown>;
      expect(verifyBody).not.toHaveProperty('session');

      const meRes = await authMeRouteGET(
        new NextRequest('http://localhost/api/auth/me', {
          headers: {
            authorization: 'Bearer mock_jwt_usr_000001',
          },
        })
      );
      expect(meRes.status).toBe(401);
    });

    it('sends OTP, verifies OTP via Supabase Auth, provisions pseudonymous user, and validates bearer tokens via auth.getUser', async () => {
      const signInWithOtp = vi.fn(async () => ({ data: {}, error: null }));
      const verifyOtp = vi.fn(async ({ token }: { token: string }) => {
        if (token !== '654321') {
          return {
            data: { user: null, session: null },
            error: { message: 'Token has expired or is invalid' },
          };
        }
        return {
          data: {
            user: {
              id: 'auth-uuid-123',
              phone: '+919000000001',
              email: 'hidden@example.com',
              app_metadata: {
                role: UserRole.CLINICAL_SUPERVISOR,
                mfa_verified: true,
              },
            },
            session: {
              access_token: 'real.supabase.jwt',
            },
          },
          error: null,
        };
      });

      const getUser = vi.fn(async (token: string) => {
        if (token !== 'real.supabase.jwt') {
          return { data: { user: null }, error: { message: 'Invalid JWT' } };
        }
        return {
          data: {
            user: {
              id: 'auth-uuid-123',
              phone: '+919000000001',
              email: 'hidden@example.com',
              app_metadata: {
                role: UserRole.CLINICAL_SUPERVISOR,
                mfa_verified: true,
              },
            },
          },
          error: null,
        };
      });

      let storedUser: {
        id: string;
        auth_user_id: string;
        handle: string;
        age_verified_at: string;
        status: 'active';
        created_at: string;
      } | null = null;

      const fakeAnonClient = {
        auth: {
          signInWithOtp,
          verifyOtp,
        },
      } as unknown as TypedSupabaseClient;

      const fakeAdminClient = {
        auth: {
          getUser,
        },
        from: (table: string) => {
          expect(table).toBe('users');
          return {
            select: () => ({
              eq: (_col: string, val: string) => ({
                maybeSingle: async () => ({
                  data:
                    storedUser && storedUser.auth_user_id === val
                      ? storedUser
                      : null,
                  error: null,
                }),
              }),
            }),
            insert: (payload: {
              auth_user_id: string;
              handle: string;
              age_verified_at: string;
            }) => ({
              select: () => ({
                single: async () => {
                  storedUser = {
                    id: 'usr-uuid-001',
                    auth_user_id: payload.auth_user_id,
                    handle: payload.handle,
                    age_verified_at: payload.age_verified_at,
                    status: 'active',
                    created_at: new Date().toISOString(),
                  };
                  return { data: storedUser, error: null };
                },
              }),
            }),
          };
        },
      } as unknown as TypedSupabaseClient;

      const service = new SupabaseAuthService({
        createAnonClient: () => fakeAnonClient,
        createAdminClient: () => fakeAdminClient,
      });

      const sendResult = await service.sendOtp('+919000000001');
      expect(sendResult).toEqual({
        success: true,
        message: 'OTP sent successfully',
      });
      expect(signInWithOtp).toHaveBeenCalledWith({ phone: '+919000000001' });

      await expect(
        service.verifyOtp({
          phone: '+919000000001',
          code: '123456',
          ageConfirmed: true,
        })
      ).rejects.toBeInstanceOf(AuthVerificationError);

      const { session } = await service.verifyOtp({
        phone: '+919000000001',
        code: '654321',
        ageConfirmed: true,
      });
      expect(session.userId).toBe('usr-uuid-001');
      expect(session.authUserId).toBe('auth-uuid-123');
      expect(session.token).toBe('real.supabase.jwt');
      expect(session.role).toBe(UserRole.CLINICAL_SUPERVISOR);
      expect(session.mfaVerified).toBe(true);
      expect(session.handle).toMatch(/^[A-Z][a-z]+[A-Z][a-z]+\d{3}$/);

      // Reject forged mock token
      await expect(
        service.getSession('mock_jwt_usr_000001')
      ).resolves.toBeNull();

      // Accept real Supabase JWT and verify /api/auth/me privacy invariant
      const meRes = await handleGetAuthMe(
        new NextRequest('http://localhost/api/auth/me', {
          headers: { authorization: 'Bearer real.supabase.jwt' },
        }),
        { authService: service }
      );
      expect(meRes.status).toBe(200);
      const meBody = (await meRes.json()) as Record<string, unknown>;
      expect(meBody).toEqual({
        userId: 'usr-uuid-001',
        handle: session.handle,
        role: UserRole.CLINICAL_SUPERVISOR,
        mfaVerified: true,
      });
      expect(JSON.stringify(meBody)).not.toContain('9000000001');
      expect(JSON.stringify(meBody)).not.toContain('hidden@example.com');
    });
  });
});
