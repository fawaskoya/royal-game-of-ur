# Royal Treasury development review

Local branch `rebuild/royal-treasury` starts at `24098f2`. The last deployed ladder fix is included. Review locally before publishing. The release requires explicit owner approval after playtesting.

## Run on the Mac

From the repository root with pnpm 10.17.1 and Node 22 or newer, run the following commands. The local environment file is ignored. Configuration is optional for offline play.

```sh
corepack pnpm install --frozen-lockfile
WATCHPACK_POLLING=1800 NEXT_TELEMETRY_DISABLED=1 corepack pnpm --filter @ur/web exec next dev -H 127.0.0.1 -p 3017
```

Open [the game](http://127.0.0.1:3017/). Local storage belongs to this address. Production saves remain separate. Online features can contact the configured Supabase project. Avoid real transactions during review.

## Playtest

1. Pause the demo, roll or tap a highlighted piece, then resume. Change all five boards. The selection should survive reload. Try sound and reduced motion separately.
2. Choose Play now. Roll and tap a highlighted reserve. Try an on-board move, Undo, History and the orientation switch. Return to the menu and resume. Confirm that a new game warns before replacing the save.
3. Try the guided lesson, pass-and-play, daily puzzle, replay analysis, statistics and ladder. Verify top and bottom rows can be reached with the close button accessible.
4. Test a private invitation with two separate browser profiles on this Mac. A loopback URL works only on the same computer. The guest must press Join. A live online match affects the configured service.
5. On [Strategy](http://127.0.0.1:3017/strategy#odds), use square 9 with opponents two and three steps behind. Expect 62.5%. On square 8 expect zero. Open the [lesson](http://127.0.0.1:3017/classroom) and follow its pair-play link.
6. Before release verify a signed-out production build and an existing unlock-all account. During the launch month, guests can equip paid skins and cosmetic checkout returns HTTP 409. From 19 January 2027 at 10:00 UTC, guests return to previews and purchased unlocks continue to work. No database change.

## Verification commands

Stop the development server before building in the same directory. Both use .next.

```sh
corepack pnpm -r test
corepack pnpm -r typecheck
corepack pnpm --filter @ur/web build
git diff --check
```

## After an approved release

Confirm the canonical URL, sitemap and classroom route on the public host. Use Search Console URL inspection on changed pages and compare query clicks, impressions, CTR and position over matching 28-day periods. Check the classroom referral mix and game-start events where available. Rankings depend on search results after crawling.
