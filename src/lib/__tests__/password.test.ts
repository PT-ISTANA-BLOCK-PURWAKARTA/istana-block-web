import { scryptSync, pbkdf2Sync, randomBytes } from "node:crypto";
import { describe, expect, it } from "vitest";
import { hashPassword, isLegacyHash, verifyPassword } from "../password";

describe("PIN dari app kirim", () => {
  it("format lama (scrypt) terbaca, PIN salah ditolak", async () => {
    const salt = randomBytes(16).toString("hex");
    const stored = `${salt}:${scryptSync("4827", salt, 32).toString("hex")}`;
    expect(isLegacyHash(stored)).toBe(true);
    expect(await verifyPassword("4827", stored)).toBe(true);
    expect(await verifyPassword("4828", stored)).toBe(false);
  });
  it("salinan pbkdf2 20.000 iterasi dari app kirim terbaca", async () => {
    const salt = randomBytes(16);
    const stored = `pbkdf2$20000$${salt.toString("base64")}$${pbkdf2Sync("91736", salt, 20000, 32, "sha256").toString("base64")}`;
    expect(await verifyPassword("91736", stored)).toBe(true);
    expect(await verifyPassword("917360", stored)).toBe(false);
  });
  it("format sekarang tetap jalan dan bukan format lama", async () => {
    const stored = await hashPassword("730915");
    expect(isLegacyHash(stored)).toBe(false);
    expect(await verifyPassword("730915", stored)).toBe(true);
    expect(await verifyPassword("730916", stored)).toBe(false);
    expect(await verifyPassword("730915", "rusak")).toBe(false);
  });
});
