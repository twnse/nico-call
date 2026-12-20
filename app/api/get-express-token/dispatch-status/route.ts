import { NextResponse } from "next/server";
import { AgentDispatchClient } from "livekit-server-sdk";
import {
  NICO_AGENT_NAME,
  NICO_SANDBOX_DEPLOYMENT,
  SANDBOX_LIVEKIT_HOST,
  safeErrorType,
  withTimeout,
} from "@/lib/nico-call";

/**
 * Nico dispatch-status route (NOT deployed; calls PAUSED).
 *
 * Same shape as the BOLEY page's dispatch-status route: read one
 * dispatch back and report whether it targets the expected agent and
 * deployment — here "nico-agent" / "nico-sandbox".
 */

const STATUS_QUERY_TIMEOUT_MS = 4_000;
const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const JOB_STATUS: Record<number, string> = {
  0: "pending",
  1: "running",
  2: "success",
  3: "failed",
};

function noStore(body: unknown, status = 200) {
  return NextResponse.json(body, {
    status,
    headers: { "Cache-Control": "no-store" },
  });
}

export async function POST(request: Request) {
  const attemptIdHeader = request.headers.get("x-nico-attempt-id") || "";
  const attemptId = UUID.test(attemptIdHeader) ? attemptIdHeader : "unavailable";

  try {
    const body: unknown = await request.json();
    const candidate =
      body && typeof body === "object"
        ? (body as { callId?: unknown; roomName?: unknown; dispatchId?: unknown })
        : {};
    const callId = typeof candidate.callId === "string" ? candidate.callId : "";
    const roomName =
      typeof candidate.roomName === "string" ? candidate.roomName : "";
    const dispatchId =
      typeof candidate.dispatchId === "string" ? candidate.dispatchId : "";
    if (
      !UUID.test(callId) ||
      roomName !== `nico-sandbox-${callId}` ||
      !dispatchId
    ) {
      return noStore(
        {
          error: "The sandbox dispatch identifiers are invalid.",
          errorCode: "invalid_identifiers",
          attemptId,
        },
        400
      );
    }

    const apiKey = process.env.LIVEKIT_API_KEY;
    const apiSecret = process.env.LIVEKIT_API_SECRET;
    const livekitUrl = process.env.LIVEKIT_URL;
    if (!apiKey || !apiSecret || !livekitUrl) {
      return noStore(
        {
          error: "LiveKit server configuration is incomplete.",
          errorCode: "configuration_incomplete",
          attemptId,
        },
        500
      );
    }
    const parsedUrl = new URL(livekitUrl);
    if (parsedUrl.protocol !== "wss:" || parsedUrl.hostname !== SANDBOX_LIVEKIT_HOST) {
      return noStore(
        {
          error: "The Nico sandbox project configuration is invalid.",
          errorCode: "project_mismatch",
          attemptId,
        },
        500
      );
    }

    const client = new AgentDispatchClient(
      livekitUrl.replace(/^wss:/, "https:"),
      apiKey,
      apiSecret,
      { requestTimeout: 3.5 }
    );
    const dispatch = await withTimeout(
      client.getDispatch(dispatchId, roomName),
      STATUS_QUERY_TIMEOUT_MS,
      "LiveKit dispatch status query timed out"
    );
    const jobs = (dispatch?.state?.jobs || []).map((job) => {
      const status = job.state?.status;
      return {
        jobId: job.id || null,
        status: typeof status === "number" ? JOB_STATUS[status] || "unknown" : "unknown",
        workerId: job.state?.workerId || null,
        agentId: job.state?.agentId || null,
      };
    });
    return noStore({
      attemptId,
      callId,
      roomName: dispatch?.room || roomName,
      dispatchId: dispatch?.id || dispatchId,
      projectHost: SANDBOX_LIVEKIT_HOST,
      agentName: dispatch?.agentName || null,
      deployment: dispatch?.deployment || null,
      found: Boolean(dispatch),
      targetMatchesExpected:
        Boolean(dispatch) &&
        dispatch?.room === roomName &&
        dispatch?.agentName === NICO_AGENT_NAME &&
        dispatch?.deployment === NICO_SANDBOX_DEPLOYMENT,
      jobs,
    });
  } catch (error) {
    return noStore(
      {
        error: "The sandbox dispatch status could not be read.",
        errorCode: "dispatch_status_failed",
        errorType: safeErrorType(error),
        attemptId,
        agentName: NICO_AGENT_NAME,
        deployment: NICO_SANDBOX_DEPLOYMENT,
      },
      503
    );
  }
}
