"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { MealType } from "@/types/domain";

const MAX_EDGE = 1600;
const TARGET_OUTPUT_BYTES = 700 * 1024;
const MAX_SOURCE_BYTES = 50 * 1024 * 1024;

export function scaledImageDimensions(width: number, height: number): { width: number; height: number } {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width < 1 || height < 1) throw new Error("画像サイズが正しくありません");
  const scale = Math.min(1, MAX_EDGE / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

type DecodedImage = { source: CanvasImageSource; width: number; height: number; close: () => void };

async function loadImage(file: File): Promise<DecodedImage> {
  if (typeof createImageBitmap === "function") {
    try {
      const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
      return { source: bitmap, width: bitmap.width, height: bitmap.height, close: () => bitmap.close() };
    } catch {
      // Safari can decode an iPhone HEIC/HEIF file through <img> even when
      // createImageBitmap does not support that container.
    }
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.decoding = "async";
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve();
      image.onerror = () => reject(new Error("この写真を読み込めませんでした"));
      image.src = objectUrl;
    });
    return { source: image, width: image.naturalWidth, height: image.naturalHeight, close: () => URL.revokeObjectURL(objectUrl) };
  } catch (error) {
    URL.revokeObjectURL(objectUrl);
    throw error;
  }
}

async function canvasBlob(canvas: HTMLCanvasElement, type: string, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error("画像を圧縮できませんでした")), type, quality));
}

export async function compressMealPhoto(file: File): Promise<{ blob: Blob; width: number; height: number }> {
  if (file.type && !file.type.startsWith("image/")) throw new Error("画像ファイルを選択してください");
  if (file.size < 1 || file.size > MAX_SOURCE_BYTES) throw new Error("写真のサイズが大きすぎるか、空のファイルです");
  const image = await loadImage(file);
  let { width, height } = scaledImageDimensions(image.width, image.height);
  let quality = 0.82;
  let blob: Blob;
  try {
    do {
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const context = canvas.getContext("2d");
      if (!context) throw new Error("画像を処理できませんでした");
      context.drawImage(image.source, 0, 0, width, height);
      blob = await canvasBlob(canvas, "image/jpeg", quality);
      if (blob.size <= TARGET_OUTPUT_BYTES) return { blob, width, height };
      quality -= 0.12;
      if (quality < 0.38) {
        width = Math.max(1, Math.round(width * 0.8));
        height = Math.max(1, Math.round(height * 0.8));
        quality = 0.78;
      }
    } while (width > 320 || height > 320);
    throw new Error("写真を自動処理できませんでした。別の写真をお試しください");
  } finally {
    image.close();
  }
}

export function MealPhotoEditor({ date, mealType, label, hasPhoto, editable }: { date: string; mealType: MealType; label: string; hasPhoto: boolean; editable: boolean }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const [present, setPresent] = useState(hasPhoto);
  const [version, setVersion] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [expanded, setExpanded] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const endpoint = `/api/meal-photos/${date}/${mealType}`;

  useEffect(() => {
    if (!expanded) return;
    closeButton.current?.focus();
    const closeOnEscape = (event: KeyboardEvent) => { if (event.key === "Escape") setExpanded(false); };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [expanded]);

  if (!editable && !hasPhoto) return null;

  async function upload(file: File) {
    setBusy(true); setError("");
    try {
      const compressed = await compressMealPhoto(file);
      const form = new FormData();
      form.set("photo", compressed.blob, "meal-photo.jpg");
      form.set("width", String(compressed.width)); form.set("height", String(compressed.height));
      const response = await fetch(endpoint, { method: "POST", body: form });
      if (!response.ok) throw new Error((await response.json()).error ?? "写真を保存できませんでした");
      setPresent(true); setVersion(Date.now());
      router.refresh();
    } catch (reason) { setError(reason instanceof Error ? reason.message : "写真を保存できませんでした"); }
    finally { setBusy(false); if (input.current) input.current.value = ""; }
  }

  async function remove() {
    setBusy(true); setError("");
    try {
      const response = await fetch(endpoint, { method: "DELETE" });
      if (!response.ok) throw new Error((await response.json()).error ?? "写真を削除できませんでした");
      setPresent(false); setExpanded(false); setConfirming(false);
      router.refresh();
    } catch (reason) { setError(reason instanceof Error ? reason.message : "写真を削除できませんでした"); }
    finally { setBusy(false); }
  }

  return <div className="meal-photo">
    {present && <button type="button" className="meal-photo-preview" onClick={() => setExpanded(true)} aria-label={`${label}の写真を拡大`}>
      {/* eslint-disable-next-line @next/next/no-img-element -- authenticated dynamic route is not an optimizer source */}
      <img src={`${endpoint}?v=${version}`} alt={`${label}の食事写真`} />
    </button>}
    {editable && <div className="meal-photo-actions">
      <label className="small-button photo-picker">{busy ? "処理中…" : present ? "写真を変更" : "写真を追加"}<input ref={input} type="file" accept="image/*,.heic,.heif" disabled={busy} onChange={(event) => { const file=event.target.files?.[0]; if(file) void upload(file); }} /></label>
      {present && !confirming && <button type="button" className="danger-button" disabled={busy} onClick={() => setConfirming(true)}>写真を削除</button>}
      {present && confirming && <span className="photo-delete-confirm" role="group" aria-label={`${label}の写真削除確認`}><span>削除しますか？</span><button type="button" className="text-button" disabled={busy} onClick={() => setConfirming(false)}>キャンセル</button><button type="button" className="danger-button" disabled={busy} onClick={() => void remove()}>{busy ? "削除中…" : "削除する"}</button></span>}
    </div>}
    {error && <p className="photo-error" role="alert">{error}</p>}
    {expanded && present && <div className="photo-lightbox" role="dialog" aria-modal="true" aria-label={`${label}の写真プレビュー`} onClick={() => setExpanded(false)}>
      <button ref={closeButton} type="button" aria-label="プレビューを閉じる" onClick={() => setExpanded(false)}>×</button>
      {/* eslint-disable-next-line @next/next/no-img-element -- authenticated dynamic route is not an optimizer source */}
      <img src={`${endpoint}?v=${version}`} alt={`${label}の食事写真（拡大）`} onClick={(event) => event.stopPropagation()} />
    </div>}
  </div>;
}
