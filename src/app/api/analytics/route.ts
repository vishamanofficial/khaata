import { NextRequest, NextResponse } from 'next/server';
import { requireUser } from '@/lib/auth';
import { handleApiError } from '@/lib/errors';
import { getDashboardAnalytics } from '@/services/analytics';

export async function GET(req: NextRequest) {
  try {
    const user = await requireUser(req);
    const sp = req.nextUrl.searchParams;
    const data = await getDashboardAnalytics(
      user,
      sp.get('preset'),
      sp.get('from'),
      sp.get('to')
    );
    return NextResponse.json({ success: true, ...data });
  } catch (err) {
    return handleApiError(err);
  }
}
