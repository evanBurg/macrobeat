---
name: macrobeat-code-style
description: Kev's code, copy and git preferences for Macrobeat. Use when writing or reviewing any code, UI text, commit message or PR in this repo, and put it in every brief for a subagent.
---

# How Kev wants Macrobeat code written

## Structure

- Server: `server.js` entry, then `src/server/{models,routes,services,utilities}` with `index.js` barrels. New party logic is a small module in `services/` with its test beside it, wired up in `server.js`.
- Client: `src/client/` feature folders (`Components/`, `NowPlaying/`, `Search/`, `Speaker/`, ...). Shared widgets go in `Components/`. Pure helpers sit next to the feature that uses them (`playlistTools.js`, `chatFloat.js`) with a `*.test.js` beside them.
- Keep what's there. Don't reorganize folders, rename things for taste, or reformat files you're not otherwise changing.

## JavaScript

- 2-space indent, double quotes on the client, backtick strings on the server (match the file you're in).
- Arrow functions and arrow-function exports. Small modules over big ones.
- Class components where the file already is one (`NowPlaying.js`, `Search.js`, `app.js`); function components with hooks for new small pieces.
- State that many screens need lives in `app.js` and goes out on the context. Prefer passing a function that does the thing over passing raw setters.
- New socket events: a handler through `on()` in `server.js`, a rule in `permissions.js` and a line in its test. Bulk actions get one event, not a loop of single ones.
- New party features: a host toggle in `settings.js` `SCHEMA`, `DEFAULT_SETTINGS` in `partyTools.js`, and a row in `PartySettings.js`. Off by default unless Kev says otherwise.

## Comments

- Rare, one line, and only for a reason a reader couldn't see from the code: why a guard exists, why a number is what it is, what a non-obvious handoff does.
- No narration of what the next line does, no commented-out code, no TODO without a reason.

## CSS and UI

- One CSS file per feature folder, class names prefixed by feature (`np-`, `sx-`, `pq-`, ...), colours and sizes from the variables in `src/client/theme.css`.
- Animation with `motion/react`, using the shared presets in `Components/motion.js` for overlays. Animate transform and opacity; avoid live `backdrop-filter` on anything that fades or slides, since phones redraw it every frame.
- Icons from `react-icons/io5`.
- Touch targets at least 44px. Check at 375x812. On Now Playing nothing scrolls: vertical swipes open the queue (up) or close the screen (down), and sliders only move on sideways drags.
- UI copy: short, casual, friendly, sentence case. "Added 3 songs to the queue", "Couldn't find similar songs".

## Writing anywhere

- **Never use em dashes (—) or en dashes (–)**, in code, comments, UI text, commits, PRs or docs. Use a comma, colon, parentheses or two sentences. Hyphens in compound words are fine.

## Tests

- vitest, colocated `*.test.js`. Test the pure logic you add (helpers, services, permission rules). Run `pnpm test` and `pnpm lint` before calling it done.

## Git and PRs

- Commit only reviewed paths: `git add -- <paths> && git commit -- <paths>`.
- Commit message: a plain sentence or two about what changed for the people using the app, then the co-author line your tool adds.
- PR title: short and lowercase. Description: up to three casual, non-technical sentences. No bullet lists, checklists or test-plan sections.

## Reviewing a subagent's work

Read the whole diff before committing. Check it against this file: structure kept, style matched, comments only where needed, no dashes, a test for new logic, permissions for new events.
