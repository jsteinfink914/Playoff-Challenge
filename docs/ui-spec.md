# UI spec — Playoff Challenge

The app's whole visual language lives in `src/app.css` (plain CSS, no
framework). This doc pins it down so new pages follow it instead of
improvising. A cleanup pass (Nov 2026) aligned every page to these rules;
the mockup Jake approved is artifact `playoff-challenge-ui-cleanup-mockup`.

## Design tokens (`src/app.css` `:root`)

| Token      | Value     | Use                          |
| ---------- | --------- | ---------------------------- |
| `--bg`     | `#0e1116` | page background              |
| `--panel`  | `#171b22` | cards, header, status strip  |
| `--panel2` | `#1f242e` | player tiles, inputs, chips  |
| `--line`   | `#2a303c` | borders, row dividers        |
| `--text`   | `#e8ebf0` | primary text                 |
| `--muted`  | `#9aa3b2` | secondary text, POS/TEAM     |
| `--accent` | `#f5b53f` | gold: totals, active nav, primary buttons, 2x badge |
| `--green`  | `#3fb96f` | success / "in" states        |
| `--red`    | `#e5534b` | errors, locked warnings      |
| `--blue`   | `#4f8ff7` | links                        |

No new colors or fonts. Font stack: system (`-apple-system`, 'Segoe UI',
Roboto, Helvetica, Arial).

## Type scale

- Base: 15px, line-height 1.45
- `h1`: 24px (21px under 560px) — one per page, text = the nav label
- `h2`: 18px — section headings inside a page
- `.small` / table headers: 13px / 12px uppercase muted
- Numbers that align in columns: `font-variant-numeric: tabular-nums`

## Layout

- Content column: max-width 980px, centered, 14px side padding.
- One card style: `.card` — panel background, 1px `--line` border, 10px
  radius, 14–16px padding. Nothing else gets invented per page.

## The five rules

1. **Nav labels = page titles.** The header nav reads Leaderboard / Enter /
   2x Pick / Rules, and each page's `h1` is exactly its nav label (Enter's
   roster instructions live in an `h2`, "Build your roster"). The read-only
   settings + scoring page is labeled **Rules**; it is still served from the
   `/admin` route (bookmarks and the keyed `/api/admin/*` endpoints don't
   move).
2. **One player-row anatomy everywhere:** POS (muted, bold, 12px) · Name ·
   TEAM (muted), with the page's value in the same right-hand slot (points
   on the leaderboard roster list, the 2x badge on pick buttons). The 2x
   page adds one muted second line — matchup + projection ("vs PIT ·
   proj 21.8", or "Bye"). *Exception:* the Enter page groups players under
   team headers (`.team-block`), so team is the block header and its rows
   are just POS · Name.
3. **A status strip on every page** sits directly under the header and
   shows the contest's current round and its 2x lock in ET — "Round:
   Week 11 · Shadow — 2x lock Thu, Nov 19, 8:00 PM ET" — or, once every
   round has locked, "All rounds locked — final standings · …". The strip
   is driven by `/api/pool` via `statusStripState` / `defaultRoundId`
   (`src/lib/core.js`): the current round is the earliest round whose lock
   is still in the future, counting only rounds with teams playing. If the
   pool fails to load, the strip simply doesn't render.
4. **Tables scroll inside their card, never the page.** Wide tables are
   wrapped in `.scroll-x` (`overflow-x: auto`) so nothing can push the page
   sideways on a phone. First place in the standings gets the subtle
   `tr.leader` accent tint; your own row gets `tr.me` (which wins when
   both apply).
5. **One card style, one type scale** — the ones above, from `app.css`.
   Page-specific CSS is a last resort and stays in the page's `<style>`
   block only for things no other page needs (e.g. the 2x page's
   matchup/already-doubled notes).
