import './globals.css';
import type { Metadata, Viewport } from 'next';

export const metadata: Metadata = { title: 'Srivarshini U R — Beneath the Surface', description: 'AI/ML engineer in the making, developer and creative thinker. An interactive aquarium portfolio.' };
export const viewport: Viewport = { themeColor: '#031221' };
export default function Layout({ children }: { children: React.ReactNode }) { return <html lang="en"><body>{children}</body></html>; }
