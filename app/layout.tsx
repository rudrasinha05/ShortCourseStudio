import type { Metadata, Viewport } from "next";
import {Fraunces,Inter,JetBrains_Mono} from "next/font/google";
import {SITE_NAME} from "@/lib/programme";
import {OG_IMAGE,getSiteBaseUrl} from "@/lib/seo";
import "./globals.css";
import "./kaksha-layout.css";
import "./platform-additions.css";
import {WishlistStatus} from "./wishlist-client";
import {PageEffects} from "./effects";
import {NetworkBanner} from "@/components/platform/network-banner";
import {CookieNoticeGate} from "@/components/platform/cookie-notice-gate";
const fraunces=Fraunces({subsets:["latin"],variable:"--font-fraunces",display:"swap"});
const inter=Inter({subsets:["latin"],variable:"--font-inter",display:"swap"});
const jetbrains=JetBrains_Mono({subsets:["latin"],variable:"--font-jetbrains",display:"swap"});
const DEFAULT_DESCRIPTION="Practical short courses with live online classes, daily tests, a CodeChef final assessment and a verifiable certificate from GL Bajaj.";
export async function generateMetadata(): Promise<Metadata> {
 const metadataBase=await getSiteBaseUrl();
 return {
  metadataBase,
  title:{default:SITE_NAME,template:`%s | ${SITE_NAME}`},
  description:DEFAULT_DESCRIPTION,
  icons:{icon:"/favicon.svg"},
  openGraph:{type:"website",locale:"en_IN",siteName:SITE_NAME,title:SITE_NAME,description:DEFAULT_DESCRIPTION,images:[OG_IMAGE]},
  twitter:{card:"summary_large_image",title:SITE_NAME,description:DEFAULT_DESCRIPTION,images:[OG_IMAGE.url]},
 };
}
export const viewport: Viewport = {width:"device-width", initialScale:1};
export default function RootLayout({children}:{children:React.ReactNode}){
 return <html lang="en-IN" className={`${fraunces.variable} ${inter.variable} ${jetbrains.variable}`} suppressHydrationWarning><head><script dangerouslySetInnerHTML={{__html:"try{if(localStorage.getItem('scs-cookie-notice-ack')==='1')document.documentElement.dataset.cookieAck='1'}catch(e){}try{var t=localStorage.getItem('scs-theme');if(!t&&matchMedia('(prefers-color-scheme: dark)').matches)t='dark';if(t)document.documentElement.dataset.theme=t}catch(e){}try{if(location.pathname==='/'&&!matchMedia('(prefers-reduced-motion: reduce)').matches)document.documentElement.classList.add('home-intro')}catch(e){}"}}/></head><body><div id="scroll-progress" aria-hidden="true"/><NetworkBanner/>{children}<CookieNoticeGate/><WishlistStatus/><PageEffects/></body></html>;
}
