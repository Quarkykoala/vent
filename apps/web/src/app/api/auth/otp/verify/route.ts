import { NextRequest } from 'next/server';
import { handleVerifyOtpPost } from '@/features/auth/auth-handlers';

export async function POST(req: NextRequest) {
  return handleVerifyOtpPost(req);
}
