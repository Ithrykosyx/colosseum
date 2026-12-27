# 6. Physics and play in Vulcan

**Status:** accepted, 2026-12-26

## Decision

Vulcan is a game of knocking down towers with thrown hammers, for one to four people and computer players on one device. It has a lesson, twelve levels, duels between two castles, three contests and levels made by chance.

- **A physics engine does the falling.** Rapier (`@dimforge/rapier3d-compat`, Apache-2.0) is WebAssembly that comes with the site, so nothing is asked of a server. It is large, and is only loaded when a game begins. It is started once and everyone waits for the same start: a second start takes the memory from under every arena already built.
- **The engine does not know that it is drawn.** `engine/arena.ts` takes blocks and throws, moves on by a sixtieth of a second at a time and says what happened. `engine/match.ts` turns that into turns and scores, and `bout.ts` runs a game. None of them needs a page, so castles can be brought into Pallas later without the rest.
- **Blocks cling to their neighbors.** Gravity is more than twice as strong as real gravity, and each pair of blocks that touch is drawn together until it has been pulled 22 cm apart. So a missing block rarely brings down a tower, and a good hit still does.
- **Every structure has a heart,** the height at which its weight is balanced when the level begins. It never moves. Below it blocks weigh more, cling harder and take more to break; above it they do less. In trials with walls, stacks and columns, hits near the foot brought down between none and a quarter of the blocks, and hits at two thirds of the height between a tenth and a half.
- **What is hit decides what breaks.** Timber breaks at a fair blow, marble only at a hard one, iron never. The blow is what the engine measures when a missile touches, over the square root of the volume. Greek fire pushes everything outward alike, further the larger the pot is.
- **Whatever still rocks grows tired.** After four seconds all movement is slowed more and more. Without this, some columns rocked for fifteen seconds and held up the next turn. What falls did not change.
- **Aim and heat are the whole of a throw.** At white heat a hammer meets its mark. Cooler, it falls short. So the best throw is easy to understand and takes timing to make.
- **Powers differ in kind, not only in looks.** The thunderbolt goes down through blocks, the moon pushes slowly, the earthquake sways the top more than the foot, and the arrows are light and fast. Each can be used once.
- **Computer players see well and throw unsteadily.** They try twenty throws in a copy of what is near the mark and choose the best. Then their hand strays by up to 10% in heat and 3 degrees to each side and up or down, at random. So they are never far off and hardly ever perfect, and a perfect player beats them. The trying is spread over frames, 7 ms in each, and takes about a second.
- **Castles are even.** Ten plans can be built in timber or in marble, and both sides of a duel get the same one, turned around. Whoever goes second has the last throw, so both have had as many. In a duel an eagle that falls counts for the other side, whoever threw.
- **Levels made by chance are tried before they are shown.** Each is built from a seed and left alone in the physics engine for 200 steps. If anything moves, another is made. This takes less than a tenth of a second.
- **Nothing is played over the internet.** Everyone would have to see the same fall, and somebody would have to be trusted to work it out. People share one device instead.

## Consequences

- The same throw at the same blocks always ends the same way, which tests rely on. Changing Rapier's version may change how levels fall, so try them again after an update.
- A number in `arena.ts` changes every level at once. Levels and medals were set with computer players throwing at them.
- The game needs WebGL 2. The menu works without it, and a game says why it cannot be drawn.
