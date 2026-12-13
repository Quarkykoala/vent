import { NextRequest } from 'next/server';
import { handleSendOtpPost } from '@/features/auth/auth-handlers';

export async function POST(req: NextRequest) {
  return handleSendOtpPost(req);
}
