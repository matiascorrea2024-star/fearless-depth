# Fearless Depth

**Category:** Macro Scouting & Draft Management System (Modular Draft Organizer, Fearless ready)

- Live: https://matiascorrea2024-star.github.io/fearless-depth/
- Code: https://github.com/matiascorrea2024-star/fearless-depth
- Demo video: https://youtu.be/0QM03MIAaYY

## The problem

In Fearless Draft every pick shrinks both teams' pools. By game 3 or 5 a coaching
staff has to know not only what is burned, but whether five comfortable roles can
still be filled, on both sides. A spreadsheet lists champions; it does not answer
that.

## What it does

- Tracks the 20-step pick/ban order for up to five games.
- Burns earlier-game picks for both teams, resets bans, and rejects unavailable champions.
- Keeps editable comfort pools per role for our team and the opponent.
- Shows each team's draft depth: the fewest well-aimed bans that leave a role
  without a comfort champion, and which roles break.
- On our ban, lists the losses that cut the opponent's depth most; on our pick,
  the comfort picks that preserve ours.
- Tabulates the series trajectory: both teams' depth at the start and after each
  finished game, naming the bottleneck roles once a side is one ban from breaking.
- Groups each side's bans this series by the comfort-pool role they hit, so staff
  see which role the opponent keeps targeting and how many of their own bans landed.
- Runs in the browser with no account, server or data feed.

## How it would support Cloud9 preparation

Before a series, staff enter their players' comfort pools and their read of the
opponent's. In prep they play out drafts game by game and see where each side runs
thin by game 3 or 5, which turns into ban plans and practice priorities. The
opponent roster shipped with the app is example data.

## Methodology

A comfort draft exists when every role can get a different champion. By Hall's
marriage theorem this holds exactly when every group of roles reaches at least as
many champions as it has roles, so depth is the minimum over role groups S of
`champions reachable by S - |S| + 1`. Locked picks occupy roles (every legal role
assignment is tried, so flex picks are not forced early) and depth is measured on
the open roles. Tests compare the engine with exhaustive search on random rosters.

Limits: depth does not judge composition strength and does not predict results.
No match data is used.

## JetBrains tools

Junie CLI (`junie-lite`) wrote the "weak points" analysis of the first version
and then the series engine, its tests and the draft-room UI. Claude Code built the
initial engine and UI, reviewed Junie's work, drove it in a browser and fixed what
that found. Details in [AI_SHOWCASE.md](AI_SHOWCASE.md); project rules given to the
agent are in [.junie/guidelines.md](.junie/guidelines.md).
