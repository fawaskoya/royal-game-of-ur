import { expect, it } from "vitest";
import { captureOdds } from "./odds";
it("accounts for the private lanes and the safe centre", () => {
  for (const square of [4, 8, 13]) expect(captureOdds(square, [square - 2])).toBe(0);
});
it("counts each threatening roll once, including entry onto the shared track", () => {
  expect(captureOdds(5, [1, 2, 3, 4, 4])).toBe(15 / 16);
  expect(captureOdds(10, [1, 7, 8, 12])).toBe(10 / 16);
  expect(captureOdds(12, [8])).toBe(1 / 16);
});
