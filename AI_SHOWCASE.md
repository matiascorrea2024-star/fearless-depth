# AI workflow

## Who did what

| Part | Built with |
|---|---|
| Draft depth engine, first web UI, first tests | Claude Code (Anthropic), before Junie was added |
| "Weak points": `banThreats`, `practiceTargets`, their UI section and tests | Junie CLI (JetBrains), model `junie-lite` |
| Review, wording fix, browser check | Claude Code |

## The Junie run

Junie ran headless from the terminal with one task:

    junie --project="$PWD" --model junie-lite --task "..."

The task asked it to read the existing engine, app, styles and tests first and
keep their style, then:

1. export `banThreats(roster, burned)`: champions whose loss alone lowers the breakpoint;
2. export `practiceTargets(roster, burned)`: roles where one new champion raises it;
3. show both in a compact section that fits a 360px screen;
4. add `node:test` cases, including flex champions, and update the README;
5. run `npm test`, add no dependencies and do not commit.

It changed six files and left all eight tests passing.

## What review caught

The engine code was correct, but the interface said a loss "shortens the series"
and a new pick "adds a game". The metric counts well-aimed bans, not games. The
mistake came from the task wording itself, and Junie followed it faithfully. The
texts were rewritten in terms of bans, and the page was checked in a headless
browser at 360px.

Takeaway: tests confirm the numbers, not what the interface claims they mean.
Name the unit of every metric in the task.
