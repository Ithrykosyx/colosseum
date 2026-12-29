# 4. The shifting cave in Erebus

**Status:** accepted, 2026-12-24

## Decision

The cave is a grid of areas, generated in the browser as the player walks. After staying in one area for a random while, areas further than one step away are made again. Each area is one of five kinds of rooms and tunnels, drawn at random, and what is likely depends on how deep it is.

- **Nothing changes nearby.** The player's own area and its neighbors stay as they are.
- **There is always a way on.** Openings between areas belong to the border, not to either area, and two closed borders never touch. So no area can be sealed off, whichever ones change.
- **The ground has a height everywhere.** It comes from one slow noise over the whole cave, not from the areas, so a remade area always meets its neighbors. It is measured in fathoms: a run starts at about 20, reaches Asphodel at 0 and Tartarus at 40, and ends at either.
- **It is not for phones or tablets,** and no such version is planned. It needs a keyboard and a mouse. Anyone who opens it there is told so and shown the way back, and no cave is made.
- **Ways are found on a graph** of rooms and tunnels, which is also what presences walk along. The thread on the map follows it toward the end the player is heading for.
- **Presences follow the player.** There are at most four, more of them the deeper it is. One is moved when it falls too far behind or its area is remade. Each has its own shade for the marks its sounds leave.
- **Items stay findable.** What has not been found yet is placed again as areas are remade.

## Consequences

- A run has a goal without a fixed route to it: climbing or sinking for long enough always arrives.
- There is no level file, and a cave is not saved: every visit starts a new one.
- The rules above are what `world.test.ts` protects. Changing how openings, rooms or heights are chosen needs those tests to pass, or a player can be trapped.
