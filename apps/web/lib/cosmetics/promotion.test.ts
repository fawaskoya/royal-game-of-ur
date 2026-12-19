import { expect, it } from "vitest";
import { freeMonth, START, END } from "./promotion";
import { ALL_PAID_SKUS } from "./catalog";
import { FREE_GRANTS, DEFAULT_LOADOUT } from "./freeGrants";
import { resolveLoadout } from "./resolveLoadout";
it("opens once and ends at the shared cutoff", () => {
  expect([START-1, START, END-1, END].map(freeMonth)).toEqual([false,true,true,false]);
});
it("resolves temporary skins without removing purchases or unlocking earned rewards", () => {
  const request = {...DEFAULT_LOADOUT, board:"board.night_lapis", flair:"flair.first_dig"} as const;
  const guest = new Set([...FREE_GRANTS,...ALL_PAID_SKUS]);
  expect(resolveLoadout(request,guest).board).toBe(request.board);
  expect(resolveLoadout(request,guest).flair).toBe(DEFAULT_LOADOUT.flair);
  expect(resolveLoadout(request,new Set(FREE_GRANTS))).toEqual(DEFAULT_LOADOUT);
  expect(resolveLoadout(request,new Set([...FREE_GRANTS,request.board])).board).toBe(request.board);
});
it("rejects checkout before payment setup during the promotion",async()=>{
  const {vi}=await import("vitest");
  const {POST}=await import("../../app/api/cosmetics/checkout/route");
  vi.useFakeTimers();
  try {
    vi.setSystemTime(START + 1000);
    expect((await POST(new Request("http://localhost/api/cosmetics/checkout",{method:"POST"}))).status).toBe(409);
  } finally {vi.useRealTimers();}
});
