import { describe, expect, it } from "vitest";
import { TEMP_PASSWORD_CHARS, TEMP_PASSWORD_LENGTH, tempPassword } from "../tempPassword";

describe("tempPassword", () => {
  it("12 karakter, hanya dari daftar karakter yang jelas", () => {
    for (let i = 0; i < 200; i++) {
      const p = tempPassword();
      expect(p).toHaveLength(TEMP_PASSWORD_LENGTH);
      for (const c of p) expect(TEMP_PASSWORD_CHARS).toContain(c);
    }
  });

  it("tidak memakai karakter yang mudah tertukar", () => {
    for (const c of "0oO1lIi2zZ5sSbB9gq .-_") expect(TEMP_PASSWORD_CHARS).not.toContain(c);
  });

  it("acak", () => {
    const set = new Set(Array.from({ length: 50 }, () => tempPassword()));
    expect(set.size).toBe(50);
  });
});
