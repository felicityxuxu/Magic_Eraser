import { MagicEraser } from './components/MagicEraser';
import { Eraser } from 'lucide-react';

export default function App() {
  return (
    <div className="min-h-screen bg-[#F5F5F2] text-[#141414] font-sans selection:bg-zinc-200">
      {/* Header */}
      <header className="w-full border-b border-[#E5E5E2] bg-white px-6 h-16 flex items-center gap-4">
        <div className="w-10 h-10 bg-[#141414] rounded-lg flex items-center justify-center">
          <Eraser size={22} className="text-white" />
        </div>
        <div className="flex flex-col">
          <h1 className="text-lg font-bold leading-tight tracking-tight">Magic Eraser</h1>
          <span className="text-[10px] font-bold text-[#8E8E8E] uppercase tracking-[0.1em]">Image Processing Tool</span>
        </div>
      </header>

      {/* Main Content */}
      <main className="p-8">
        <MagicEraser />
      </main>
    </div>
  );
}
