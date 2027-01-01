import { NextResponse } from "next/server";
import { z } from "zod";
import {
  getRoomSnapshot,
  subscribeToRoom,
  upsertRoomSnapshot,
} from "@/lib/room-store";
import type { RoomSnapshot } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const RoomIdSchema = z
  .string()
  .min(4)
  .max(24)
  .regex(/^[a-zA-Z0-9_-]+$/);

export async function GET(
  request: Request,
  context: { params: Promise<{ roomId: string }> },
) {
  const { roomId } = await context.params;
  if (!RoomIdSchema.safeParse(roomId).success) {
    return NextResponse.json({ error: "Invalid room ID." }, { status: 400 });
  }

  const encoder = new TextEncoder();
  let unsubscribe: (() => void) | null = null;
  let heartbeat: ReturnType<typeof setInterval> | null = null;

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      const send = (payload: RoomSnapshot) => {
        controller.enqueue(encoder.encode(`data: ${JSON.stringify(payload)}\n\n`));
      };

      const existing = getRoomSnapshot(roomId);
      if (existing) {
        send(existing);
      }

      unsubscribe = subscribeToRoom(roomId, send);
      heartbeat = setInterval(() => {
        try {
          controller.enqueue(encoder.encode(": keepalive\n\n"));
        } catch {
          // Stream closed.
        }
      }, 20000);

      request.signal.addEventListener("abort", () => {
        if (heartbeat) clearInterval(heartbeat);
        unsubscribe?.();
      });
    },
    cancel() {
      if (heartbeat) clearInterval(heartbeat);
      unsubscribe?.();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    },
  });
}

const MAX_ROOM_BODY_BYTES = 200_000;

export async function POST(
  request: Request,
  context: { params: Promise<{ roomId: string }> },
) {
  const { roomId } = await context.params;
  if (!RoomIdSchema.safeParse(roomId).success) {
    return NextResponse.json({ error: "Invalid room ID." }, { status: 400 });
  }

  let rawBody: string;
  try {
    rawBody = await request.text();
  } catch {
    return NextResponse.json({ error: "Failed to read request body." }, { status: 400 });
  }

  if (Buffer.byteLength(rawBody, "utf8") > MAX_ROOM_BODY_BYTES) {
    return NextResponse.json(
      { error: "Room snapshot exceeds 200 KB limit." },
      { status: 413 },
    );
  }

  let body: RoomSnapshot;
  try {
    body = JSON.parse(rawBody) as RoomSnapshot;
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return NextResponse.json({ error: "Missing room snapshot." }, { status: 400 });
  }

  const saved = upsertRoomSnapshot({
    ...body,
    roomId,
    updatedAt: new Date().toISOString(),
  });

  return NextResponse.json({ ok: true, updatedAt: saved.updatedAt });
}
