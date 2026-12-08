# Fearless Depth

A series pool planner for Fearless Draft, for teams that have no match data feed:
amateur, collegiate and Clash rosters. Type in what each player is comfortable on
and it answers three questions:

- **How many well-aimed bans break our comfort draft, and where?**
- **Which five can we spend now and still have the most left next game?**
- **Which single losses make the draft more fragile, and which role should practise a new pick?**

It gives a guaranteed worst case, not a prediction, and shows several options so
the coach makes the call.

## Run

No dependencies and no build step. Serve the folder with any static server:

    python3 -m http.server 8000

Then open http://localhost:8000. Your roster stays in your browser.

Tests (Node 20+):

    npm test

## Method

A five-champion comfort draft exists when each role can get a different champion.
By Hall's marriage theorem, that holds exactly when every group of roles can reach
at least as many champions as it has roles. So the fewest champions that must be
removed to break it is the minimum, over the 31 role groups S, of
`champions reachable by S - |S| + 1`. The tests compare this with exhaustive search
on 400 random rosters.

Options are ranked by the depth they leave for the next game; ties go to the one
that spends fewer flex picks.

Limits: a "ban" here is any champion made unavailable. The count ignores pick order
and does not judge how good a composition is.

---

Fearless Depth isn't endorsed by Riot Games and doesn't reflect the views or
opinions of Riot Games or anyone officially involved in producing or managing Riot
Games properties. Riot Games, and all associated properties are trademarks or
registered trademarks of Riot Games, Inc.
