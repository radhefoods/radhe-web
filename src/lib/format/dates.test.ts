import { describe, expect, it } from "vitest";
import {
  formatDate,
  formatDateTime,
  formatDay,
  formatMonthYear,
} from "./dates";

describe("date-times in German time", () => {
  it("puts a late-evening UTC time on the right German day", () => {
    // 22:30 UTC on 30 June is 00:30 on 1 July in Berlin.
    expect(formatDate("2026-06-30T22:30:00.000Z", "en")).toBe("1 July 2026");
    expect(formatDate("2026-06-30T22:30:00.000Z", "de")).toBe("1. Juli 2026");
  });

  it("stays on the German day in winter time too", () => {
    // 22:59 UTC on 4 December is 23:59 in Berlin, still the same day.
    expect(formatDate("2026-12-04T22:59:00.000Z", "en")).toBe(
      "4 December 2026",
    );
    // 23:30 UTC is 00:30 the next day.
    expect(formatDate("2026-12-04T23:30:00.000Z", "de")).toBe(
      "5. Dezember 2026",
    );
  });

  it("prints date and time", () => {
    expect(formatDateTime("2026-09-28T10:15:00.000Z", "en")).toBe(
      "28 Sep 2026, 12:15",
    );
    expect(formatDateTime("2026-09-28T10:15:00.000Z", "de")).toBe(
      "28. Sept. 2026, 12:15 Uhr",
    );
  });

  it("prints a day of the calendar as it is written, without a time zone", () => {
    expect(formatDay("2027-01-08", "en")).toBe("8 January 2027");
    expect(formatDay("2027-01-08", "de")).toBe("8. Januar 2027");
    // The first and the last day of a year stay where they are.
    expect(formatDay("2026-12-31", "en")).toBe("31 December 2026");
    expect(formatDay("2027-01-01", "de")).toBe("1. Januar 2027");
  });

  it("returns what is no day as it came, so that a page never fails over a date", () => {
    expect(formatDay("soon", "en")).toBe("soon");
    expect(formatDay("2027-13-08", "en")).toBe("2027-13-08");
    expect(formatDay("2027-01-08T10:00:00.000Z", "en")).toBe(
      "2027-01-08T10:00:00.000Z",
    );
  });

  it("refuses anything that is not a date-time", () => {
    expect(() => formatDate("not a date", "en")).toThrow(RangeError);
  });

  it("prints the month and the year alone", () => {
    expect(formatMonthYear("2025-03-01T10:00:00.000Z", "en")).toBe(
      "March 2025",
    );
    expect(formatMonthYear("2025-03-01T10:00:00.000Z", "de")).toBe("März 2025");
    // 23:30 UTC on 31 January is February in Berlin.
    expect(formatMonthYear("2026-01-31T23:30:00.000Z", "en")).toBe(
      "February 2026",
    );
  });
});
