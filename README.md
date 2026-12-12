# lantern-depths

[![make.fun · best-maze-game-20261212-1200](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/Greamer215/lantern-depths/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/Greamer215/lantern-depths/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)

Lantern Depths is a maze game about exploring by lantern light. Three
depths of stone corridors, each larger and better patrolled than the last.
The map fills in as you walk; the rest stays dark. Gather three ember keys
to unbar the exit gate, keep the lantern oil alive with flasks, burn oil on
flares that stun the wardens, and chalk-mark the junctions you mean to
return to. A warden's touch sends you back to the stair, minus a heart and
fifteen seconds. Every run is timed and step-counted.

## Play

```sh
node serve.ts
```

Then open http://localhost:8080 — or open `game/index.html` directly.
WASD/arrows or click-to-walk, Space for a flare, C or right-click for
chalk, Shift to hurry. No build step, no libraries, no network requests:
plain canvas 2D and synthesized sound, all drawn and played from code.
