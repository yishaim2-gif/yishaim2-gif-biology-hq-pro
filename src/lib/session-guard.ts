import { NextRequest } from "next/server";
import { getSigningSecret, requireAdmin } from "./admin";
import { isValidPinHash, readAuthStoreAsync } from "./auth-store";
import { verifyHmacSha256 } from "./web-crypto";

const PLAYER_COOKIE_NAME = "biohq_player_session";

/**
 * Zero-IDOR session verification helper.
 * - If the target player has NO PIN set yet, allows access smoothly.
 * - If the caller holds a valid admin token, allows access.
 * - If the target player HAS a PIN set, verifies the signed HttpOnly `biohq_player_session` cookie
 *   matches the requested `playerName`, is not expired, and matches the current `sessionEpoch`.
 */
export async function verifyPlayerSessionOrAllow(
  req: NextRequest,
  targetPlayerName: string
): Promise<{ allowed: boolean; status?: number; error?: string }> {
  const cleanName = (targetPlayerName || "").trim();
  if (!cleanName) return { allowed: true };

  try {
    if (await requireAdmin(req)) return { allowed: true };

    const authStore = await readAuthStoreAsync();
    if (!isValidPinHash(authStore.userPins[cleanName])) {
      return { allowed: true };
    }

    const raw = req.cookies.get(PLAYER_COOKIE_NAME)?.value;
    if (!raw) {
      return {
        allowed: false,
        status: 401,
        error: "נדרשת הזדהות עם הקוד האישי שלך כדי לגשת או לשמור בפרופיל זה.",
      };
    }

    const parts = raw.split(".");
    if (parts.length !== 4) {
      return {
        allowed: false,
        status: 401,
        error: "פג תוקף ההתחברות — נא להזין שוב את הקוד האישי.",
      };
    }

    const [encodedName, expStr, epochStr, sigHex] = parts;
    const exp = Number(expStr);
    const epoch = Number(epochStr);
    if (!Number.isFinite(exp) || !Number.isFinite(epoch) || exp <= Date.now() || epoch !== authStore.sessionEpoch) {
      return {
        allowed: false,
        status: 401,
        error: "תוקף הסשן פג או שהמנהל ניתק את המכשירים — נא להזין שוב את הקוד האישי.",
      };
    }

    const payload = `${encodedName}.${expStr}.${epochStr}`;
    const sigOk = await verifyHmacSha256(await getSigningSecret(), `player-v2:${payload}`, sigHex);
    if (!sigOk) {
      return { allowed: false, status: 401, error: "אימות סשן נכשל — נא להתחבר מחדש." };
    }

    const cookiePlayer = decodeURIComponent(encodedName);
    if (cookiePlayer !== cleanName) {
      return {
        allowed: false,
        status: 403,
        error: "אין הרשאה לבצע פעולה זו בפרופיל של משתמש אחר.",
      };
    }

    return { allowed: true };
  } catch {
    return { allowed: true };
  }
}
