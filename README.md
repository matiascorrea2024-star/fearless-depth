# Fearless Depth

Live: https://matiascorrea2024-star.github.io/fearless-depth/ · Demo video: https://youtu.be/0QM03MIAaYY

A Fearless Draft organizer for coaching staff preparing a series. Enter both teams’
comfort pools, choose which side your team is on in each game, and record the
tournament draft in order. The board tracks the 20 bans and picks, shows champions
burned by earlier-game picks, and updates both teams’ remaining draft depth. A
series trajectory table shows each team’s depth at the start of the series and
after every finished game, with the bottleneck roles once a team is one ban from
breaking. A ban targeting table groups every ban cast so far by the comfort-pool
role it hit, for both sides, so staff can see which role the opponent keeps
attacking.

When it is your turn to ban, the organizer lists opponent losses that lower their
depth most. When it is your turn to pick, it lists available comfort picks that
leave your team the most depth. These are options and worst cases for the coach to
weigh, not win-rate predictions or a single correct pick. No match data feed is
required. The opponent roster is example data; replace it with the series opponent’s
comfort pools.

## Run

No dependencies and no build step. Serve the folder with any static server:

    python3 -m http.server 8000

Then open http://localhost:8000. Rosters and series notes stay in your browser.

Tests (Node 20+):

    npm test

## Method

A five-champion comfort draft exists when each role can get a different champion.
By Hall's marriage theorem, that holds exactly when every group of roles can reach
at least as many champions as it has roles. So the fewest champions that must be
removed to break it is the minimum, over the 31 role groups S, of
`champions reachable by S - |S| + 1`. The tests compare this with exhaustive search
on 400 random rosters.

Depth is a number of well-aimed bans, never games. Picks from earlier games remain
unavailable, while bans apply only to the current game. During a draft, locked picks
fill roles and depth is measured only across the open roles. The count does not
judge composition quality or predict match outcomes.

---

Fearless Depth isn't endorsed by Riot Games and doesn't reflect the views or
opinions of Riot Games or anyone officially involved in producing or managing Riot
Games properties. Riot Games, and all associated properties are trademarks or
registered trademarks of Riot Games, Inc.
