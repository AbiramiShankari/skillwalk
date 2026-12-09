import { describe, expect, it } from "vitest";
import { formatMoney, formatTime, humanizeEnum } from "../format";

describe("format utilities", () => {
  it("formats INR and USD currencies cleanly", () => {
    expect(formatMoney("25000", "INR")).toContain("25,000");
    expect(formatMoney(199.5, "USD")).toContain("199.50");
  });

  it("formats 24h times into 12h AM/PM", () => {
    expect(formatTime("19:00:00")).toBe("7:00 PM");
    expect(formatTime("09:30:00")).toBe("9:30 AM");
  });

  it("humanizes snake_case enums", () => {
    expect(humanizeEnum("registration_open")).toBe("Registration Open");
    expect(humanizeEnum("filling_fast")).toBe("Filling Fast");
  });
});
