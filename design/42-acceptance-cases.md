# Acceptance cases for the edge cases

Synthetic cases: each builds the smallest campaign or stored file that shows the situation, so the numbers here
are test fixtures and not game balance. Every case is required for first-slice qualification
(`40-initial-release.md` §7) except where marked **(R)**. Rules under test are in §3 and §6 of that file.

## Planning and chance

| Id | Given | When | Then |
|---|---|---|---|
| **P1** | A salary negotiation (checked), then an entry whose requirement holds only at the old pay, and a seed where the raise succeeds | `end_week` | The raise applies; the later entry is skipped with its reason, costs no time or money; the week resolves |
| **P2** | An entry that is valid only if the earlier negotiation succeeds | `plan.add` | Refused with the resolver's reason; the plan is unchanged |
| **P3** | A plan that `plan.remove` has left with an `ok: false` entry | `end_week` | Refused naming the entry; state is byte-identical; after fixing the plan, the same seed gives the same draws as never having tried |
| **P4** | A checked maintenance and a seed whose check fails | `end_week` | Time, money and the maintenance clock equal the preview exactly |
| **P5** | The P1 fixture with a seed whose check fails | `end_week` | Both entries run; nothing is skipped |
| **P6** | Any plan accepted entry by entry under `strict` | `end_week`, over 100 seeds | No seed gets a refused week |
| **P7** | A plan with a checked entry, in the client | The player looks at the plan and confirmation | Both show the chance and say the preview shows the failed case |
| **P8** | A drawing entry followed by two others | Planning | The first is `guaranteed`, the two after it `conditional` |
| **P9** | A `shop` entry planned first | `plan.add` an action on the item it buys | Offered and accepted; after `plan.remove` of the purchase it shows `ok: false` |
| **P10** | An id that exists neither now nor in the preview | `plan.add` | Refused `unknown_target` |
| **P11** | An answered event with a checked choice, then other entries | `end_week`, over seeds | No entry is ever skipped because of the event's roll |

## Forecast and rewards

| Id | Given | When | Then |
|---|---|---|---|
| **F1** | Items with running costs, a consumable, a vehicle due to break, rent, debt | Forecast, then `end_week` with no draws or events in play | Every forecast line equals what the week did |
| **F2** | A job one warning from dismissal and no `work` planned | Forecast | Shows the dismissal and severance |
| **F3** | Events, opportunities and a check below 100 | Forecast | Each kind is in `uncertain`; no drawn value or outcome is shown |
| **F4** | A drawing entry whose chance is 100, then another | Planning, then `end_week` | The check succeeds in preview and week; the later entry is `guaranteed` |
| **F5** | A hiring check at 100 (`maximumChance` 100) | Forecast, then `end_week` | The forecast already shows the hire's effect on next week; the week agrees |
| **RW1** | Each reward type with one bad value, from each source | Tier 1 | Rejected, naming source and reward; the valid form passes |
| **RW2** | One source granting two modifiers in a week | Week end | Two effects with distinct ids, the same on replay |

## The employment week

Job A pays 200, job B pays 300, B's hours differ from A's, and attendance is required for pay.

| Id | Given | When | Then |
|---|---|---|---|
| **W1** | Unemployed, an application resolving this week | Week end | No wage; B is held afterwards; its hours are committed from the next week; 300 after the first worked week |
| **W2** | Holds A, has worked, application for B resolves | Week end | Paid 200; B held; no attendance, warning or promotion judgement on B this week |
| **W3** | Holds A, has worked, a dismissal rule trips with `severanceWeeks` 2 | Week end | Paid 200 plus 400 severance; unemployed |
| **W4** | W3 with an application for B also resolving | Week end | A ends as dismissed with 600 paid; B starts with no warnings |
| **W5** | Holds A, has worked, a promotion to B (300) succeeds | Week end | Paid 200 this week and 300 for the next worked week; tier recorded now |
| **W6** | Holds A, plan: `accept_opportunity` for B then `work` at A's workplace | `end_week` | Both run; paid 200; committed hours this week are A's; next week they are B's |
| **W7** | Unemployed, plan: accept B then `work` | `plan.add` of `work` | Refused `requirement_unmet`; no wage this week |
| **W8** | An accepted offer and a resolving application in one week | Week end | The offer's job is held; the player is told the application lapsed |
| **W9** | Holds A, did not work, changes to B | Week end | No wage; the change happens |

## Courses within a week

| Id | Given | When | Then |
|---|---|---|---|
| **C1** | A plan of `enroll_course` then `attend_class` for it | `plan.add` of the second | Refused `time_not_committed`; after week end the course week count and misses are 0, and next week it is committed and attendable |
| **C2** | A committed course | `withdraw_course`, then enrol again, then `attend_class` | This week's hours stay; the attendance is refused; no credit |
| **C5** | A course whose hours did not fit this week | `plan.add` of `study` or `attend_class` | Both refused `time_not_committed`; no progress (`study` needs the follow-up engine fix) |
| **C3** | Two courses of which only the first fits | Week start | The first by enrollment order is committed; the second is refused and counted missed |
| **C4** | A course in its last committed week, attended | Week end | Completes and grants its rewards once; an enrollment made that week gains nothing |

## Needs and money at week end

| Id | Given | When | Then |
|---|---|---|---|
| **X1** | A 10-unit job, energy 0, an energy threshold committing 7, floor 3, the player at the farthest location | Week start | 7 units committed, the job not committed, 7 free; travel home and `rest` fit |
| **X2** | X1 after that rest | Next week start | The energy threshold no longer applies |
| **X3** | A 10-unit job, a 5-unit course, floor 3, no need past a threshold | Week start | Job committed, course not (15 over 14), 4 free; `attend_class` and `study` refused |
| **X6** | A passed threshold of 7, an effect committing 2, one freeing 3, a 10-unit job, a 3-unit course, floor 3 | Week start | Block 1 is 6; the job (10 over room 5) is not committed; the course is; 9 committed |
| **X4** | Cash 0, an owned item costing 200 a week, `rentShortfall: "arrears"` | Week end | Cash stays 0; debt rises by 200 with its own reason |
| **X5** | X4 with cash 50 | Week end | Cash 0; debt rises by 150 |

Commitments (X cases are in the next section): **W10** holds A, attendance-only pay, A's hours do not fit this
week: `work` is refused `time_not_committed`, no wage, counted as missed. **W11** works overtime at A, changes to B
at week end: the overtime is paid at A's rate and nothing of it carries to B.

## Thefts

A pickpocket takes up to $20 and a mugging up to $30 as the event fires, after that week's bills and before the
goals are judged. Cases are in `src/campaigns/stable-life.theft.test.ts`.

| Id | Given | When | Then |
|---|---|---|---|
| **T1** | A pickpocket with any amount of cash | It fires | The lesser of the cash and $20 is gone and recorded; cash is never negative |
| **T2** | T1 | Report it | All but $8 of what was taken comes back, once; the loss is the lesser of the cash and $8; one time unit; 4 stress |
| **T3** | T1 | Write it off | Nothing comes back; free, no time; 8 stress |
| **T4** | T1, then money earned or spent before the answer | Report it | The same amount comes back |
| **T5** | A theft in the last week, or one that brings on a failure | Week end | The loss and its stress stand; no answer is left to give |
| **T6** | A theft in an otherwise winning week | Week end | The goals are judged on the cash after the loss; if that stops the win, a later report can earn it back |
| **T7** | A pending theft | Before answering | The amount taken and what each answer returns are shown, apart from the answer's time and price |
| **T8** | A mugging | Go after them, and succeed | What was taken comes back with its stress; failing returns nothing and takes no more |

## Other harmful events

The flu, the dentist, the boiler, the friend's favour and the fridge take their harm to health and happiness as the
event fires, and the flu takes the energy every answer shares. Cases are in `src/campaigns/stable-life.harm.test.ts`
and, for saves from before, `client/test/harm.test.ts`.

| Id | Given | When | Then |
|---|---|---|---|
| **H1** | Any of the five | It fires | The harm has landed and the response waits |
| **H2** | H1 | Answer either way | The two together come to what that answer came to before, where no need stops at an end of its scale or crosses a weekly threshold (H5) |
| **H3** | H1 | End the week without an answer | Refused `event_response_pending`; nothing is chosen |
| **H4** | One of the five in the last week | Week end | The harm stands before the goals are judged; a flu can take 62 health below the goal of 60 |
| **H5** | Harm that stopped at 0, or a threshold it now reaches a week earlier | Answer | The answer may leave more than before: happiness up to 4 (favour) or 3 (fridge); health up to 3 when stress of 80 or more takes it to 0 in the answer week (health about 19 or less). The free favour and fridge answers can cost 5 more stress |
| **H6** | A flu that takes the last of the player's health | Week end | The game is over before an answer can be given |
| **H7** | A save from before, with one of the five waiting | Open and answer | The owed harm applies, and the answer comes to what it did there |
| **H8** | Any of the five as a week ends that would have won | Week end | The win is blocked or delayed. In week 1, measured at the start of the week: health 63 to 72 (flu), 63 to 68 (dentist), 63 to 66 (boiler); happiness 62 to 65 (favour), 62 to 64 (fridge) |
| **H9** | A save from before, waiting, at low health | Open and answer | The answer may leave more health than it did there (largest found in the tested range: 6 flu, 6 dentist, 3 boiler), and a few such saves that ended the game there play on (flu ending at 7 health, boiler at 4); health can show 0 while the game is still playable |

A week is judged in this order: events, then goals, then failure. A goal and a failure met together count as a
win (`goals_win`, unchanged). So the harm can block or delay a win (H8) but cannot turn a winning week into a
failed one: the goal needs 60 health, the largest harm is 10 and failure needs 0. The player-facing statement is
in the game design, under events.

## Borrowing

The limit is half of the wages paid over the last four weeks, less the debt. Cases are in
`src/campaigns/stable-life.borrowing.test.ts`.

| Id | Given | When | Then |
|---|---|---|---|
| **L1** | A player who has not been paid | Borrow | Refused `credit_limit_reached` |
| **L2** | Four weeks of wages and no debt | Borrow | Up to half of their total, and no more |
| **L3** | Four weeks without a wage | Borrow | Nothing is left to lend |

## Saves across builds

| Id | Given | When | Then |
|---|---|---|---|
| **S1** | A save from this build | Load | Byte-identical `serialize()`; replaying seed and log matches; history shown |
| **S2** | A save from the previous version, migration with no steps | Load | Loads; `replayCompatible` false; continues in a new slot; original unchanged; history unavailable |
| **S3** | A save two versions old | Load | Refused as unreadable version; bytes unchanged |
| **S4** | A save from a newer version | Load | Refused likewise; bytes unchanged |
| **S5** | A build whose engine commit or content digest differs from the manifest for its campaign version | CI | Fails |
| **S6** | A `replayCompatible` save whose replay does not reproduce it | Open the journal | "History unavailable"; play continues |
| **S7** | Each published version's kept envelope, and the `0.1.0` one | CI | Loads, or the build fails |
| **S8** | A `0.1.0` Stable Life envelope | Load under `0.2.0`, play a week, save | Loads with `replayCompatible` false; progress kept; the game can still be won or lost; the resave loads |
| **S9** | Historical engine fixtures and snapshots, unedited | Engine CI on a candidate | All replay identically |

## Recovery

| Id | Given | When | Then |
|---|---|---|---|
| **B1** | Main file truncated, `.bak` good | Read | `recovered`, the player is told; main and `.bak` bytes unchanged; writes to the slot refused; play continues in a new slot |
| **B2** | Main and `.bak` both damaged | Read | `damaged`, reported; no file changes |
| **B3** | Main missing, `.bak` present | Read | `recovered`, reported |
| **B4** | After B1, the app restarts | List | The slot still shows as damaged |
| **B5** | A damaged slot | The player confirms removal | Its files are in quarantine, byte-identical |
| **B6** | A browser record that is not a valid `SlotRecord`, with a readable `previous` | Read | As B1: reported, kept, new slot |

## Release qualification

Checked by review of the verification report.

| Id | Given | Then |
|---|---|---|
| **Q1** | One required check reported unverified | Not qualified |
| **Q2** | Q1, waived by the owner by name and recorded | Qualified, with the waiver listed |
| **Q3 (R)** | A Release row of §5 is absent and unwaived | Release not qualified, whatever else passed |
| **Q4 (R)** | The AI rival is absent | Release not qualified; the report does not list it as optional or deferred |
