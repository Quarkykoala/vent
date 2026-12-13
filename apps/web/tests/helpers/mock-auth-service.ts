import { generatePseudonym } from '@vent/db';
import { UserRole } from '@vent/domain';
import {
  AuthVerificationError,
  type AuthSession,
  type IAuthService,
} from '../../src/features/auth/auth-service';

/**
 * Test-only in-memory mock implementation of IAuthService.
 * Strictly for unit/integration tests via explicit dependency injection.
 */
export class MockAuthService implements IAuthService {
  private sentCodes = new Map<string, string>();
  private sessions = new Map<string, AuthSession>();

  async sendOtp(phone: string): Promise<{ success: boolean; message: string }> {
    const code = '123456';
    this.sentCodes.set(phone, code);
    return { success: true, message: 'OTP sent successfully' };
  }

  async verifyOtp(params: {
    phone: string;
    code: string;
    ageConfirmed: boolean;
  }): Promise<{ session: AuthSession }> {
    const { phone, code, ageConfirmed } = params;

    if (!ageConfirmed) {
      throw new AuthVerificationError('Age confirmation required (18+ only).');
    }

    const expected = this.sentCodes.get(phone) || '123456';
    if (code !== expected) {
      throw new AuthVerificationError('Invalid or expired OTP code.');
    }

    const digits = phone.replace(/\D/g, '');
    const authUserId = `auth_${digits}`;
    const userId = `usr_${digits.slice(-6)}`;
    const handle = generatePseudonym();

    const session: AuthSession = {
      userId,
      authUserId,
      handle,
      role: UserRole.USER,
      token: `mock_jwt_${userId}`,
      mfaVerified: false,
    };

    this.sessions.set(session.token, session);
    return { session };
  }

  async getSession(token: string): Promise<AuthSession | null> {
    return this.sessions.get(token) ?? null;
  }
}
