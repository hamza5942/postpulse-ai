import { NextRequest, NextResponse } from "next/server";
import { getAuthUser } from "@/lib/auth";
import { publishDueScheduledPosts } from "@/lib/schedulerWorker";

async function handleCron(req: NextRequest) {
  const cronSecret = process.env.CRON_SECRET;
  const authHeader = req.headers.get("authorization");
  const querySecret = req.nextUrl.searchParams.get("secret");
  const hostname = req.nextUrl.hostname.toLowerCase();

  const isLocalRequest =
    hostname === "localhost" || hostname === "127.0.0.1" || hostname === "::1";
  const hasValidSecret =
    Boolean(cronSecret) &&
    (authHeader === `Bearer ${cronSecret}` || querySecret === cronSecret);
  const hasUserSession = cronSecret ? await getAuthUser(req) : false;

  if (cronSecret && !hasValidSecret && !isLocalRequest && !hasUserSession) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const summary = await publishDueScheduledPosts();
    return NextResponse.json({
      success: true,
      processed: summary.length,
      summary,
    });
  } catch (error) {
    console.error("Scheduled publish request failed:", error);
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Scheduled publishing failed.",
      },
      { status: 500 }
    );
  }
}

export async function GET(req: NextRequest) {
  return handleCron(req);
}

export async function POST(req: NextRequest) {
  return handleCron(req);
}
