# Brand

**Idea.** Film crews print every new version of a script on the next colour of paper, so everybody knows which version they hold. Here the paper colour is the state of a post. Change one word of an approved text and the sheet turns white again.

| Paper | Hex | State |
|---|---|---|
| White | `#ffffff` | Draft |
| Blue | `#b4daf5` | Waiting for approval, or with readers |
| Pink | `#ffb9cf` | Approved. Also the brand colour |
| Yellow | `#fce566` | Scheduled |
| Green | `#afe0a6` | Published |
| Gold | `#ffb534` | Needs a person to do something |

Ink `#171a2e` is for text and main buttons. The red pencil `#c0103a` only marks what needs a second look: weak lines, errors, deleting. Never use a paper colour in the app for decoration, because there it means something.

**Mark.** Two sheets. The front one speaks, the one behind it answers. The files here are `mark.svg`, `mark-reversed.svg` for dark grounds and `mark-one-colour.svg`. Keep the tails, do not round the corners, and do not swap the two sheets.

**Type.** Besley (Black for headlines, Regular for sample posts) and Hanken Grotesk for everything people work with. Both are under the SIL Open Font License.

**Words.** Plain and short. Say what happens and who does it.

The name lives in `src/lib/brand.ts`. After a rename, redraw `src/app/opengraph-image.png` too, because the name is part of that picture. Colours and type live in `src/app/globals.css`.
