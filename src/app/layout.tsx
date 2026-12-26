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
  title: "מפקדת הביולוגיה PRO | ביולוגיה נהורא — בגרות 5 יח״ל (043381)",
  description:
    "מפקדת הביולוגיה PRO (ביולוגיה נהורא) — הכנה מלאה לבגרות 5 יח״ל (שאלון 043381 + 043386), דפדפן קמפוס IL חכם עם מורה AI שקורא את המסך, סימולטור בגרויות ו-FSRS.",
  manifest: "/manifest.json",
  openGraph: {
    title: "מפקדת הביולוגיה PRO | ביולוגיה נהורא",
    description: "דפדפן קמפוס IL מובנה + מורה AI שקורא את המסך, סימולטור בגרויות 043381 וכרטיסיות FSRS",
    images: ["/brand-banner.webp"],
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "ביולוגיה נהורא",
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
        <meta name="theme-color" content="#091a2a" />
        <link rel="icon" href="/icons/icon-192.png" type="image/png" />
        <link rel="apple-touch-icon" href="/apple-touch-icon.png" />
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
