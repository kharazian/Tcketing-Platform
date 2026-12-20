import { expect, it } from "vitest";
import { formatOwnershipDuration as duration } from "./ownershipFormat";
it("displays calendar durations without rounding a partial minute into a full one", () => {
  expect(duration(0)).toBe("0m");
  expect(duration(59000)).toBe("<1m");
  expect(duration(60000)).toBe("1m");
  expect(duration(90061000)).toBe("1d 1h 1m");
});
