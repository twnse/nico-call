import { NextResponse } from "next/server";
import { AccessToken, AgentDispatchClient } from "livekit-server-sdk";
import {
  NICO_AGENT_NAME,
  NICO_ROOM_PREFIX,
  NICO_SANDBOX_DEPLOYMENT,
  SANDBOX_LIVEKIT_HOST,
  configuredSandboxHost,
  nicoCallsPaused,
  safeErrorType,
  withTimeout,
} from "@/lib/nico-call";

/**
 * Nico call token + dispatch route (NOT deployed; calls PAUSED).
 *
 * Same shape as the BOLEY landing page's get-express-token route —
 * pinned sandbox project, explicit agent dispatch, short-lived room
 * token — dispatching Nico's own worker agent ("nico-agent") instead.
 * While NICO_PAUSED is not exactly "0" this route refuses every
 * request, and the worker rejects calls too (fail-closed both sides).
 * The BOLEY page's paid-session verification is not copied: Nico's
 * payment step is Naydu's pending decision.
 */

const DISPATCH_TIMEOUT_MS = 8_000;
const SAFE_ATTEMPT_ID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function noStore(body: unknown, status = 200) {
  return NextResponse.json(body, {
    status,
    headers: { "Cache-Control": "no-store" },
  });
}

export async function POST(req: Request) {
  const attemptIdHeader = req.headers.get("x-nico-attempt-id") || "";
  const attemptId = SAFE_ATTEMPT_ID.test(attemptIdHeader)
    ? attemptIdHeader
    : "unavailable";

  if (nicoCallsPaused()) {
    return noStore(
      {
        error: "Nico's calls are not open yet.",
        errorCode: "calls_paused",
        attemptId,
        agentName: NICO_AGENT_NAME,
        deployment: NICO_SANDBOX_DEPLOYMENT,
      },
      503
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
  const projectHost = configuredSandboxHost();
  if (!projectHost) {
    return noStore(
      {
        error: "The Nico sandbox project configuration is invalid.",
        errorCode: "project_mismatch",
        attemptId,
      },
      500
    );
  }

  let language = "en";
  try {
    const body: unknown = await req.json().catch(() => ({}));
    if (
      body &&
      typeof body === "object" &&
      (body as { language?: unknown }).language === "es"
    ) {
      language = "es";
    }
  } catch {
    language = "en";
  }

  const callId = crypto.randomUUID();
  const roomName = `${NICO_ROOM_PREFIX}${callId}`;
  const identity = `nico-traveler-${callId}`;

  try {
    const dispatchClient = new AgentDispatchClient(
      livekitUrl.replace(/^wss:/, "https:"),
      apiKey,
      apiSecret,
      { requestTimeout: 3.5 }
    );
    const dispatch = await withTimeout(
      dispatchClient.createDispatch(roomName, NICO_AGENT_NAME, {
        metadata: JSON.stringify({ language }),
      }),
      DISPATCH_TIMEOUT_MS,
      "LiveKit dispatch timed out"
    );

    const at = new AccessToken(apiKey, apiSecret, {
      identity,
      ttl: "10m",
    });
    at.addGrant({
      roomJoin: true,
      room: roomName,
      canPublish: true,
      canSubscribe: true,
      canPublishData: true,
    });
    const token = await at.toJwt();

    return noStore({
      token,
      url: livekitUrl,
      roomName,
      callId,
      dispatchId: dispatch.id,
      projectHost,
      agentName: NICO_AGENT_NAME,
      deployment: NICO_SANDBOX_DEPLOYMENT,
      attemptId,
    });
  } catch (error) {
    return noStore(
      {
        error: "The Nico call could not be started.",
        errorCode: "dispatch_failed",
        errorType: safeErrorType(error),
        attemptId,
        agentName: NICO_AGENT_NAME,
        deployment: NICO_SANDBOX_DEPLOYMENT,
      },
      503
    );
  }
}
