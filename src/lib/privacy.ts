import type { DbSchema } from "./db";

export interface PlayerPrivacyPrefs {
  hidePredictedScore: boolean;
  hideWrongBank: boolean;
  quietLeaderboard: boolean;
  sharedPcMode: boolean;
}

export const DEFAULT_PRIVACY_PREFS: PlayerPrivacyPrefs = {
  hidePredictedScore: false,
  hideWrongBank: false,
  quietLeaderboard: false,
  sharedPcMode: false,
};

export function getPrivacyKey(playerName: string): string {
  return `privacy:${playerName}`;
}

export function getPlayerPrivacy(db: DbSchema, playerName: string): PlayerPrivacyPrefs {
  const raw = db.settings[getPrivacyKey(playerName)];
  if (!raw) return { ...DEFAULT_PRIVACY_PREFS };
  try {
    const parsed = JSON.parse(raw) as Partial<PlayerPrivacyPrefs>;
    return {
      hidePredictedScore: Boolean(parsed.hidePredictedScore),
      hideWrongBank: Boolean(parsed.hideWrongBank),
      quietLeaderboard: Boolean(parsed.quietLeaderboard),
      sharedPcMode: Boolean(parsed.sharedPcMode),
    };
  } catch {
    return { ...DEFAULT_PRIVACY_PREFS };
  }
}
