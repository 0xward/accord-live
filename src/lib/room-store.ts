import type { RoomSnapshot } from "./types";

interface RoomRecord {
  snapshot: RoomSnapshot;
  listeners: Set<(snapshot: RoomSnapshot) => void>;
  lastTouched: number;
}

const ROOM_TTL_MS = 1000 * 60 * 60 * 6; // 6 hours
const MAX_ROOMS = 300;

const globalForRooms = globalThis as unknown as {
  __accordLiveRooms?: Map<string, RoomRecord>;
};

const rooms =
  globalForRooms.__accordLiveRooms ?? new Map<string, RoomRecord>();
globalForRooms.__accordLiveRooms = rooms;

function pruneExpiredRooms() {
  const now = Date.now();
  for (const [id, record] of rooms.entries()) {
    if (now - record.lastTouched > ROOM_TTL_MS && record.listeners.size === 0) {
      rooms.delete(id);
    }
  }
  if (rooms.size >= MAX_ROOMS) {
    const oldestIdle = [...rooms.entries()]
      .filter(([, rec]) => rec.listeners.size === 0)
      .sort((a, b) => a[1].lastTouched - b[1].lastTouched);
    for (const [id] of oldestIdle) {
      if (rooms.size < MAX_ROOMS) break;
      rooms.delete(id);
    }
  }
}

export function getRoomSnapshot(roomId: string): RoomSnapshot | null {
  pruneExpiredRooms();
  return rooms.get(roomId)?.snapshot ?? null;
}

export function upsertRoomSnapshot(snapshot: RoomSnapshot): RoomSnapshot {
  pruneExpiredRooms();
  const existing = rooms.get(snapshot.roomId);
  if (existing) {
    existing.snapshot = snapshot;
    existing.lastTouched = Date.now();
    for (const listener of existing.listeners) {
      try {
        listener(snapshot);
      } catch {
        // Listener will be cleaned up on stream close.
      }
    }
    return snapshot;
  }

  rooms.set(snapshot.roomId, {
    snapshot,
    listeners: new Set(),
    lastTouched: Date.now(),
  });
  return snapshot;
}

export function subscribeToRoom(
  roomId: string,
  listener: (snapshot: RoomSnapshot) => void,
): () => void {
  let record = rooms.get(roomId);
  if (!record) {
    record = {
      snapshot: {
        roomId,
        title: "Live Negotiation Room",
        partyALang: "id",
        partyBLang: "en",
        partyAName: "Party A",
        partyBName: "Party B",
        scenarioId: "custom",
        referenceDocument: null,
        utterances: [],
        terms: [],
        audit: null,
        exposure: null,
        peakRisk: 0,
        protectedAmount: 0,
        locked: false,
        updatedAt: new Date().toISOString(),
      },
      listeners: new Set(),
      lastTouched: Date.now(),
    };
    rooms.set(roomId, record);
  }

  record.listeners.add(listener);
  record.lastTouched = Date.now();

  return () => {
    const current = rooms.get(roomId);
    if (!current) return;
    current.listeners.delete(listener);
    current.lastTouched = Date.now();
  };
}
