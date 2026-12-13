import { NextRequest } from 'next/server';
import { handleGetAuthMe } from '@/features/auth/auth-handlers';

export async function GET(req: NextRequest) {
  return handleGetAuthMe(req);
}
