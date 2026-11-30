import { describe, expect, it } from "vitest";
import { shouldUseLocalPreview } from "@/lib/local-preview";

describe("no-secret startup", () => {
  it("opens local Home when no connection settings exist", () => {
    expect(shouldUseLocalPreview({})).toBe(true);
  });
  it("opens local Home when public settings are empty placeholders", () => {
    expect(shouldUseLocalPreview({ cloudUrl: "", publishableKey: "" })).toBe(true);
  });
  it("does not attempt a connection with only one setting", () => {
    expect(shouldUseLocalPreview({ cloudUrl: "https://example.test" })).toBe(true);
    expect(shouldUseLocalPreview({ publishableKey: "public-test-value" })).toBe(true);
  });
  it("isolates the judges' run even when public settings are present", () => {
    expect(shouldUseLocalPreview({ localPreview: "true", cloudUrl: "https://example.test", publishableKey: "public-test-value" })).toBe(true);
  });
  it("preserves connected Home when both public settings exist", () => {
    expect(shouldUseLocalPreview({ cloudUrl: "https://example.test", publishableKey: "public-test-value" })).toBe(false);
  });
});