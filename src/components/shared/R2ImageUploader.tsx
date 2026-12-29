"use client";

import React, { useRef, useState } from "react";
import { Camera, ImagePlus, Loader2, Trash2 } from "lucide-react";
import { uploadImageToR2 } from "@/lib/r2/upload-client";
import type { UploadFolder } from "@/lib/r2/presign";

interface R2ImageUploaderProps {
  folder: UploadFolder;
  images: string[];
  onChange: (urls: string[]) => void;
  maxFiles?: number;
  allowCamera?: boolean;
  label?: string;
  compact?: boolean;
}

export function R2ImageUploader({
  folder,
  images,
  onChange,
  maxFiles = 6,
  allowCamera = false,
  label,
  compact = false,
}: R2ImageUploaderProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");

  async function handleFiles(files: FileList | null) {
    if (!files || files.length === 0) return;
    setError("");
    const remaining = Math.max(0, maxFiles - images.length);
    const list = Array.from(files).slice(0, remaining);
    if (list.length === 0) {
      setError(`Tối đa ${maxFiles} ảnh.`);
      return;
    }

    setUploading(true);
    try {
      const uploaded: string[] = [];
      for (const file of list) {
        const url = await uploadImageToR2(file, folder);
        uploaded.push(url);
      }
      onChange([...images, ...uploaded]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Tải ảnh thất bại.");
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
      if (cameraInputRef.current) cameraInputRef.current.value = "";
    }
  }

  function removeAt(idx: number) {
    onChange(images.filter((_, i) => i !== idx));
  }

  return (
    <div className="space-y-2">
      {label && (
        <div className="flex items-center justify-between">
          <label className="text-sm font-semibold text-slate-700">{label}</label>
          <span className="text-xs text-slate-500">
            {images.length}/{maxFiles} ảnh (R2)
          </span>
        </div>
      )}

      {images.length > 0 && (
        <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
          {images.map((url, idx) => (
            <div
              key={`${url}-${idx}`}
              className="relative group aspect-square rounded-xl overflow-hidden border border-slate-200 bg-slate-100"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={url}
                alt={`Ảnh ${idx + 1}`}
                className="w-full h-full object-cover"
              />
              <button
                type="button"
                onClick={() => removeAt(idx)}
                className="absolute top-1.5 right-1.5 bg-red-600/90 text-white p-1.5 rounded-full shadow hover:bg-red-700"
                title="Xóa ảnh"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}

      {images.length < maxFiles && (
        <div className="flex flex-wrap gap-2">
          {allowCamera && (
            <>
              <input
                ref={cameraInputRef}
                type="file"
                accept="image/*"
                capture="environment"
                className="hidden"
                onChange={(e) => handleFiles(e.target.files)}
              />
              <button
                type="button"
                disabled={uploading}
                onClick={() => cameraInputRef.current?.click()}
                className={`inline-flex items-center justify-center gap-2 rounded-xl border border-brand-200 bg-brand-50 text-brand-700 font-semibold hover:bg-brand-100 active:scale-[0.99] transition disabled:opacity-50 ${
                  compact ? "px-3 py-2 text-xs" : "px-4 py-2.5 text-sm flex-1 sm:flex-none"
                }`}
              >
                {uploading ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Camera className="w-4 h-4" />
                )}
                Chụp camera
              </button>
            </>
          )}

          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            multiple={maxFiles > 1}
            className="hidden"
            onChange={(e) => handleFiles(e.target.files)}
          />
          <button
            type="button"
            disabled={uploading}
            onClick={() => fileInputRef.current?.click()}
            className={`inline-flex items-center justify-center gap-2 rounded-xl border border-dashed border-slate-300 bg-white text-slate-700 font-medium hover:border-brand-400 hover:text-brand-600 transition disabled:opacity-50 ${
              compact ? "px-3 py-2 text-xs" : "px-4 py-2.5 text-sm flex-1 sm:flex-none"
            }`}
          >
            {uploading ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <ImagePlus className="w-4 h-4" />
            )}
            {uploading ? "Đang tải lên R2..." : "Chọn ảnh từ máy"}
          </button>
        </div>
      )}

      {error && (
        <p className="text-xs text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-1.5">
          {error}
        </p>
      )}
    </div>
  );
}
