import React, { useState, useRef, useEffect } from 'react';
import { Upload, X, CheckCircle2, Loader2, Cloud, AlertCircle, Link as LinkIcon } from 'lucide-react';
import { API_BASE } from '../lib/api';

interface ImageUploadWidgetProps {
  currentImageUrl?: string;
  onUploadSuccess: (url: string) => void;
  onRemove?: () => void;
  label?: string;
  folder?: string;
  aspectClass?: string;
  allowUrlPaste?: boolean;
  className?: string;
}

export const ImageUploadWidget: React.FC<ImageUploadWidgetProps> = ({
  currentImageUrl,
  onUploadSuccess,
  onRemove,
  label = 'Image',
  folder = 'venues',
  aspectClass = 'aspect-video max-h-44',
  allowUrlPaste = true,
  className = '',
}) => {
  const [isUploading, setIsUploading] = useState(false);
  const [dragActive, setDragActive] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string>(currentImageUrl || '');
  const [provider, setProvider] = useState<'cloudinary' | 'local' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showUrlInput, setShowUrlInput] = useState(false);
  const [pastedUrl, setPastedUrl] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (currentImageUrl !== undefined) {
      setPreviewUrl(currentImageUrl);
    }
  }, [currentImageUrl]);

  const handleFile = async (file: File) => {
    if (!file.type.startsWith('image/')) {
      setError('Please select a valid image (JPEG, PNG, WebP, GIF, SVG).');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setError('Image exceeds 10MB limit.');
      return;
    }

    setError(null);
    setIsUploading(true);
    try {
      const token = localStorage.getItem('bwc_token');
      const formData = new FormData();
      formData.append('file', file);
      formData.append('folder', folder);

      const res = await fetch(`${API_BASE}/uploads`, {
        method: 'POST',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        body: formData,
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || `Upload failed (${res.status})`);
      }

      const url = data.asset?.url || data.url;
      const uploadProvider = data.asset?.provider || data.provider || 'cloudinary';
      if (typeof url === 'string' && url.trim()) {
        setPreviewUrl(url);
        setProvider(uploadProvider);
        onUploadSuccess(url);
      } else {
        throw new Error('Upload succeeded but returned no URL.');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Image upload failed');
    } finally {
      setIsUploading(false);
    }
  };

  const handleDrag = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === 'dragenter' || e.type === 'dragover') setDragActive(true);
    else if (e.type === 'dragleave') setDragActive(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    if (e.dataTransfer.files?.[0]) {
      void handleFile(e.dataTransfer.files[0]);
    }
  };

  const handleRemove = () => {
    setPreviewUrl('');
    setProvider(null);
    setError(null);
    if (onRemove) onRemove();
    else onUploadSuccess('');
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleApplyPastedUrl = () => {
    const clean = pastedUrl.trim();
    if (!clean) return;
    setPreviewUrl(clean);
    onUploadSuccess(clean);
    setPastedUrl('');
    setShowUrlInput(false);
    setError(null);
  };

  return (
    <div className={`space-y-1.5 ${className}`}>
      <div className="flex items-center justify-between gap-2">
        {label && <label className="block text-xs font-semibold text-slate-300">{label}</label>}
        {allowUrlPaste && (
          <button
            type="button"
            onClick={() => setShowUrlInput((prev) => !prev)}
            className="text-[11px] text-cyan-400 hover:text-cyan-300 inline-flex items-center gap-1"
          >
            <LinkIcon className="w-3 h-3" />
            {showUrlInput ? 'Hide URL' : 'Paste URL'}
          </button>
        )}
      </div>

      {showUrlInput && (
        <div className="flex gap-1.5">
          <input
            type="url"
            value={pastedUrl}
            onChange={(e) => setPastedUrl(e.target.value)}
            placeholder="https://images.unsplash.com/..."
            className="flex-1 px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-xs text-white focus:outline-none focus:border-emerald-500"
          />
          <button
            type="button"
            onClick={handleApplyPastedUrl}
            className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold"
          >
            Use
          </button>
        </div>
      )}

      {previewUrl ? (
        <div
          className={`relative group rounded-xl overflow-hidden border border-slate-700 bg-slate-950 flex items-center justify-center ${aspectClass}`}
        >
          <img
            src={previewUrl}
            alt={label}
            className="w-full h-full object-cover"
          />
          <div className="absolute top-2 left-2 flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-950/85 text-emerald-400 border border-emerald-500/30">
            {provider === 'cloudinary' || previewUrl.includes('cloudinary') ? (
              <>
                <Cloud className="w-3 h-3 text-cyan-400" />
                <span>Cloudinary CDN</span>
              </>
            ) : (
              <>
                <CheckCircle2 className="w-3 h-3 text-emerald-400" />
                <span>Ready</span>
              </>
            )}
          </div>
          <div className="absolute inset-0 bg-slate-950/70 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-2">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-white rounded-lg text-xs font-semibold border border-slate-600"
            >
              Replace
            </button>
            <button
              type="button"
              onClick={handleRemove}
              className="p-1.5 bg-rose-600/85 hover:bg-rose-500 text-white rounded-lg"
              title="Remove image"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      ) : (
        <div
          onDragEnter={handleDrag}
          onDragLeave={handleDrag}
          onDragOver={handleDrag}
          onDrop={handleDrop}
          onClick={() => fileInputRef.current?.click()}
          className={`border-2 border-dashed rounded-xl p-4 text-center cursor-pointer transition-all ${
            dragActive
              ? 'border-emerald-500 bg-emerald-500/10'
              : 'border-slate-800 hover:border-slate-700 bg-slate-950/60 hover:bg-slate-900/80'
          }`}
        >
          {isUploading ? (
            <div className="flex flex-col items-center justify-center gap-1.5 py-2">
              <Loader2 className="w-5 h-5 animate-spin text-emerald-400" />
              <span className="text-[11px] text-slate-300">Uploading to Cloudinary...</span>
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center gap-1.5 py-1">
              <Upload className="w-5 h-5 text-slate-400" />
              <span className="text-xs font-semibold text-slate-200">
                Click or drag image to upload
              </span>
              <span className="text-[10px] text-slate-500">PNG, JPG, WebP up to 10MB</span>
            </div>
          )}
        </div>
      )}

      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void handleFile(f);
        }}
      />

      {error && (
        <div className="flex items-center gap-1.5 text-[11px] text-rose-400">
          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
          <span>{error}</span>
        </div>
      )}
    </div>
  );
};
