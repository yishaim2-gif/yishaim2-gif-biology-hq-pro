# מפקדת הביולוגיה PRO — Biology HQ PRO

פלטפורמת למידה חכמה, קבוצתית ומסונכרנת בענן להכנה לבגרות בביולוגיה **5 יח״ל** (שאלון עיוני `043381` + מעבדה `043386`, מותאמת לקורס **התא** בקמפוס IL — כל 12 היחידות ו-80 תתי-הפרקים).

> **English Summary:** Biology HQ PRO is a Next.js 15 + Supabase + Electron study platform for Israel's 5-unit Biology Bagrut (`043381` / `043386`). It combines offline-first IndexedDB caching, FSRS/SM-2 spaced repetition, a local Hebrew MiniSearch RAG AI tutor, Bagrut 2018–2026 exam bank, virtual labs, Lab 043386 graphing trainer, and Chavruta live study rooms.

---

## יכולות מרכזיות (v3.6.5)

- **ממשק נקי ומופחת עומס:** סרגל עליון בן 4 פריטים, מסך בית לפי „כלל 3 הכרטיסים”, חשיפה הדרגתית בהגדרות, ו-4 לשוניות מאוחדות בספריית הסיכומים.
- **מצב הפסקה בישיבה (3 דקות) + זוגות מבלבלים (30 שניות):** חזרה מהירה ללא הסחות על כרטיסיות FSRS, מוקשי בגרות והבחנות קלאסיות.
- **מצב רגוע — 24 שעות לפני בגרות (Calm Cram Mode):** דף נוסחאות, 8 טבלאות השוואה ומוקשים אישיים בלבד.
- **סגירת לולאת AI לתרגול:** מתחת לכל תשובת מורה AI — הפיכה לכרטיסיית FSRS, שמירה למוקשים שלי וקפיצה ישירה לבוחן.
- **קריאה אקטיבית בסיכומי קמפוס IL:** מצב קריאה רגועה עם פס התקדמות, הסתרת מילות מפתח (Cloze) וסימון הדגשים בכוכב לדף חזרה לפני המבחן.
- **מאמן מעבדה 043386 + X-Ray Grader:** גרף SVG אוטומטי מהנתונים להשוואה, זיהוי שגיאות מעבדה קלאסיות וסרגלון „צרף נוסחה” (`C₆H₁₂O₆`, `CO₂`, `O₂`, `H₂O`, `ATP`, `NAD⁺`, `°C`, `←`).
- **אבטחה ואופליין:** גיבוב `PBKDF2 + Salt`, עוגיות סשן `HMAC`, הגנת CSP/Zod, תקרת שימוש יומית ל-AI, Electron sandboxed, ו-PWA + IndexedDB.

## הרצה מקומית (Development)

```bash
npm install
npm run dev
```

לבניית ייצור (ללא `--turbopack`):

```bash
npx tsc --noEmit
npm run lint
npm run build
```

## משתני סביבה (אופציונלי)

- `NEXT_PUBLIC_SUPABASE_URL` / `NEXT_PUBLIC_SUPABASE_ANON_KEY` / `SUPABASE_SERVICE_ROLE_KEY` — לסנכרון ענן מלא.
- `GEMINI_API_KEY` — אופציונלי להפעלת Gemini בצד השרת (קיים גם חיבור Puter חינמי ובודק X-Ray מקומי מיידי).

## שחרור גרסאות ושולחן עבודה (Windows EXE)

יצירת תגית ו-Release ב-GitHub מפעילה אוטומטית את GitHub Actions לבניית `Biology-HQ-Setup.exe` עם Electron מוקשח (`contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`).
