import { describe, it, expect } from "vitest";
import { looksSensitive, parseConfirmation } from "@/lib/assistant-types";

describe("privacy guard", () => {
  it("flags passwords and PINs", () => {
    expect(looksSensitive("My bank password is hunter2")).toBe(true);
    expect(looksSensitive("my ATM PIN is 1234")).toBe(true);
  });
  it("allows normal belongings", () => {
    expect(looksSensitive("I kept my college ID in my blue bag")).toBe(false);
  });
});

describe("spoken confirmation", () => {
  it("understands yes and no", () => {
    expect(parseConfirmation("Yes, please.")).toBe("yes");
    expect(parseConfirmation("cancel")).toBe("no");
    expect(parseConfirmation("where are my keys")).toBe(null);
  });
});
