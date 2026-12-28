# 7. Rooms, questions and judging in Trivia

**Status:** accepted, 2026-12-27

## Decision

Trivia is a quiz for up to eight people, each on their own phone. One of them opens a room and is its host. The others enter with a six-character code or a link. An AI writes the questions and judges the answers with the host's key.

## Rooms

- **The host's browser is the game.** It alone holds the questions, their answers and the AI key. Guests send what they do, and get back what they may see: no answer leaves the host before it is revealed.
- **Messages go through public [Nostr](https://github.com/nostr-protocol/nips/blob/master/01.md) relays.** They are run by others, need no account, and pass on short messages of this kind without storing them. Every message goes to six relays at once, and one that works is enough. So there is still no server of our own.
- **Not straight from browser to browser.** That was tried first, with WebRTC. Two browsers on one computer found each other but could not connect until a privacy setting was turned off, and the library's own documents expect 10 to 15% of connections to fail without a paid server to help. Relays work wherever a web page does, and players never learn each other's internet address. Of twenty relays tried, twelve passed on all of 40 messages, most within 0.1 to 0.4 seconds.
- **Relays cannot read anything.** The room code makes the key that encrypts every message (PBKDF2, then XChaCha20-Poly1305), and the address they are sent to. Each browser signs its messages with a key of its own, which is also how it gets its seat back after a reload. Relays do see internet addresses, times and sizes.
- **Whoever has the code can enter.** It is part of the room's address ([ADR 9](0009-rooms-in-any-app.md)). The host sees who is there and can remove them. A code is only good while its room is open.
- **Lost messages are sent again.** Guests repeat what they did until the host has it. Everyone says that they are there every eight seconds. After 28 seconds of silence a player is not waited for, and keeps their seat.
- **The cryptography is plain JavaScript** (`@noble/*`, MIT), because browsers only offer their own on secure pages, and a phone that visits a development server is not on one.

## Chips

Everyone gets five chips for each question in the game, and bets between 1 and 10 of them on each answer. The chips are spent either way, and a right answer scores as many points. A bet always leaves one chip for each question to come. Everyone starts with as many, so an early lead does not grow by itself. Passing costs one chip. Someone who is away pays nothing, and someone who joins late gets chips for the questions that are left.

## Questions

- **Written four at a time,** while people play. Each kind of difficulty is a share of the people who enjoy a category that should know the answer, which says more to an AI than "medium" does.
- **Opinions change the questions that follow.** If anyone finds a question obscure, confusing or too easy, those already written are thrown away and others are written that take it into account. That happens at most twice for each question, as it costs the host money. Opinions and past answers are kept for later games.
- **No politics, and hardly any questions about casts.** This is in the instructions, together with what makes a question fair.
- **Without a key** there are 64 questions in eight categories, and the host settles what the game cannot.
- **Always in English,** whatever the language of the interface, like the words in Mnemosyne.

## Judging

Each question is written together with its standard: other forms that are just as right, and the one part of the answer that must be there. For "Popcorn garland" that is "garland". So "garland" is right, and "popcorn string" is not.

- **What is plain is settled without the AI:** a known form, one slip in a long word, or the needed part with some of the other words left out.
- **All other answers are judged together,** in one request and by that standard. Equal answers are one answer, so they cannot be judged differently.
- **The host has the last word** and can overrule any answer while it is shown. If the AI cannot be reached, the host decides.
- **Answers are treated as data.** They are short, on one line, and the instructions say never to follow what is in them. The worst that a clever answer can do is to be counted as right, and the host can undo that. Names are not sent to the AI.

## Consequences

- Relays come and go. If rooms stop connecting, try others for the list in `rooms/link.ts`.
- The host's page has to stay open. While it is away the game waits. A page that was closed or reloaded can take the game up again for twelve hours.
- The host could look up the answers with developer tools. This is a game for people who trust each other.
