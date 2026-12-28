# Ogre reference analysis

The repository copy of the analysis made on 2026-12-28 against the Ogre snapshot (archive SHA-256
`489344c1e6cb89608fb1e087816a9a2526d534e0d918ba9b2e8d2c7c8b3ae990`, source commit
`cea77e440f0ead4dff30b3bee59fb6620c456bb9`, specifications at `63efd08`). The archive itself stays out of this
repository. Only its extracted rules engine was run; interface statements come from reading the code.

## Findings behind the calls

- Ogre resolves actions immediately in a 60-hour week, then runs its rival, rent, interest, investments, theft,
  breakage, job loss, an economy shift and one mandatory event. Twelve places in a ring, one ladder of 8 jobs,
  6 courses in fixed order, 3 housing levels, no failure state without the rival.
- The lottery pays about 6 times its stake without limit: $20,000 returned $121,308 over 2,000 seeded weekends.
- Debt cannot be repaid: `repay` and `borrow` exist but no action offers them. An idle player owed $107,761
  after 100 weeks.
- An idle player lost to the rival in 112 of 200 seeds, median week 61; 88 were unfinished at week 300.
- Clothes and qualifications are checked at hiring, never at work. Some interface text no longer matches the game.
- A cross-device save checks only some fields, unreadable saves are ignored silently, and the online server
  accepts whatever state a client sends.
- No licence file covers Ogre's own code, text or art. Nothing of it is reused here.

## Mechanics

*Call*, *why* and *criterion* are the analysis's own. **Release criterion** is what `40-initial-release.md`
holds the game to where it differs; an empty cell means the criterion stands. *Stage* is when it is first
required: **S** first slice (and the release), **-** not required.

| Id | Mechanic | Call | Why | Criterion | Release criterion | Stage |
|---|---|---|---|---|---|---|
| **O1** | Week boundary and event timing | Keep spec §11.5 | Spec events cost time next week. Ogre forces a free modal choice | An event rolled in week N is offered at the start of N+1 and spends that week's units |  | S |
| **O2** | Immediate actions vs a weekly plan | Adapt | Instant feedback plays well. The spec's plan and preview contract still has to hold | Each chosen action shows its result and remaining units before the next choice, and replay of the log is byte-identical | Changed: the weekly plan stays. Each entry shows its previewed result and remaining units before the next choice; a rolled entry shows its chance and the failed case | S |
| **O3** | 60-hour budget | Reject | 14 units is the decided model | New week shows 14 units less commitments. Over-budget actions are refused with a reason |  | S |
| **O4** | 12-place ring map | Reject | The spec's 8-location graph already makes routing a choice | Travel costs and links equal spec §16.2 |  | S |
| **O5** | Travel cost on every destination, one click to go | Adopt | Makes the routing trade-off visible | Every destination shows its total cost. Unaffordable ones are disabled with the shortfall. A multi-hop click spends the same units as the separate hops |  | S |
| **O6** | Reason shown on every unavailable action, preview before travel | Adopt | Matches vision §3.2 | No disabled control lacks a reason. Destination actions and costs are visible before travelling |  | S |
| **O7** | Three meters (food, energy, happiness) | Reject | Health and stress carry the spec's trade-offs | All five needs are shown and each changes a decision in a test playthrough |  | S |
| **O8** | Forecast before ending the week | Adopt | Prevents surprise hunger or rent penalties | The confirmation lists rent due, food cover and unused units, and they match the resolved week | They match where no draw in the plan succeeds; where one can, the confirmation says the forecast shows the failed case | S |
| **O9** | Weekly ledger and activity log | Adopt | Explains what changed and why | Every change in cash and needs has a log line with its cause, and the lines sum to the difference |  | S |
| **O10** | Cash, bank and debt | Keep spec | Ogre's debt is a one-way trap | Borrow, repay, deposit and withdraw are all reachable. Debt can be cleared from a fresh game | First slice: borrow and repay, and debt can be cleared. Deposit and withdraw are reachable in the initial release | S |
| **O11** | Shortfall turns silently into debt | Reject | Spec §9.4 escalates with warnings | Missed rent goes overdue, warning, penalty, notice, then eviction, one visible step per week |  | S |
| **O12** | Lottery | Reject | Dominates every other income | Simulation finds no unlimited action with positive expected cash |  | S |
| **O13** | Bonds, stocks, penny stocks and bank interest | Defer | Adds money management without serving the first scenario | No investment action in the initial slice |  | S |
| **O14** | Mugging that takes all cash on arrival | Reject | 7% total loss with no warning feels arbitrary. Theft fits events tied to housing safety | Any theft is a logged event with a cause and a mitigation |  | S |
| **O15** | Visible economy trend and price shifts | Adapt | Gives pressure. Spec §15 already limits its scope | Offered prices and wages equal those charged. A trend change is announced in the weekly summary | Deferred: only "offered equals charged" is required | S |
| **O16** | Buying a newspaper to forecast the economy | Reject | The forecast text says almost nothing, and headlines are world-building in the voice guide | Headlines cost nothing and change no state |  | S |
| **O17** | Next-job panel listing missing requirements | Adopt | Gives a clear route upward | Each locked job lists every unmet requirement with current and needed values |  | S |
| **O18** | Single 8-rung ladder | Reject | Multiple viable paths are required | Seeded playthroughs win by at least two different career paths |  | S |
| **O19** | Random raise request and random layoffs | Adapt layoffs, defer raises | Job risk is useful when it has a visible cause | A layoff only follows a stated economy or performance condition shown the week before | Layoffs deferred too. A dismissal only follows a warning shown in an earlier week | S |
| **O20** | Clothing needed for better jobs | Adopt the requirement, defer wear-out | A clear purchase-to-career link. Expiry adds upkeep for little choice | A tagged job refuses without the clothing and says so |  | S |
| **O21** | Courses as counted sessions that cannot fail | Adapt the progress display only | Spec courses have attendance, study and failure | Enrolled courses show progress, weeks left and failure risk |  | S |
| **O22** | Study items that shorten sessions | Defer | Depends on time modifiers the content may not support | None for the initial slice |  | - |
| **O23** | 3 housing levels, rent every fourth week, rent lock | Keep spec (4 types, weekly rent) | Weekly rent gives steadier pressure | Rent is charged every week at the listed price |  | S |
| **O24** | Breakage, repair, pawning, cheap but fragile goods | Defer | Good trade-off, not needed to finish the scenario | None for the initial slice |  | - |
| **O25** | Purchases that trigger their own later events | Adopt as a content pattern | Makes buying consequential | At least 3 items gate an event that cannot fire without them |  | S |
| **O26** | Every event has an affordable choice | Adopt | Prevents a stuck week | Every choice event has an option costing no money and no more units than are left |  | S |
| **O27** | Ogre event and place writing | Reject | Absurd tone, crude words and real brands conflict with the voice guide and vision §5 | No Ogre string appears in campaign content |  | S |
| **O28** | Goal progress bars | Adopt | Shows distance to finish at a glance | Each goal condition shows current value, target and any streak length |  | S |
| **O29** | All goals at once, adjustable, no deadline | Keep the spec's 52-week scenario, defer custom targets | A finishable scenario is required | Win and loss are both reached by seeded playthroughs, and week 52 ends the game |  | S |
| **O30** | Rival goose racing the player | Defer | Not needed for a finishable first slice. The spec's rival needs its own random stream and fair rules | No rival in the initial slice, and the mode label says so | Required for the initial release: the tests of 40 §4 pass | S |
| **O31** | Score, best score, keep living after the end | Defer | Not specified | None for the initial slice |  | - |
| **O32** | Autosave after each action and exact resume | Adopt | Removes lost progress | Close and reload mid-week gives byte-identical serialize() output |  | S |
| **O33** | Client-side save repair and partial validation | Reject | The engine owns deserialize and migration | A corrupt save shows an error and is not overwritten |  | S |
| **O34** | Accounts, cloud sync, online turns | Reject | Vision §5 non-goals | No network is needed to play | The Windows host plays offline; the web build needs the network only to load | S |
| **O35** | Keyboard play, phone layout, reduced motion, focus handling | Adopt | Low cost when built in from the start | A full week is playable by keyboard alone and at 390 px width | Also: reduced motion is respected and focus is visible and managed | S |
| **O36** | Offline PWA | Defer | The Windows host covers local play | None for the initial slice |  | - |
| **O37** | Translation by rewriting page text | Reject the method, defer Bulgarian | The spec uses string keys | All visible game text resolves from keys | The Bulgaria culture pack is a Release row of 40 §5 | S |
| **O38** | Short intro and first-step hint | Adopt | New players need one obvious first action | A fresh game names one reachable action that leads to income |  | S |
| **O39** | Synthesized sound, dark theme | Defer | Polish | None for the initial slice |  | - |
| **O40** | Ogre art and city layout | Reject | Wrong tone, and the ring board resembles the reference game's layout (an inference, not a legal review) | All shipped art is new |  | S |
