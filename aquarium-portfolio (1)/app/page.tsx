'use client';
import dynamic from 'next/dynamic';
import Recruiter from '../src/Recruiter';

// The readable portfolio is pre-rendered; the 3D world replaces it once it loads.
const App = dynamic(() => import('../src/App'), { ssr: false, loading: () => <div className="recruiter"><Recruiter /></div> });
export default function Page() { return <App />; }
