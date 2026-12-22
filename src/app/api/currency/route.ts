import { NextRequest, NextResponse } from 'next/server';
import { requireUser } from '@/lib/auth';
import { handleApiError } from '@/lib/errors';
import { getExchangeRate, getRatesTable } from '@/services/currency';

export async function GET(req: NextRequest) {
  try {
    const user = await requireUser(req);
    const sp = req.nextUrl.searchParams;
    const from = sp.get('from');
    const to = sp.get('to');

    if (from && to) {
      const rate = await getExchangeRate(from, to);
      return NextResponse.json({
        success: true,
        from: from.toUpperCase(),
        to: to.toUpperCase(),
        ...rate,
        timestamp: rate.timestamp.toISOString(),
      });
    }

    const base = (sp.get('base') || user.baseCurrency).toUpperCase();
    const table = await getRatesTable(base);
    return NextResponse.json({ success: true, ...table });
  } catch (err) {
    return handleApiError(err);
  }
}
