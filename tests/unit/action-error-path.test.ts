import { describe, expect, it } from "vitest";
import { actionErrorPath } from "@/lib/action-error-path";

describe("Server Action error redirects", () => {
  it("keeps the redirect header value ASCII while preserving the Japanese UI message", () => {
    const message = "コピー元がないか、対象の食事に既に記録があります";
    const path = actionErrorPath("/day/2026-09-12", message);
    expect(path).toMatch(/^[/A-Za-z0-9?=&%.-]+$/);
    expect(new URL(path, "https://example.test").searchParams.get("error")).toBe(message);
  });
});
