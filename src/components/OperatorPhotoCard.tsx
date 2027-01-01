import React, { useRef, useState } from 'react';
import { Camera, Loader2 } from 'lucide-react';
import { OperatorAvatar } from './OpenClawArt';

export const ALLOWED_IMAGE_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
  'image/gif',
]);

export const MAX_UPLOAD_BYTES = 8 * 1024 * 1024;
const OUTPUT_SIZE = 320;

export function cropAndResizeToDataUrl(file: File): Promise<string> {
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
  photoUrl = '',
  savedPhotoUrl = '',
  onChange,
}: OperatorPhotoCardProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);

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

      <div className="flex flex-col items-center justify-center gap-2 py-1">
        {/* Interactive circular photo frame */}
        <div className="relative group w-[96px] h-[96px] shrink-0">
          <div
            className="absolute -inset-1 rounded-full bg-gradient-to-tr from-sky-500/45 via-cyan-400/25 to-indigo-500/45 blur-[6px] opacity-80 group-hover:opacity-100 transition-opacity pointer-events-none"
            aria-hidden="true"
          />
          <button
            type="button"
            onClick={openFilePicker}
            disabled={processing}
            aria-label="Change operator photo"
            className="relative w-[96px] h-[96px] rounded-full overflow-hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
          >
            <OperatorAvatar
              name={operatorName}
              photoUrl={photoUrl}
              sizeClassName="w-[96px] h-[96px] text-2xl"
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

        {isDirty && (
          <span className="text-[10.5px] font-medium text-amber-300">
            Unsaved — click Save Account
          </span>
        )}

        {error && (
          <p role="alert" className="text-[11px] font-medium text-rose-300">
            {error}
          </p>
        )}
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
