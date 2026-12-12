Biology HQ PRO v3.2 (Launch Edition) - Yeshivat Nehora (043381 / 043386)
=========================================================================
1. Local Run (Windows / Mac / Linux - Zero Setup):
   Double-click start.bat (Windows, ASCII + CRLF safe) or run ./start.sh (Mac/Linux).
   Requires Node.js 18+. Zero native C++ dependencies and zero --turbopack path issues.

2. Cloud Deployment (Free Tier: Vercel + Supabase):
   - Create a free Supabase project, open SQL Editor, paste supabase/schema.sql and Run.
   - Create a Storage bucket named "summaries" (Public) for shared PDFs & compressed chat media.
   - Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY in Vercel Environment Variables.
   - Pre-indexed exam texts (content/exams/exam-texts.json) are bundled automatically via outputFileTracingIncludes.
   - v3.2 Per-Player Cloud Isolation: Each student's progress, wrong bank, error diagnostics, study logs,
     and flashcards are stored in a dedicated biohq_state row (`player:<name>`), preventing race conditions
     when friends practice simultaneously — zero SQL migration required!

3. Native Windows Desktop App (.exe — 1-Click Installer):
   - Electron wrapper lives in ./desktop/ (v3.2.0, oneClick NSIS installer, DNA splash screen,
     friendly offline screen with 5s auto-retry, hidden menu bar, Ctrl+Shift+, admin server config,
     clean User-Agent for Puter.js auth, persistent window bounds & session).
   - GitHub Actions workflow .github/workflows/build-windows-exe.yml builds
     Biology-HQ-Setup.exe (NSIS x64 installer) on windows-latest on push or manual dispatch.
   - Set Repository Variable BIOHQ_APP_URL (Settings -> Secrets and variables -> Actions -> Variables)
     to your Vercel URL so Biology-HQ-Setup.exe launches directly into your cloud app with zero config!

4. v3.2 Launch Highlights:
   - Race-free Supabase per-player rows (`player:<name>`) + cloud snapshots (`snapshots` row).
   - Admin-protected settings & `/api/download-project` (strips secrets from exported db.json).
   - Explicit student identity selection on first entry (even when PIN is disabled).
   - Per-engine isolated AI models (Puter / Groq / Gemini — gemini-3.5-flash-lite & gemini-3.8-flash),
     personal localStorage API keys for students, and 1-click "הפעל AI חינמי בקליק" Puter connect banner.
   - Simplified 3-Second Hero ("המשימה שלך עכשיו") with Daily Log -> Instant Quiz (auto built-in bank fallback),
     focused 5-minute Break Sprint, Visual Bagrut 043381 Graph Decoder, TrapText defaults, WhatsApp Share button,
     and Network-First Service Worker (biohq-pro-v3.2).
   - Default Group PIN: 1234 (changeable via Super-Admin Lock icon or Ctrl+M).
