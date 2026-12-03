import type { Metadata } from 'next';
import './globals.css';
export const metadata: Metadata = {
 title:'여운 — 가볍게 시작하는 랜덤채팅',description:'닉네임 하나로 새로운 대화를 만나세요. 여운 1:1 랜덤채팅.',
 icons:{icon:'/favicon.svg',shortcut:'/favicon.svg'},
};
export default function RootLayout({children}:Readonly<{children:React.ReactNode}>){return <html lang="ko"><body>{children}</body></html>;}
