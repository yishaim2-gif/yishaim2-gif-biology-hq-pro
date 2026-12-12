import type { Metadata } from "next";
import { Heebo, Assistant } from "next/font/google";
import "./globals.css";

const heebo = Heebo({
  subsets: ["hebrew", "latin"],
  weight: ["300", "400", "500", "600", "700", "800"],
  variable: "--font-heebo",
  display: "swap",
});

const assistant = Assistant({
  subsets: ["hebrew", "latin"],
  weight: ["400", "500", "600", "700", "800"],
  variable: "--font-assistant",
  display: "swap",
});

export const metadata: Metadata = {
  title: "מפקדת הביולוגיה PRO | הכנה לבגרות 5 יח״ל (043381)",
  description:
    "מערכת למידה מדעית משותפת להכנה לבגרות בביולוגיה 5 יח״ל (שאלון 043381) לפי תכנית קמפוס IL — מסלול תתי-פרקים, צ׳אט מגמה, בגרויות, מתכונות ומורה AI.",
  manifest: "/manifest.json",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "ביולוגיה PRO",
  },
};

import { UiFeedbackProvider } from "@/components/UiFeedback";

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="he" dir="rtl" suppressHydrationWarning className={`${heebo.variable} ${assistant.variable}`}>
      <head>
        <meta name="theme-color" content="#0f766e" />
        <link rel="icon" href="/icons/icon-192.png" type="image/png" />
        <link rel="apple-touch-icon" href="/icons/icon-192.png" />
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){try{var t=localStorage.getItem('biohq_theme');if(t==='dark'||(!t&&window.matchMedia('(prefers-color-scheme: dark)').matches)){document.documentElement.classList.add('dark');}var fs=localStorage.getItem('biohq_font_scale');if(fs){document.documentElement.setAttribute('data-font-scale',fs);}if('serviceWorker' in navigator){window.addEventListener('load',function(){navigator.serviceWorker.register('/sw.js',{updateViaCache:'none'}).then(function(reg){try{reg.update();}catch(e){}}).catch(function(){});});var reloaded=false;navigator.serviceWorker.addEventListener('message',function(ev){if(ev&&ev.data&&ev.data.type==='BIOHQ_SW_UPDATED'&&!reloaded){var prev=sessionStorage.getItem('biohq_sw_ver');if(prev&&prev!==ev.data.version){reloaded=true;sessionStorage.setItem('biohq_sw_ver',ev.data.version);window.location.reload();}else{sessionStorage.setItem('biohq_sw_ver',ev.data.version);}}});}}catch(e){}})();`,
          }}
        />
      </head>
      <body className="min-h-screen antialiased selection:bg-teal-600/20 selection:text-teal-900 dark:selection:text-teal-200">
        <UiFeedbackProvider>{children}</UiFeedbackProvider>
      </body>
    </html>
  );
}
