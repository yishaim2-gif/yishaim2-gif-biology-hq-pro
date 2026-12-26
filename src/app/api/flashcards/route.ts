import { NextRequest, NextResponse } from "next/server";
import { getPlayersList, readDbAsync, updateDbAsync, updatePlayerStateAsync } from "@/lib/db";
import { normalizePlayer } from "@/lib/curriculum";
import { computeNextSm2, type Sm2Rating, type Sm2State } from "@/lib/sm2";
import { computeNextFsrs, DEFAULT_FSRS_RETENTION, type FsrsRating, type FsrsState } from "@/lib/fsrs";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function parseJsonObj<T>(raw: string | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? (parsed as T) : fallback;
  } catch {
    return fallback;
  }
}

export async function GET(req: NextRequest) {
  const db = await readDbAsync();
  const player = normalizePlayer(req.nextUrl.searchParams.get("player"), getPlayersList(db));
  const known = new Set(db.flashProgress.filter((f) => f.playerName === player && f.known).map((f) => f.cardId));
  const seen = new Set(db.flashProgress.filter((f) => f.playerName === player).map((f) => f.cardId));
  const sm2Map = parseJsonObj<Record<string, Sm2State>>(db.settings[`sm2:${player}`], {});
  const fsrsMap = parseJsonObj<Record<string, FsrsState>>(db.settings[`fsrs:${player}`], {});
  const rawBookmarks = parseJsonObj<string[]>(db.settings[`bookmarks:${player}`], []);
  const bookmarks = Array.isArray(rawBookmarks) ? rawBookmarks : [];

  return NextResponse.json({
    cards: db.flashcards.map((c) => ({
      ...c,
      known: known.has(c.id),
      seen: seen.has(c.id),
      sm2: sm2Map[c.id],
      fsrs: fsrsMap[c.id],
    })),
    sm2Map,
    fsrsMap,
    bookmarks,
  });
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const cardId = String(body.cardId || "");

    if (body.action === "reset") {
      await updatePlayerStateAsync(body.playerName, (db, player) => {
        db.flashProgress = db.flashProgress.filter((f) => f.playerName !== player);
      });
      await updateDbAsync((db) => {
        const player = normalizePlayer(body.playerName, getPlayersList(db));
        delete db.settings[`sm2:${player}`];
        delete db.settings[`fsrs:${player}`];
      });
      return NextResponse.json({ ok: true });
    }

    if (body.action === "rate_fsrs") {
      const rating = body.rating as FsrsRating;
      const targetRetention =
        typeof body.targetRetention === "number" && body.targetRetention >= 0.8 && body.targetRetention <= 0.97
          ? body.targetRetention
          : DEFAULT_FSRS_RETENTION;
      if (!cardId || !["again", "hard", "good", "easy"].includes(rating)) {
        return NextResponse.json({ error: "חסר מזהה כרטיסייה או דירוג תקין." }, { status: 400 });
      }
      const isKnown = rating === "good" || rating === "easy";
      let nextFsrs: FsrsState | null = null;
      let resolvedPlayer = "";

      await updateDbAsync((db) => {
        const player = normalizePlayer(body.playerName, getPlayersList(db));
        resolvedPlayer = player;
        const key = `fsrs:${player}`;
        const map = parseJsonObj<Record<string, FsrsState>>(db.settings[key], {});
        nextFsrs = computeNextFsrs(map[cardId], rating, targetRetention);
        map[cardId] = nextFsrs;
        db.settings[key] = JSON.stringify(map);
      });

      await updatePlayerStateAsync(resolvedPlayer, (db, player) => {
        const idx = db.flashProgress.findIndex((f) => f.playerName === player && f.cardId === cardId);
        if (idx >= 0) db.flashProgress[idx].known = isKnown;
        else db.flashProgress.push({ playerName: player, cardId, known: isKnown });
      });

      return NextResponse.json({ ok: true, cardId, known: isKnown, fsrs: nextFsrs });
    }

    if (body.action === "rate_sm2") {
      const rating = body.rating as Sm2Rating;
      if (!cardId || !["again", "hard", "good", "easy"].includes(rating)) {
        return NextResponse.json({ error: "חסר מזהה כרטיסייה או דירוג תקין." }, { status: 400 });
      }
      const isKnown = rating === "good" || rating === "easy";
      let nextState: Sm2State | null = null;
      let resolvedPlayer = "";

      await updateDbAsync((db) => {
        const player = normalizePlayer(body.playerName, getPlayersList(db));
        resolvedPlayer = player;
        const key = `sm2:${player}`;
        const map = parseJsonObj<Record<string, Sm2State>>(db.settings[key], {});
        nextState = computeNextSm2(map[cardId], rating);
        map[cardId] = nextState;
        db.settings[key] = JSON.stringify(map);
      });

      await updatePlayerStateAsync(resolvedPlayer, (db, player) => {
        const idx = db.flashProgress.findIndex((f) => f.playerName === player && f.cardId === cardId);
        if (idx >= 0) db.flashProgress[idx].known = isKnown;
        else db.flashProgress.push({ playerName: player, cardId, known: isKnown });
      });

      return NextResponse.json({ ok: true, cardId, known: isKnown, sm2: nextState });
    }

    if (body.action === "toggle_bookmark") {
      const itemId = String(body.itemId || "").trim();
      const bookmarked = Boolean(body.bookmarked);
      if (!itemId) return NextResponse.json({ error: "חסר מזהה פריט לסימנייה." }, { status: 400 });

      let updated: string[] = [];
      await updateDbAsync((db) => {
        const player = normalizePlayer(body.playerName, getPlayersList(db));
        const key = `bookmarks:${player}`;
        const raw = parseJsonObj<string[]>(db.settings[key], []);
        const set = new Set(Array.isArray(raw) ? raw : []);
        if (bookmarked) set.add(itemId);
        else set.delete(itemId);
        updated = Array.from(set);
        db.settings[key] = JSON.stringify(updated);
      });
      return NextResponse.json({ ok: true, bookmarks: updated });
    }

    if (!cardId) return NextResponse.json({ error: "חסר מזהה כרטיסייה." }, { status: 400 });
    await updatePlayerStateAsync(body.playerName, (db, player) => {
      const idx = db.flashProgress.findIndex((f) => f.playerName === player && f.cardId === cardId);
      if (idx >= 0) db.flashProgress[idx].known = Boolean(body.known);
      else db.flashProgress.push({ playerName: player, cardId, known: Boolean(body.known) });
    });
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "שגיאה בשמירת הכרטיסייה." }, { status: 400 });
  }
}
