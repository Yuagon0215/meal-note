import { afterEach, describe, expect, it, vi } from "vitest";
import { compressMealPhoto, scaledImageDimensions } from "@/components/meal-photo-editor";

afterEach(() => vi.unstubAllGlobals());

describe("meal photo client compression", () => {
  it("keeps small images at their original size", () => {
    expect(scaledImageDimensions(1200, 800)).toEqual({ width: 1200, height: 800 });
  });

  it("limits the long edge to 1600px while preserving aspect ratio", () => {
    expect(scaledImageDimensions(2400, 1600)).toEqual({ width: 1600, height: 1067 });
    expect(scaledImageDimensions(1500, 3000)).toEqual({ width: 800, height: 1600 });
  });

  it("rejects invalid image dimensions", () => {
    expect(() => scaledImageDimensions(0, 100)).toThrow("画像サイズ");
  });

  it("accepts a large iPhone-sized source and emits a JPEG below 1MB", async () => {
    const close = vi.fn();
    vi.stubGlobal("createImageBitmap", vi.fn(async () => ({ width: 4032, height: 3024, close })));
    let outputAttempt = 0;
    const canvas = {
      width: 0,
      height: 0,
      getContext: () => ({ drawImage: vi.fn() }),
      toBlob: (callback: (blob: Blob) => void, type: string) => {
        outputAttempt += 1;
        const bytes = outputAttempt === 1 ? 1_200_000 : 650_000;
        callback(new Blob([new Uint8Array(bytes)], { type }));
      },
    };
    vi.stubGlobal("document", { createElement: () => canvas });
    const source = Object.assign(new Blob([new Uint8Array(8_000_000)], { type: "image/heic" }), { name: "iphone.heic" }) as File;

    const result = await compressMealPhoto(source);

    expect(result.blob.type).toBe("image/jpeg");
    expect(result.blob.size).toBeLessThanOrEqual(1024 * 1024);
    expect(result.blob.size).toBeLessThanOrEqual(700 * 1024);
    expect(result).toMatchObject({ width: 1600, height: 1200 });
    expect(close).toHaveBeenCalledOnce();
  });
});
