import React, { useRef, useState } from 'react';
import { Camera, Check, Link2, Loader2, Trash2, Upload, X } from 'lucide-react';
import { OperatorAvatar } from './OpenClawArt';

const ALLOWED_IMAGE_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
  'image/gif',
]);

const MAX_UPLOAD_BYTES = 8 * 1024 * 1024;
const OUTPUT_SIZE = 320;
const MAX_URL_LENGTH = 1000;

function isValidImageUrl(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > MAX_URL_LENGTH) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function cropAndResizeToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = OUTPUT_SIZE;
        canvas.height = OUTPUT_SIZE;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          URL.revokeObjectURL(objectUrl);
          reject(new Error('Could not initialize image canvas.'));
          return;
        }
        const side = Math.min(img.naturalWidth, img.naturalHeight);
        const sx = (img.naturalWidth - side) / 2;
        const sy = (img.naturalHeight - side) / 2;
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(img, sx, sy, side, side, 0, 0, OUTPUT_SIZE, OUTPUT_SIZE);

        let dataUrl = canvas.toDataURL('image/webp', 0.86);
        if (!dataUrl.startsWith('data:image/webp')) {
          dataUrl = canvas.toDataURL('image/jpeg', 0.88);
        }
        URL.revokeObjectURL(objectUrl);
        resolve(dataUrl);
      } catch (err) {
        URL.revokeObjectURL(objectUrl);
        reject(err instanceof Error ? err : new Error('Failed to process image.'));
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Could not read the selected image file.'));
    };
    img.src = objectUrl;
  });
}

interface OperatorPhotoCardProps {
  operatorName: string;
  operatorRole: string;
  photoUrl?: string;
  savedPhotoUrl?: string;
  onChange: (nextPhoto: string) => void;
}

export function OperatorPhotoCard({
  operatorName,
  operatorRole,
  photoUrl = '',
  savedPhotoUrl = '',
  onChange,
}: OperatorPhotoCardProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [showUrlInput, setShowUrlInput] = useState(false);
  const [urlDraft, setUrlDraft] = useState('');
  const [error, setError] = useState<string | null>(null);

  const hasPhoto = Boolean(photoUrl.trim());
  const isDirty = photoUrl.trim() !== savedPhotoUrl.trim();

  const processFile = async (file: File) => {
    setError(null);
    if (!ALLOWED_IMAGE_TYPES.has(file.type.toLowerCase())) {
      setError('Please select a PNG, JPG, WebP, or GIF image.');
      return;
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      setError('Image is too large. Please choose a file under 8 MB.');
      return;
    }
    setProcessing(true);
    try {
      const dataUrl = await cropAndResizeToDataUrl(file);
      onChange(dataUrl);
      setShowUrlInput(false);
      setUrlDraft('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to process image.');
    } finally {
      setProcessing(false);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (file) {
      void processFile(file);
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      void processFile(file);
    }
  };

  const handleApplyUrl = () => {
    setError(null);
    const trimmed = urlDraft.trim();
    if (!isValidImageUrl(trimmed)) {
      setError('Enter a valid https:// or http:// image URL.');
      return;
    }
    onChange(trimmed);
    setShowUrlInput(false);
    setUrlDraft('');
  };

  const openFilePicker = () => {
    setError(null);
    fileInputRef.current?.click();
  };

  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        if (!dragging) setDragging(true);
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node)) {
          setDragging(false);
        }
      }}
      onDrop={handleDrop}
      className={`relative rounded-2xl p-4 sm:p-5 transition-colors border ${
        dragging
          ? 'bg-sky-500/10 border-dashed border-sky-400'
          : 'bg-gradient-to-br from-[#081736]/95 via-[#06122b]/95 to-[#091a3d]/90 border-sky-400/20'
      }`}
    >
      <input
        ref={fileInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/gif"
        onChange={handleFileChange}
        className="sr-only"
        aria-label="Upload operator photo"
      />

      <div className="flex flex-col md:flex-row md:items-center justify-between gap-5">
        {/* Left: Avatar frame + controls */}
        <div className="flex flex-col sm:flex-row sm:items-center gap-4 min-w-0">
          {/* Interactive circular photo frame */}
          <div className="relative group w-[88px] h-[88px] shrink-0">
            <div
              className="absolute -inset-1 rounded-full bg-gradient-to-tr from-sky-500/45 via-cyan-400/25 to-indigo-500/45 blur-[6px] opacity-80 group-hover:opacity-100 transition-opacity pointer-events-none"
              aria-hidden="true"
            />
            <button
              type="button"
              onClick={openFilePicker}
              disabled={processing}
              aria-label="Change operator photo"
              className="relative w-[88px] h-[88px] rounded-full overflow-hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
            >
              <OperatorAvatar
                name={operatorName}
                photoUrl={photoUrl}
                sizeClassName="w-[88px] h-[88px] text-2xl"
                ringClassName="ring-2 ring-sky-300/45 shadow-lg shadow-sky-950/60"
              />
              <span className="absolute inset-0 rounded-full bg-[#040c1f]/65 opacity-0 group-hover:opacity-100 transition-opacity flex flex-col items-center justify-center gap-1 text-[10.5px] font-semibold text-white">
                {processing ? (
                  <Loader2 className="w-5 h-5 animate-spin text-sky-300" />
                ) : (
                  <>
                    <Camera className="w-4 h-4 text-sky-300" />
                    <span>Change</span>
                  </>
                )}
              </span>
            </button>
            <button
              type="button"
              onClick={openFilePicker}
              disabled={processing}
              title="Upload photo"
              aria-label="Upload operator photo"
              className="absolute -bottom-0.5 -right-0.5 w-7 h-7 rounded-full bg-gradient-to-br from-sky-400 to-blue-600 text-white border-2 border-[#07142e] shadow-md flex items-center justify-center hover:brightness-110 transition-transform active:scale-95 disabled:opacity-60"
            >
              {processing ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Camera className="w-3.5 h-3.5" />
              )}
            </button>
          </div>

          {/* Copy + action buttons */}
          <div className="min-w-0 space-y-2.5">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <label className="text-xs font-semibold text-white">Photo</label>
                {isDirty && (
                  <span className="text-[10.5px] font-medium text-amber-300">
                    Unsaved — click Save Account
                  </span>
                )}
              </div>
              <p className="text-[11.5px] text-slate-400 mt-0.5 leading-relaxed">
                Drop an image here or upload a portrait. Shown in the header bar and Command Deck.
                PNG, JPG, WebP, or GIF &middot; auto-cropped square.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={openFilePicker}
                disabled={processing}
                className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-gradient-to-r from-blue-600 to-sky-500 text-white hover:brightness-110 disabled:opacity-60 inline-flex items-center gap-1.5 transition-all"
              >
                {processing ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Upload className="w-3.5 h-3.5" />
                )}
                {hasPhoto ? 'Replace Photo' : 'Upload Photo'}
              </button>

              <button
                type="button"
                onClick={() => {
                  setError(null);
                  setShowUrlInput((prev) => !prev);
                  setUrlDraft(
                    photoUrl.startsWith('http://') || photoUrl.startsWith('https://')
                      ? photoUrl
                      : ''
                  );
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium border inline-flex items-center gap-1.5 transition-colors ${
                  showUrlInput
                    ? 'bg-sky-500/20 border-sky-400/50 text-sky-200'
                    : 'bg-[#07122a] border-white/15 text-slate-200 hover:border-sky-400/40 hover:text-white'
                }`}
              >
                <Link2 className="w-3.5 h-3.5" />
                Paste URL
              </button>

              {hasPhoto && (
                <button
                  type="button"
                  onClick={() => {
                    setError(null);
                    onChange('');
                  }}
                  className="px-2.5 py-1.5 rounded-lg text-xs font-medium text-rose-300 border border-rose-400/25 bg-rose-500/10 hover:bg-rose-500/20 inline-flex items-center gap-1.5 transition-colors"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Remove
                </button>
              )}
            </div>

            {showUrlInput && (
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 pt-1 max-w-md">
                <input
                  type="url"
                  value={urlDraft}
                  onChange={(e) => setUrlDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleApplyUrl();
                    } else if (e.key === 'Escape') {
                      setShowUrlInput(false);
                      setError(null);
                    }
                  }}
                  placeholder="https://example.com/photo.jpg"
                  className="flex-1 min-w-0 px-3 py-1.5 rounded-lg bg-[#050e21] border border-white/15 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-sky-400"
                />
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={handleApplyUrl}
                    className="px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-sky-500/20 border border-sky-400/40 text-sky-200 hover:bg-sky-500/30 inline-flex items-center gap-1"
                  >
                    <Check className="w-3.5 h-3.5" />
                    Apply
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowUrlInput(false);
                      setError(null);
                    }}
                    aria-label="Cancel URL input"
                    className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/[0.06]"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            )}

            {error && (
              <p role="alert" className="text-[11px] font-medium text-rose-300">
                {error}
              </p>
            )}
          </div>
        </div>

        {/* Right: Live header chip preview */}
        <div className="hidden lg:flex flex-col items-end gap-1.5 shrink-0">
          <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
            Header Preview
          </span>
          <div className="flex items-center gap-2.5 pl-1 pr-3 py-1 rounded-full bg-[#050e21]/90 border border-white/15 shadow-inner">
            <OperatorAvatar name={operatorName} photoUrl={photoUrl} />
            <div className="text-left leading-tight max-w-[140px]">
              <div className="text-xs font-semibold text-white truncate">
                {operatorName || 'Operator'}
              </div>
              {operatorRole && (
                <div className="text-[10.5px] text-slate-300 truncate">{operatorRole}</div>
              )}
            </div>
          </div>
        </div>
      </div>

      {dragging && (
        <div className="pointer-events-none absolute inset-0 rounded-2xl bg-sky-500/10 flex items-center justify-center">
          <span className="px-3.5 py-1.5 rounded-lg bg-[#050e21]/90 border border-sky-400/50 text-xs font-semibold text-sky-200 shadow-lg">
            Drop image to set operator photo
          </span>
        </div>
      )}
    </div>
  );
}
