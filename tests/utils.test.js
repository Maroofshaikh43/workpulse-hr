import { describe, expect, it } from "vitest";
import { average, countWorkingDaysBetween, createCsv, differenceInDays, hoursBetween } from "../src/utils";
import { fileExtension, storagePath } from "../src/utils/files";

describe("date and time helpers", () => {
  it("counts both the first and last day of leave", () => {
    expect(differenceInDays("2026-12-28", "2026-12-28")).toBe(1);
    expect(differenceInDays("2026-12-28", "2027-01-02")).toBe(6);
  });

  it("skips weekends when counting working days", () => {
    expect(countWorkingDaysBetween("2026-12-21T00:00", "2026-12-27T00:00")).toBe(5);
    expect(countWorkingDaysBetween("2026-12-27T00:00", "2026-12-21T00:00")).toBe(0);
  });

  it("returns zero hours until someone has checked out", () => {
    expect(hoursBetween("09:00:00", "17:30:00")).toBe(8.5);
    expect(hoursBetween("09:00:00", null)).toBe(0);
  });

  it("averages an empty list to zero", () => {
    expect(average([])).toBe(0);
    expect(average([2, 4])).toBe(3);
  });
});

describe("createCsv", () => {
  it("escapes quotes and keeps commas inside a value", () => {
    expect(createCsv([{ name: 'Asha "AJ" J', team: "Sales, North" }])).toBe('name,team\n"Asha ""AJ"" J","Sales, North"');
  });
});

describe("private file paths", () => {
  it("reads new paths and older public links", () => {
    expect(storagePath("id-proofs", "c1/u1/id.png")).toBe("c1/u1/id.png");
    expect(storagePath("id-proofs", "https://x.co/storage/v1/object/public/id-proofs/c1/my%20id.png?t=1")).toBe("c1/my id.png");
  });

  it("refuses a link to another bucket", () => {
    expect(storagePath("id-proofs", "https://x.co/public/salary-slips/c1/a.pdf")).toBeNull();
  });

  it("cleans file extensions", () => {
    expect(fileExtension({ name: "Scan.P/D F" })).toBe("pdf");
  });
});
