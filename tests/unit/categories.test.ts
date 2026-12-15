import { describe, expect, it } from "vitest";
import {
  isValidCategoryName,
  isValidHexColor,
} from "../../lib/schedules";

describe("category validation", () => {
  it("AC-1.3-2 accepts a unique trimmed category name and valid hex color", () => {
    expect(isValidCategoryName(" 運動 ", ["學習", "工作", "娛樂"])).toBe(true);
    expect(isValidHexColor("#b16bd4")).toBe(true);
  });

  it("AC-1.3-2 rejects blank category names", () => {
    expect(isValidCategoryName("   ", ["學習"])).toBe(false);
  });

  it("AC-1.3-3 rejects duplicate category names", () => {
    expect(isValidCategoryName("運動", ["運動", "學習"])).toBe(false);
    expect(isValidCategoryName(" 運動 ", ["運動"])).toBe(false);
  });

  it("AC-1.3-2 enforces the configured maximum name length", () => {
    expect(isValidCategoryName("a".repeat(50), [], 50)).toBe(true);
    expect(isValidCategoryName("a".repeat(51), [], 50)).toBe(false);
  });

  it("AC-1.3-2 rejects malformed hex colors", () => {
    expect(isValidHexColor("藍色")).toBe(false);
    expect(isValidHexColor("#123")).toBe(false);
    expect(isValidHexColor("#12345G")).toBe(false);
    expect(isValidHexColor("#123456")).toBe(true);
  });
});
