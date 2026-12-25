import { NextRequest, NextResponse } from "next/server";
import { expireCoachingSubscriptions } from "../../../../server/coaching-actions";

export async function POST(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  const authorization = request.headers.get("authorization") ?? "";
  if (!secret || authorization !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const result = await expireCoachingSubscriptions();
  return NextResponse.json(result);
}
