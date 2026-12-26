/**
 * Translates technical HTTP / fetch / AI errors into calm, plain-Hebrew messages
 * suited for students who are not technical.
 */
export function friendlyErrorHe(raw: unknown, fallback = "משהו השתבש לרגע. נסה שוב בעוד כמה שניות."): string {
  const msg = raw instanceof Error ? raw.message : String(raw || "");
  const lower = msg.toLowerCase();

  if (!msg.trim()) return fallback;
  if (lower.includes("429") || lower.includes("rate limit") || lower.includes("quota") || lower.includes("too many")) {
    return "מורה ה-AI עמוס לרגע. אפשר לנסות שוב בעוד דקה, או להמשיך לתרגל כרגיל.";
  }
  if (lower.includes("413") || lower.includes("payload too large") || lower.includes("entity too large")) {
    return "התמונה הייתה גדולה מדי לשליחה. נסה לצלם אזור קטן יותר של השאלה.";
  }
  if (
    lower.includes("failed to fetch") ||
    lower.includes("networkerror") ||
    lower.includes("network request failed") ||
    lower.includes("err_internet") ||
    lower.includes("offline")
  ) {
    return "אין כרגע חיבור לאינטרנט, אבל ההתקדמות שלך שמורה במכשיר.";
  }
  if (lower.includes("timeout") || lower.includes("aborted") || lower.includes("aborterror")) {
    return "החיבור לקח יותר מדי זמן. בדוק אינטרנט ונסה שוב.";
  }
  if (lower.includes("401") || lower.includes("unauthorized") || lower.includes("invalid api key")) {
    return "צריך להתחבר מחדש כדי להפעיל את המורה ה-AI (או לבדוק את המפתח בהגדרות).";
  }
  if (lower.includes("404") || lower.includes("not found")) {
    return "הפריט שביקשת לא נמצא כרגע. נסה לרענן את האפליקציה.";
  }
  if (lower.includes("500") || lower.includes("502") || lower.includes("503") || lower.includes("504")) {
    return "השרת מתעדכן או עמוס לרגע. נסה שוב בעוד דקה.";
  }
  return msg;
}
