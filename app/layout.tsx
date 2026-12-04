import Script from 'next/script';
import './globals.css';
import '../assets/css/site.css';

export default function RootLayout({ children }: { children: React.ReactNode }) {
    return (
        <html lang="en" className="dark scroll-smooth">
            <head>
                <link rel="preconnect" href="https://fonts.googleapis.com" />
                <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
                <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&family=JetBrains+Mono:wght@400;500;600;700&display=swap" />
            </head>
            <body className="min-h-screen bg-[#0b1120] text-slate-200 font-sans antialiased selection:bg-sky-500/30 selection:text-sky-200">
                {children}
                <Script id="analytics-queue" strategy="afterInteractive">
                    {'window.va = window.va || function () { (window.vaq = window.vaq || []).push(arguments); };'}
                </Script>
                <Script src="/_vercel/insights/script.js" strategy="afterInteractive" />
            </body>
        </html>
    );
}
