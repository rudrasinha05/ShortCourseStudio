import type { Metadata, Viewport } from "next";
import {SITE_NAME} from "@/lib/programme";
import "./globals.css";
import {WishlistStatus} from "./wishlist-client";
import {PageEffects} from "./effects";
export const metadata: Metadata = {title:{default:SITE_NAME,template:`%s | ${SITE_NAME}`},description:"Proposed five-day practical courses with guided labs and final projects across six subject tracks.",icons:{icon:"/favicon.svg"}};
export const viewport: Viewport = {width:"device-width", initialScale:1};
export default function RootLayout({children}:{children:React.ReactNode}){
 return <html lang="en-IN" suppressHydrationWarning><head><script dangerouslySetInnerHTML={{__html:"try{var t=localStorage.getItem('scs-theme');if(!t&&matchMedia('(prefers-color-scheme: dark)').matches)t='dark';if(t)document.documentElement.dataset.theme=t}catch(e){}try{if(!sessionStorage.getItem('scs-intro')){sessionStorage.setItem('scs-intro','1');if(!matchMedia('(prefers-reduced-motion: reduce)').matches)document.documentElement.classList.add('intro-run')}}catch(e){}"}}/></head><body><div id="scroll-progress" aria-hidden="true"/>{children}<WishlistStatus/><PageEffects/></body></html>;
}
