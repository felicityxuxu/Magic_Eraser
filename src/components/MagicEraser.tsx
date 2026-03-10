import React, { useState, useRef, useEffect } from 'react';
import { Stage, Layer, Image as KonvaImage, Line } from 'react-konva';
import { Upload, Eraser, Undo, Redo, Wand2, Loader2, Download, Trash2, ChevronLeft, ChevronRight, Files, CheckCircle2, AlertCircle, X, Maximize2, Settings2 } from 'lucide-react';
import { removeObject } from '../lib/gemini';
import JSZip from 'jszip';

interface ImageItem {
  id: string;
  name: string;
  originalUrl: string;
  maskLines: any[];
  resultUrl: string | null;
  status: 'idle' | 'processing' | 'completed' | 'error';
  width: number;
  height: number;
}

export const MagicEraser: React.FC = () => {
  const [images, setImages] = useState<ImageItem[]>([]);
  const [currentIndex, setCurrentIndex] = useState<number>(-1);
  const [isDrawing, setIsDrawing] = useState(false);
  const [brushSize, setBrushSize] = useState(30);
  const [isBatchProcessing, setIsBatchProcessing] = useState(false);
  const [stageSize, setStageSize] = useState({ width: 800, height: 600 });
  
  const stageRef = useRef<any>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const [loadedImages, setLoadedImages] = useState<Record<string, HTMLImageElement>>({});

  const currentImage = currentIndex >= 0 ? images[currentIndex] : null;

  useEffect(() => {
    const handleResize = () => {
      if (containerRef.current && currentImage) {
        const { clientWidth, clientHeight } = containerRef.current;
        const padding = 64;
        const maxWidth = clientWidth - padding;
        const maxHeight = clientHeight - padding;
        
        const ratio = currentImage.height / currentImage.width;
        let newWidth = maxWidth;
        let newHeight = maxWidth * ratio;

        if (newHeight > maxHeight) {
          newHeight = maxHeight;
          newWidth = maxHeight / ratio;
        }

        setStageSize({ width: newWidth, height: newHeight });
      }
    };

    window.addEventListener('resize', handleResize);
    handleResize();
    return () => window.removeEventListener('resize', handleResize);
  }, [currentIndex, images]);

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;

    files.forEach(file => {
      const reader = new FileReader();
      reader.onload = () => {
        const img = new window.Image();
        img.src = reader.result as string;
        img.onload = () => {
          const newItem: ImageItem = {
            id: Math.random().toString(36).substr(2, 9),
            name: file.name,
            originalUrl: reader.result as string,
            maskLines: [],
            resultUrl: null,
            status: 'idle',
            width: img.width,
            height: img.height,
          };
          setImages(prev => [...prev, newItem]);
          setLoadedImages(prev => ({ ...prev, [newItem.id]: img }));
          if (currentIndex === -1) setCurrentIndex(0);
        };
      };
      reader.readAsDataURL(file);
    });
  };

  const handleMouseDown = (e: any) => {
    if (!currentImage || currentImage.resultUrl) return;
    setIsDrawing(true);
    const pos = e.target.getStage().getPointerPosition();
    
    const newImages = [...images];
    newImages[currentIndex].maskLines = [
      ...newImages[currentIndex].maskLines, 
      { points: [pos.x, pos.y], strokeWidth: brushSize }
    ];
    setImages(newImages);
  };

  const handleMouseMove = (e: any) => {
    if (!isDrawing || !currentImage || currentImage.resultUrl) return;
    const stage = e.target.getStage();
    const point = stage.getPointerPosition();
    
    const newImages = [...images];
    const lines = [...newImages[currentIndex].maskLines];
    let lastLine = { ...lines[lines.length - 1] };
    lastLine.points = lastLine.points.concat([point.x, point.y]);
    lines.splice(lines.length - 1, 1, lastLine);
    newImages[currentIndex].maskLines = lines;
    setImages(newImages);
  };

  const handleMouseUp = () => {
    setIsDrawing(false);
  };

  const processSingleImage = async (index: number) => {
    const imgItem = images[index];
    if (imgItem.maskLines.length === 0) return;

    setImages(prev => {
      const next = [...prev];
      next[index].status = 'processing';
      return next;
    });

    try {
      const originalBase64 = imgItem.originalUrl.split(',')[1];
      const maskCanvas = document.createElement('canvas');
      maskCanvas.width = imgItem.width;
      maskCanvas.height = imgItem.height;
      const ctx = maskCanvas.getContext('2d');
      
      if (ctx) {
        ctx.fillStyle = 'black';
        ctx.fillRect(0, 0, maskCanvas.width, maskCanvas.height);
        ctx.strokeStyle = 'white';
        ctx.lineJoin = 'round';
        ctx.lineCap = 'round';
        
        const scaleX = imgItem.width / stageSize.width;
        const scaleY = imgItem.height / stageSize.height;

        imgItem.maskLines.forEach(line => {
          ctx.lineWidth = line.strokeWidth * scaleX;
          ctx.beginPath();
          ctx.moveTo(line.points[0] * scaleX, line.points[1] * scaleY);
          for (let i = 2; i < line.points.length; i += 2) {
            ctx.lineTo(line.points[i] * scaleX, line.points[i+1] * scaleY);
          }
          ctx.stroke();
        });
      }

      const maskBase64 = maskCanvas.toDataURL('image/png').split(',')[1];
      const mimeType = imgItem.originalUrl.match(/data:(.*?);/)?.[1] || 'image/jpeg';

      const result = await removeObject(originalBase64, maskBase64, mimeType);
      
      setImages(prev => {
        const next = [...prev];
        next[index].resultUrl = result;
        next[index].status = 'completed';
        return next;
      });
    } catch (error) {
      setImages(prev => {
        const next = [...prev];
        next[index].status = 'error';
        return next;
      });
    }
  };

  const handleBatchProcess = async () => {
    setIsBatchProcessing(true);
    const pendingIndices = images
      .map((img, idx) => (img.status === 'idle' && img.maskLines.length > 0 ? idx : -1))
      .filter(idx => idx !== -1);

    for (const idx of pendingIndices) {
      await processSingleImage(idx);
    }
    setIsBatchProcessing(false);
  };

  const handleDownloadAll = async () => {
    const completedImages = images.filter(img => img.resultUrl);
    if (completedImages.length === 0) return;

    if (completedImages.length === 1) {
      const link = document.createElement('a');
      link.download = `erased-${completedImages[0].name}`;
      link.href = completedImages[0].resultUrl!;
      link.click();
      return;
    }

    const zip = new JSZip();
    completedImages.forEach((img, idx) => {
      const base64Data = img.resultUrl!.split(',')[1];
      zip.file(`erased-${img.name || `image-${idx}.png`}`, base64Data, { base64: true });
    });

    const content = await zip.generateAsync({ type: 'blob' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(content);
    link.download = 'magic-eraser-batch.zip';
    link.click();
  };

  const removeImage = (index: number) => {
    const newImages = images.filter((_, i) => i !== index);
    setImages(newImages);
    if (currentIndex >= newImages.length) {
      setCurrentIndex(newImages.length - 1);
    }
  };

  const handleUndo = () => {
    if (!currentImage) return;
    const newImages = [...images];
    newImages[currentIndex].maskLines = newImages[currentIndex].maskLines.slice(0, -1);
    setImages(newImages);
  };

  return (
    <div className="flex flex-col lg:flex-row gap-12 w-full max-w-[1400px] mx-auto min-h-[calc(100vh-160px)]">
      {/* Sidebar */}
      <aside className="w-full lg:w-[280px] flex-shrink-0 flex flex-col gap-10">
        {/* Brush Size Section */}
        <section className="space-y-4">
          <div className="flex items-center gap-2 text-[#8E8E8E]">
            <Settings2 size={14} />
            <h4 className="text-[10px] font-bold uppercase tracking-[0.15em]">Brush Size</h4>
          </div>
          <div className="space-y-3">
            {[20, 40, 60].map((size) => (
              <button
                key={size}
                onClick={() => setBrushSize(size)}
                className={`w-full flex items-center justify-between px-4 py-3 rounded-xl border transition-all ${
                  brushSize === size 
                  ? 'bg-[#141414] border-[#141414] text-white' 
                  : 'bg-white border-[#E5E5E2] text-[#141414] hover:border-[#141414]'
                }`}
              >
                <span className="text-sm font-medium">{size}px</span>
                <div className={`w-4 h-4 rounded-sm border ${brushSize === size ? 'border-white' : 'border-[#E5E5E2]'}`}></div>
              </button>
            ))}
            <div className="px-4 py-2 bg-white rounded-xl border border-[#E5E5E2] flex items-center gap-3">
              <input 
                type="range" 
                min="5" 
                max="150" 
                value={brushSize} 
                onChange={(e) => setBrushSize(parseInt(e.target.value))}
                className="flex-grow h-1 bg-[#E5E5E2] rounded-lg appearance-none cursor-pointer accent-[#141414]"
              />
              <span className="text-xs font-mono w-8 text-right">{brushSize}</span>
            </div>
          </div>
        </section>

        {/* Queue Section */}
        <section className="flex-grow flex flex-col gap-4">
          <div className="flex items-center gap-2 text-[#8E8E8E]">
            <Files size={14} />
            <h4 className="text-[11px] font-bold uppercase tracking-[0.15em]">Queue ({images.length})</h4>
          </div>

          <div className="flex flex-col gap-3">
            {images.length === 0 ? (
              <div className="h-32 border border-dashed border-[#D1D1D1] rounded-[20px] flex items-center justify-center bg-[#F9F9F7]">
                <p className="text-sm text-[#B1B1B1]">Queue is empty</p>
              </div>
            ) : (
              <div className="grid grid-cols-2 lg:grid-cols-1 gap-2 max-h-[400px] overflow-y-auto pr-2 custom-scrollbar">
                {images.map((img, idx) => (
                  <div 
                    key={img.id}
                    onClick={() => setCurrentIndex(idx)}
                    className={`group relative aspect-video rounded-xl overflow-hidden cursor-pointer border-2 transition-all ${
                      currentIndex === idx ? 'border-[#141414] ring-4 ring-[#141414]/5' : 'border-transparent hover:border-[#141414]/20'
                    }`}
                  >
                    <img 
                      src={img.originalUrl} 
                      alt={img.name} 
                      className="w-full h-full object-cover"
                    />
                    {img.status === 'processing' && (
                      <div className="absolute inset-0 bg-white/60 flex items-center justify-center">
                        <Loader2 size={16} className="text-[#141414] animate-spin" />
                      </div>
                    )}
                    {img.status === 'completed' && (
                      <div className="absolute top-2 right-2 bg-emerald-500 text-white rounded-full p-0.5 shadow-sm">
                        <CheckCircle2 size={12} />
                      </div>
                    )}
                    <button 
                      onClick={(e) => { e.stopPropagation(); removeImage(idx); }}
                      className="absolute top-2 left-2 bg-[#141414]/80 text-white rounded-full p-1 opacity-0 group-hover:opacity-100 transition-opacity"
                    >
                      <X size={10} />
                    </button>
                  </div>
                ))}
              </div>
            )}

            <label className="w-full h-[60px] border-2 border-dashed border-[#D1D1D1] rounded-[20px] flex items-center justify-center gap-2 text-[#B1B1B1] hover:border-[#141414] hover:text-[#141414] transition-all cursor-pointer bg-transparent">
              <Upload size={18} />
              <span className="text-lg font-medium">Add Images</span>
              <input type="file" className="hidden" accept="image/*" multiple onChange={handleImageUpload} />
            </label>
          </div>
        </section>

        {/* Global Actions */}
        {images.length > 0 && (
          <div className="flex flex-col gap-2 pt-4 border-t border-[#E5E5E2]">
            <button 
              onClick={handleBatchProcess}
              disabled={isBatchProcessing || !images.some(img => img.status === 'idle' && img.maskLines.length > 0)}
              className="w-full flex items-center justify-center gap-2 py-3 bg-[#141414] text-white rounded-xl font-bold text-xs uppercase tracking-widest hover:bg-zinc-800 disabled:bg-zinc-200 disabled:text-zinc-400 transition-all active:scale-[0.98]"
            >
              {isBatchProcessing ? <Loader2 size={14} className="animate-spin" /> : <Wand2 size={14} />}
              <span>Process All</span>
            </button>
            <button 
              onClick={handleDownloadAll}
              disabled={!images.some(img => img.resultUrl)}
              className="w-full flex items-center justify-center gap-2 py-3 border-2 border-[#141414] text-[#141414] rounded-xl font-bold text-xs uppercase tracking-widest hover:bg-[#141414] hover:text-white disabled:border-zinc-200 disabled:text-zinc-400 transition-all active:scale-[0.98]"
            >
              <Download size={14} />
              <span>Download Zip</span>
            </button>
          </div>
        )}
      </aside>

      {/* Main Editor */}
      <div 
        ref={containerRef}
        className="flex-grow relative bg-white rounded-[32px] border-2 border-dashed border-[#E5E5E2] flex items-center justify-center overflow-hidden min-h-[600px]"
      >
        {!currentImage ? (
          <div className="flex flex-col items-center gap-4 text-center">
            <Maximize2 size={48} className="text-[#D1D1D1] mb-2" strokeWidth={1.5} />
            <p className="text-lg text-[#B1B1B1] mb-4">Select an image from the queue to edit</p>
            <label className="inline-flex items-center gap-2 px-8 py-3.5 bg-[#141414] text-white rounded-[12px] font-medium text-base hover:bg-zinc-800 transition-all cursor-pointer active:scale-95 shadow-sm">
              <Upload size={20} />
              <span>Upload Images</span>
              <input type="file" className="hidden" accept="image/*" multiple onChange={handleImageUpload} />
            </label>
          </div>
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center p-12">
            <div className="relative group">
              <div className="relative shadow-2xl rounded-2xl overflow-hidden bg-[#F5F5F2]">
                {currentImage.resultUrl ? (
                  <img 
                    src={currentImage.resultUrl} 
                    alt="Result" 
                    className="block"
                    style={{ width: stageSize.width, height: stageSize.height }}
                  />
                ) : (
                  <Stage
                    width={stageSize.width}
                    height={stageSize.height}
                    onMouseDown={handleMouseDown}
                    onMouseMove={handleMouseMove}
                    onMouseUp={handleMouseUp}
                    onTouchStart={handleMouseDown}
                    onTouchMove={handleMouseMove}
                    onTouchEnd={handleMouseUp}
                    ref={stageRef}
                  >
                    <Layer>
                      <KonvaImage 
                        image={loadedImages[currentImage.id]} 
                        width={stageSize.width} 
                        height={stageSize.height} 
                      />
                    </Layer>
                    <Layer opacity={0.6}>
                      {currentImage.maskLines.map((line, i) => (
                        <Line
                          key={i}
                          points={line.points}
                          stroke="#ef4444"
                          strokeWidth={line.strokeWidth}
                          tension={0.5}
                          lineCap="round"
                          lineJoin="round"
                          globalCompositeOperation="source-over"
                        />
                      ))}
                    </Layer>
                  </Stage>
                )}
                
                {currentImage.status === 'processing' && (
                  <div className="absolute inset-0 bg-white/60 backdrop-blur-[2px] flex flex-col items-center justify-center z-50">
                    <div className="w-12 h-12 bg-[#141414] rounded-xl flex items-center justify-center animate-pulse">
                      <Wand2 size={24} className="text-white" />
                    </div>
                    <p className="mt-4 text-[10px] font-bold uppercase tracking-widest text-[#141414]">Erasing...</p>
                  </div>
                )}
              </div>

              {/* Editor Controls Overlay */}
              {!currentImage.resultUrl && !isBatchProcessing && (
                <div className="absolute -bottom-16 left-1/2 -translate-x-1/2 flex items-center gap-2 bg-white px-4 py-2 rounded-2xl border border-[#E5E5E2] shadow-xl">
                  <button 
                    onClick={handleUndo}
                    disabled={currentImage.maskLines.length === 0}
                    className="p-2 hover:bg-zinc-100 rounded-lg text-[#141414] disabled:opacity-30 transition-colors"
                    title="Undo"
                  >
                    <Undo size={18} />
                  </button>
                  <div className="w-px h-4 bg-[#E5E5E2]"></div>
                  <button 
                    onClick={() => processSingleImage(currentIndex)}
                    disabled={currentImage.maskLines.length === 0}
                    className="flex items-center gap-2 px-4 py-1.5 bg-[#141414] text-white rounded-lg text-[10px] font-bold uppercase tracking-widest hover:bg-zinc-800 disabled:bg-zinc-200 transition-all"
                  >
                    <Eraser size={14} />
                    <span>Erase</span>
                  </button>
                </div>
              )}

              {currentImage.resultUrl && (
                <div className="absolute -bottom-16 left-1/2 -translate-x-1/2 flex items-center gap-2 bg-white px-4 py-2 rounded-2xl border border-[#E5E5E2] shadow-xl">
                  <button 
                    onClick={() => {
                      const next = [...images];
                      next[currentIndex].resultUrl = null;
                      next[currentIndex].status = 'idle';
                      setImages(next);
                    }}
                    className="px-4 py-1.5 text-[10px] font-bold uppercase tracking-widest text-[#141414] hover:bg-zinc-50 rounded-lg transition-colors"
                  >
                    Edit Again
                  </button>
                  <div className="w-px h-4 bg-[#E5E5E2]"></div>
                  <button 
                    onClick={() => {
                      const link = document.createElement('a');
                      link.download = `erased-${currentImage.name}`;
                      link.href = currentImage.resultUrl!;
                      link.click();
                    }}
                    className="flex items-center gap-2 px-4 py-1.5 bg-emerald-600 text-white rounded-lg text-[10px] font-bold uppercase tracking-widest hover:bg-emerald-700 transition-all"
                  >
                    <Download size={14} />
                    <span>Download</span>
                  </button>
                </div>
              )}
            </div>

            {/* Pagination */}
            {images.length > 1 && (
              <div className="absolute bottom-8 flex items-center gap-4">
                <button 
                  onClick={() => setCurrentIndex(prev => (prev > 0 ? prev - 1 : images.length - 1))}
                  className="p-2 hover:bg-zinc-100 rounded-full text-[#8E8E8E] transition-colors"
                >
                  <ChevronLeft size={20} />
                </button>
                <span className="text-[10px] font-bold text-[#8E8E8E] uppercase tracking-widest">
                  {currentIndex + 1} / {images.length}
                </span>
                <button 
                  onClick={() => setCurrentIndex(prev => (prev < images.length - 1 ? prev + 1 : 0))}
                  className="p-2 hover:bg-zinc-100 rounded-full text-[#8E8E8E] transition-colors"
                >
                  <ChevronRight size={20} />
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
