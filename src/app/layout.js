import Script from "next/script";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

// Public Measurement ID (NEXT_PUBLIC_ = intentionally exposed to the browser).
const GA_ID = process.env.NEXT_PUBLIC_GA_ID;

// Microsoft Clarity project ID. Also public by design (it ships to the
// browser). NEXT_PUBLIC_ vars are inlined at BUILD time, so this must be set
// in Vercel before the build that should carry it — adding it later needs a
// redeploy, not just a save.
const CLARITY_ID = process.env.NEXT_PUBLIC_CLARITY_ID;

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata = {
  title: "SnackFlow — Office Snack Inventory",
  description: "Track office snacks, spot low stock, and restock with a natural-language command bar.",
};

export default function RootLayout({ children }) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        {children}

        {/* Google Analytics 4 (gtag). The config call fires a page_view on load. */}
        {GA_ID && (
          <>
            <Script
              src={`https://www.googletagmanager.com/gtag/js?id=${GA_ID}`}
              strategy="afterInteractive"
            />
            <Script id="ga4-init" strategy="afterInteractive">
              {`
                window.dataLayer = window.dataLayer || [];
                function gtag(){dataLayer.push(arguments);}
                gtag('js', new Date());
                gtag('config', '${GA_ID}');
              `}
            </Script>
          </>
        )}

        {/* Microsoft Clarity — session recordings + heatmaps.
            Clarity's default text masking is deliberately left ON: there are no
            unmask calls here and no `data-clarity-unmask` attributes anywhere,
            so typed and rendered text stays masked. No PII is passed to Clarity
            (no identify/custom-tag calls).
            Independent of GA4 above — Clarity owns `window.clarity`, gtag owns
            `window.dataLayer`, so the two never touch. */}
        {CLARITY_ID && (
          <Script id="clarity-init" strategy="afterInteractive">
            {`
              (function(c,l,a,r,i,t,y){
                c[a]=c[a]||function(){(c[a].q=c[a].q||[]).push(arguments)};
                t=l.createElement(r);t.async=1;t.src="https://www.clarity.ms/tag/"+i;
                y=l.getElementsByTagName(r)[0];y.parentNode.insertBefore(t,y);
              })(window, document, "clarity", "script", "${CLARITY_ID}");
            `}
          </Script>
        )}
      </body>
    </html>
  );
}
