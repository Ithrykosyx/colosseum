# 9. Rooms in any app, and Pallas in one

**Status:** accepted, 2026-12-27

## Decision

What let people play Trivia together ([ADR 7](0007-trivia-rooms-and-judging.md)) now belongs to no single app. Pallas uses it as well, so it can be played by up to nine people, each on their own device.

## Rooms

- **The code is in the address.** `pallas.ithrykosyx.com/8MXWZT` is the room 8MXWZT. An app with rooms has `rooms: true` in `apps.ts`, and the Worker then answers any such address with the app's own page, which reads the code from it. Codes have no vowels, so none can be mistaken for a page.
- **This costs a little secrecy.** The code used to come after a `#`, which browsers keep to themselves. Now Cloudflare, who serves the page, could see it, and the code is what messages are encrypted with. The relays that carry the messages still cannot read them, and a code is only good while its room is open. An address that is easy to read out and to type was worth more for games among friends.
- **`apps/site/src/rooms` holds what every room needs:** the way to the relays, the host's and the guests' ends of the conversation, and the address. An app adds what its guests are shown and what they may do, as two schemas. Rooms of different apps never meet, even with the same code.

## Pallas

- **Everyone follows one list of moves.** A game of Pallas is what it began with and every move since ([ADR 5](0005-pallas-rules-and-replay.md)), so that is all that is sent. The host's browser alone adds to the list. It checks that a move is by whoever's turn it is and that the rules allow it.
- **A guest sees their own moves at once,** without waiting for the host. In the rare case that the host does not have a move, it is taken back. Where several play at once ([ADR 5](0005-pallas-rules-and-replay.md)), a move is shown once the host has it, because others may have moved before it. Several offers can then be open at once too.
- **Little is sent.** Each message repeats the last 24 moves, so a lost one is seldom missed. Whoever lacks more asks for them, and gets 200 at a time. In a simulation that lost three messages in ten, everyone still ended every game with the same moves.
- **Trades and truces are asked on the other person's screen.** On Chaos tiles there are only truces. The host plays them only once that person has agreed. Nobody waits for an answer from someone who has gone.
- **The person closest behind the leader decides whether there is war.** On one device people settle that by talking. If only the leader is a person, it is up to them.
- **The host's browser plays for the computers.** If someone is away, the game waits, and the host can let a computer play for them until they are back.
- **Nobody types a name.** Each goes by a god, as on one device, and following a link is all it takes to sit down.
- **A room and a game on one device are kept apart,** so neither replaces the other.

## Consequences

- **It rests on trust.** Every browser knows the seed, which holds the dice and the pile, and could work out everyone's cards. The game shows none of it, but someone with developer tools could look. Preventing that would take a referee that nobody plays on, which means a server.
- The host's page has to stay open, as in Trivia. A page that was closed or reloaded takes the game up again, for twelve hours. A second tab waits until the first is closed, or there would be two games.
- Everyone needs the same version of the rules. If they differ after an update, the page says so.
- Nobody can join a game that has begun, but whoever was in it can come back to it on the same browser.
