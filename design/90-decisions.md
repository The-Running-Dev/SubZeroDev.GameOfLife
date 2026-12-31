# Decision log

Append-only. Newest at the top. The rejected alternatives are the point — without them, every future session relitigates the same choice.

## Open
<A staging area, not a home. Things noticed mid-slice that were deliberately not acted on. `/track` turns each into a GitHub issue and removes it from here. An item that is a *decision* rather than a *todo* belongs below as an entry, not in an issue.>

---

### 2026-10-06 — Remove the per-repository SessionEnd cost hook
Context: `.claude/settings.json` ran `pwsh … tools/Measure-Session.ps1` on `SessionEnd`, but that script no longer exists — it left this repository when the kit moved to a single home install, and the kit later ported it to Node as `measure-session.ts` — so the hook failed at the end of every session. The kit's setup installs one global `SessionEnd` hook in `~/.claude/settings.json` that logs every project.
Chosen: remove this repository's `hooks.SessionEnd` entry, in the AgentKit sync to `v2026.10.06.1`. Nothing else in `settings.json` changes.
Rejected: point it at `measure-session.ts` — the global hook already runs that script, so every session would be logged twice; leave it — it keeps failing at every session end.

### 2026-10-04 — Design state adopts the current kit's checker; CI's pinned runtime is the interim
Context: CI's `verify` job rebuilds the kit-owned tools #130 removed from three pinned AgentKit commits — `5095a55` for the pre-S19 runtime, `6b32e7d`'s `Read-DesignState.ps1` over it, `fcde2c1` for `Test-Companion.ps1`. That materialization came in with #132 and #134 and no entry here. The kit's own checker at `6292aeb` reports 130 blocking findings against the same tree, which #138 left unattributed. /reconcile attributed all of them: 61 are records anchoring files #130 removed, 67 are the record-format change the 2026-08-30 S19 deferral held back (with 29 records the current reader cannot parse), and 2 are heading collisions in `design/10-design.md`. None is a tree defect; a green CI and a red local run were two different checkers.
Chosen: The current kit's checker is the one this repository answers to. Until the adoption lands, CI's pinned runtime stays the gate and the 2026-08-30 deferral stays in force. The adoption is staged in `## Open` for `/track`; its contract amendment belongs to `/spec`.
Rejected: Recording the pinned runtime as authoritative — keeps two checkers indefinitely, which is what cost the 2026-10-03 `/next` and #138's `/sync` their attribution. Restoring the 31 files into `tools/` — undoes #130 and re-forks kit copies the kit no longer distributes, while the 67 format findings remain under the current kit regardless. Doing the adoption in this pass — it is a contract amendment and a slice, neither of which /reconcile owns.
Reversibility: cheap now — one entry and one staging bullet. The adoption itself is expensive to reverse once records are retired.

### 2026-10-04 — Event chains are declared on the campaign source, now that the pin carries #472's fix
Context: The 2026-09-15 entry attached Stable Life's event chains to the built campaign until engine #472 let the source declare them. #132 advanced the engine pin to `cb64a05` (GameEngine #504, #472's fix), moved both chains onto the campaign source, removed the spread, and added a source-level test; the export's digest did not change. No entry recorded that the condition was met. Found by /reconcile.
Chosen: Supersede the 2026-09-15 entry. Event chains are authored on `SimulationCampaignSource` like every other collection.
Rejected: Leaving the 2026-09-15 entry accepted — the log would describe a workaround the tree no longer carries.
Reversibility: cheap — one record's status.

---

### 2026-09-16 — The vehicle running cost #108 closed without is staged in `## Open`, not tracked by reopening #108
Context: Engine W112 levies `ItemDefinition.weeklyCostCents`, and #108's title and second and third
criteria covered a vehicle's weekly running cost. #108 closed after the uniform and coat effects
landed, with no item setting a nonzero `weeklyCostCents`; the only record of the owed content is the
`stable-life.ts` header's "content still owed". Found by /reconcile against the tree at `3b75b3e`.
Chosen: A `## Open` item for `/track` to file as its own issue. #108 stays closed and unedited. No
content is authored and no cost figure is chosen in this pass.
Rejected: Reopening #108 — it also carries the bicycle, toolkit and sewing-kit effects the engine's
2026-09-15 decision deferred, so it could not close again until an engine change nobody has
scheduled. Recording that the bicycle stays without a running cost — it leaves a §10.2 expense the
pinned engine can express unauthored and untracked, which is the silent debt the comment already
was. Authoring the cost here — content slice work, and the figure is not one the corpus states.
Reversibility: cheap — one staging bullet.

---

### 2026-09-16 — `event-car-breakdown`'s id-named vehicle gate is pinned to the catalog's vehicles by a test
Context: #107 re-authored `event-car-breakdown` as an `exists` over `player.inventory` with
`definitionId equals "item-used-bicycle"`, because a `where` reads only the inventory item, never its
definition's tags or category (engine W111.5; the definition join is an engine-side open item). The
site names the narrowing, so CP10's visibility holds — but CP10's own line forbids a form that can
become wrong without anyone editing it, and a second `vehicle`-tagged item would leave the gate
narrower than its site says while engine W113's transport waiver counts it. Found by /reconcile
against the tree at `3b75b3e`.
Chosen: `stable-life.test.ts` asserts the ids the gate names equal the catalog's vehicles (tag
`vehicle` or category `vehicles`), and the site cites the test. Checked by tagging
`item-basic-toolkit` as a vehicle: the test failed, and passed again once reverted. The test goes
when a pin lets a `where` join to the item's definition and the gate is re-authored on the tag.
Rejected: Staging it in `## Open` — the hazard stays unguarded until the issue is picked up. Recording
the id-named form as compliant on the strength of the site comment — CP10's paragraph already says
a narrowing that can drift without an edit is the forbidden kind, and a comment is not a check.
Reversibility: cheap — one test and one comment.

---

### 2026-09-15 — Event chains attach to the built campaign until engine #472 lets the source declare them
Context: Engine W102 made every `chainId` resolve to a declared `EventChainDefinition` (Tier 1
`dangling_reference`), but only `SimulationCampaign` carries `eventChains` —
`SimulationCampaignSource` does not, so `buildSimulationCampaign` cannot lift a declaration an
author writes. `stable-life.ts` spreads `STABLE_LIFE_EVENT_CHAINS` into the built content in
`buildStableLifeCampaign`, a choice recorded nowhere. The gap is engine issue #472, open. Found by
/reconcile against the tree at `5c26382`.
Chosen: Keep the build-time spread, record it here, and cite #472 at the site. When a pin carries
the #472 fix, `STABLE_LIFE_EVENT_CHAINS` moves onto `stableLifeSource` and the spread goes. No
contract change: the content still leaves through the published builder, and CP1's surface is
unchanged.
Rejected: Dropping `chainId` from the two chained events — it loses the chain scoping the events
rely on, and a chained event without it is a different event. Hand-editing the export to add the
declaration — `scripts/check-clean.mjs` fails any `content/` that differs from what the sources
produce, and `AGENTS.md` forbids hand edits there.
Reversibility: cheap — one constant moves and one spread is deleted.

---

### 2026-09-15 — Item-effect and NPC-memory comments follow the pinned surface, and the content stays owed to #108 and #110
Context: Pin `b017f06` brought engine W109 (`player.reputation.*` is a writable `Modifier` target)
and W110 (`NPCDefinition.startingMemories`, authorable through `NPCDefinitionSource`), and the
engine's 2026-09-15 decision on #108 settled the rest of §10.2: clothing uses reputation, a
computer's unlock belongs in job and course requirements with no engine change, and toolkit,
sewing kit and bicycle effects are deferred. `stable-life.ts`'s header still said no NPC memory
field exists and that every §10.2 item effect lacks a target, and the events note listed the old
target set. Found by /reconcile against the tree at `5c26382`.
Chosen: Correct the comments to the pinned surface — memories authorable and unauthored, uniform
effects writable and unauthored, the computer routed to requirements, the three deferred effects
omitted, vehicle weekly cost awaiting engine W113 — and comment on #108 and #110 that the engine
side landed. No content is authored in this pass, so the item descriptions that still tell a
player an effect "has nothing to write to" stand until #108 lands.
Rejected: Authoring the uniform's reputation modifier and the NPC memories now — that is content
slice work against §10.2 and §12.3, not a reconciliation, and doing it here would make this pass
generative. Leaving the comments — CP10 names an omission's cause at the site, and a stated cause
the engine has since removed tells the next author the work is blocked when it is not.
Reversibility: cheap — comments only.

---

### 2026-09-15 — The `.length` event gates are re-authored under #107, since W111 lapsed the 2026-08-31 premise
Context: The 2026-08-31 entry accepted `event-friend-needs-a-favor`'s and
`event-tutor-offers-extra-session`'s `.length` gates as CP10-compliant because no per-item gate
could be written: the pinned engine threw on `collection`. Engine W111 now resolves `exists`/`count`
over `player.relationships` and `player.education.enrollments`, with `where` reading
`RelationshipState.npcId` and `CourseEnrollment.status`, so `.length` is no longer the strongest
expressible condition. Issue #107 explicitly excluded these two events. Found by /reconcile against
the tree at `5c26382`.
Chosen: Bring both events into #107's scope with the four quantifier sites, correct their comments
to say the gate was the strongest available when authored and is re-authored there, and change no
condition in this pass. The 2026-08-31 entry is not reopened: its reading of CP10 (a named narrower
condition satisfies it) stands; only its premise that nothing stronger exists is overtaken.
Rejected: Keeping `.length` permanently as intended design — it leaves the events weaker than
§11.3 while the engine can express the corpus's gate, which CP10 permits only where the engine
cannot. A separate issue for the pair — two issues tracking one cause (content authored before
W111) and a second staging item in `## Open`.
Reversibility: cheap — an issue scope and comments.

---

### 2026-09-15 — S16.5's open item narrows to the credential requirement once W111 makes event quantifiers expressible
Context: `## Open`'s S16.5 item said `exists`/`count` are not expressible because
`conditions.ts` throws on `collection`. Pin `b017f06` brought engine W111, which resolves both over
exactly §8.2's seven collections, so every event quantifier the item named — and S21.5's two —
became expressible, while `player.education.credentials`, which §16.3's credential completion
requirement needs, is not among the seven. The file header, five event-site comments and two test
comments still stated the throw. S23.4's test asserts the item stays in `## Open` by the tokens
`S16.5` and `credential completion requirement`. Found by /reconcile against the tree at `5c26382`.
Chosen: Rewrite the item to what is true — the credential gap alone, still to be raised upstream by
`/track` — keeping both tokens so S23.4 still guards it; correct the header, site and test comments
to say W111 exists and the events stay narrowed pending #107; comment on #107 that the engine side
landed. The natural-key claims (`player.relationships.<npcId>.affinity` throws) stay, since they
remain true. No event is re-authored here.
Rejected: Closing the item outright — the credential half is still an engine gap and S23.4 exists to
keep it visible. Re-authoring the events in this pass — condition changes are slice work with their
own evidence, owned by #107. Leaving the text — a false open item briefs every later session that
the events are blocked.
Reversibility: cheap — one bullet and comments.

---

### 2026-09-15 — The catalog notice names projects and businesses, the two collections W101 made required
Context: Engine W101 made `projects` and `businesses` required on `SimulationCampaignSource`, and
`stable-life.ts` declares both empty. CP7 says an unwritten required collection is present and
empty, and the 2026-08-31 catalog-card decision says `contentNotice` names exactly the unwritten ones —
but the notice named three, and `stable-life.test.ts`'s empty-collection and catalog tests listed
seventeen collections, so the check that ties the notice to the empty set could not see the two.
Found by /reconcile against the tree at `5c26382`.
Chosen: Code follows the docs — the notice names all five unwritten collections, both tests list
all nineteen, the export is regenerated, and the header and catalog comments stop counting. The
count in `10-design.md` and `20-contract.md` was descriptive drift and now points at the test.
Rejected: Excluding W101's collections from the notice as engine-side scaffolding — a player-facing
card that omits empty collections is the enumeration staleness the 2026-08-31 decision removed, and
CP7 draws no line between old and new required collections.
Reversibility: cheap — one string, two test lists, and a regenerated export.

---

### 2026-09-02 — CP2 binds the invoked export, and the exporter's arguments are the error table's test seam
Context: CP2 read "`content/` has exactly one production writer, and it writes nowhere else", and
§ *Public surface* added that no parameter may make the exporter write elsewhere or write a subset.
The tree has both parameters one level below the command line: `exportContent(catalogEntries,
outputDir)`. `src/export-content.test.ts` drives it at a temporary directory to raise `WriteFailed`,
and at substitute catalogs to raise `CampaignDidNotBuild` and `ValidationRejected` — so the contract
forbade the seam its own error table needs, and the 2026-09-01 `WriteFailed` entry had already
chosen a real filesystem rejection over a stub, which cannot be aimed at the published directory
without publishing from it. Separately, the evidence check in `src/published-surface.test.ts`
resolves the exporter's writes to the binding spelled `outputDir`, which inside `exportContent` is
the argument shadowing the module constant — so it proved less than its name read. Found by
/reconcile against the tree at `9cf09d0`.
Chosen: Scope the contract to the invoked surface — CP2's second clause, and the `--out-dir`/`--only`
sentence — and state the seam, why it exists, and the obligation it carries: a test that leaves
`content/` differing from the committed export has failed whatever else it asserted, which is what
every such test already ends on. The evidence check's title and comment now say what it resolves.
This is the 2026-08-31 CP2/CP3 production-source scoping applied one level down, to the same rows,
for the same reason.
Rejected: Removing the parameters so CP2 is literally true of the function. It makes the row
self-evident and costs the `WriteFailed` fixture — with no output directory the test must mock the
filesystem or chmod the real `content/`, which is the stub the 2026-09-01 entry rejected by name.
Also rejected: recording the breadth as known and retained, which leaves the contract asserting an
invariant the tree does not hold — the shape 2026-08-29 (six SS invariants) refused.
Reversibility: cheap — one table row and two paragraphs.

---

### 2026-09-02 — S23.4's `## Open` guard is bounded on the section separator
Context: `## Open`'s S16.5 bullet says the item is kept there after filing "because S23.4's test
(`src/campaigns/stable-life.test.ts`) asserts this exact entry stays in `## Open`". It did not. The
test sliced from `## Open` to the next `## ` heading, and `## Open` is the last `## ` heading in the
file, so the bound was -1 and the slice was 93,055 of the log's 93,211 bytes — the assertion searched
the whole document. Verified by moving the bullet down among the dated entries: it still passed. The
one transition the guard exists to catch — the item leaving the staging area `AGENTS.md` says a filed
item leaves — was the transition it could not see, and had not seen since it landed at `79da1c8`.
Found by /reconcile against the tree at `9cf09d0`.
Chosen: Bound the slice on the `---` that closes `## Open`, which is the section's real end and does
exist. Verified by reverting in both directions: the corrected guard passes as the log stands, and
fails with the bullet relocated to either of two positions among the dated entries.
Rejected: Weakening the bullet to claim only that the gap is named somewhere in the log. Honest, and
it drops the retention rule the bullet exists for, leaving nothing checking the one fact
`AGENTS.md`'s staging-area rule and issue #107 both turn on. Also rejected: deleting the assertion,
which removes the only mechanical link between the campaign's CP10 omission and the open item that
records it, leaving the pairing to the full-audit path.
Reversibility: cheap — one expression.

---

### 2026-09-01 — SS6 records the one overlap in its bucket counts rather than the code losing it
Context: `Get-SpecSetBucketCounts` counts a reference as `Failed` when its status is
`Unresolvable` and it carries a finding, and separately as `Unresolvable`. A cross-repository
reference missing its pinned sha satisfies both, so it is counted twice: measured on a fixture,
`Held=0 Failed=1 Unchecked=0 Unresolvable=1 Total=1`, a sum of 2. SS6 said every subject was in
"exactly one" bucket and claimed `Code` enforcement, but `S4.6` ran only against the real corpus,
where all eight cross-repository references are pinned and the case cannot arise — so all 45
spec-set tests passed while the row was false. Found by /reconcile against the tree at `63fe38b`.
Chosen: Widen SS6 to say every subject is counted in at least one bucket and that the only
subject counted twice is a cross-repository reference also carrying a missing-pin finding, and
keep the enforcement an equality by subtracting that one closed overlap. `S4.6` gains a fixture
that produces it, asserting the overlap is exactly 1, that the four counts sum to `Total` plus
the overlap, and that no other category ever overlaps. Verified by reverting: narrowing the
`Failed` predicate to `Status -eq 'Failed'` fails the new case on `Expected 1, but got 0`.
Rejected: Narrowing the code so the reference is counted once, which was the recommendation and
is recorded here as known and retained — it would have restored a clean partition and read better
against SS9, at the cost of changing behaviour to satisfy a sentence when the sentence was the
thing that was wrong about the tree. Also rejected: weakening the enforcement to an inequality,
which would have made the row unfalsifiable; and reclassifying the reference as `Failed` only,
which contradicts SS9's "never broken" and breaks `S4.3`'s assertion that every cross-repository
resolution has status `Unresolvable`.
Reversibility: cheap — one row, one paragraph, one test case.

---

### 2026-09-01 — CP1's check decides the engine before the declared-packages fallback
Context: `isAllowedSpecifier` in `src/published-surface.test.ts` fell through to
`declaredPackages.has(packageNameOf(specifier))`, and `packageNameOf` reduces every engine
subpath to `@the-running-dev/game-engine`, which is a declared dependency — so
`@the-running-dev/game-engine/internal` was allowed by the very test CP1's `Evidence` cell names,
and `10-design.md` § *Alternatives considered* 7 makes the same claim. Confirmed by running the
predicate directly. Exposure was nil: the engine's `exports` map publishes exactly `.` and
`./authoring` with no wildcard, so the import could not resolve — but that is the dependency's
packaging holding a rule this repository states.
Chosen: Settle the engine before the fallback — an engine-scoped specifier is decided by
`PUBLISHED_ENGINE_SURFACE` alone and returns `false` otherwise — with a negative case asserting
both subpath forms are rejected and both published ones accepted. Verified by reverting: removing
the guard fails the new case on `expected true to be false`. The `packageNameOf` doc comment,
which claimed engine subpaths were "handled separately, by exact match", now says why the
fallback cannot be allowed to see them.
Rejected: Narrowing CP1 and §7 to claim only the relative-import half the test already covered.
Honest and free, but it downgrades a claim to match the tree, which is the direction
`90-decisions.md` (2026-08-29, six SS invariants gain the tests their Enforcement column already
claimed) refused, and it leaves a local invariant depending on a dependency's packaging. Also
rejected: recording it as known and retained, which leaves `Evidence` naming a test that does not
enforce the row.
Reversibility: cheap — one line and one test case, the price §7 already quoted.

---

### 2026-09-01 — SS10 names the result object, not the printed report line
Context: SS16 and SS18 are asserted against the line `Write-SpecSetReport` emits; SS10 was
asserted against the result object, by `S1.6`, while the printed line carries neither the commit
nor the tree state. One word — "the report" — was doing two jobs in one table, and a later reader
comparing SS10 against the printed line would find a gap that is not there.
Chosen: SS10 reads "the result object", matching what `Get-SpecSetGitInfo` populates and what
`S1.6` asserts, with a paragraph stating that the line and the object are different surfaces and
that `-Quiet` suppresses the line but can never suppress the object — which is why the object is
where the fact belongs. No code and no test changed, because neither was wrong.
Rejected: Adding the commit and tree state to the printed line so both readings hold. Marginally
better for someone skimming a CI log, and rejected because the object is already emitted on every
run and the change would buy a second copy of the fact to keep in step. Also rejected: leaving the
ambiguity, which costs a later reader exactly once and costs nothing to remove now.
Reversibility: cheap — one row and one paragraph.

---

### 2026-09-01 — The content path's gates use a two-value exit, and only "never 0" is contracted
Context: `scripts/check-clean.mjs` exits 1 for `GitUnavailable`, the same code it uses for
`ExportStale` — a gate that could not run reported identically to a gate that found a defect.
Every PowerShell tool here reserves 2 for *could not evaluate*, SS5's whole split exists to stop
those two collapsing, and I19/I20 hold the same line for the design-state checker. Nothing
recorded why the content path does not follow it, so the next reader meets it as an apparent
oversight. Noticed by /reconcile against the tree at `63fe38b`.
Chosen: Record it. CP13 contracts exactly one thing — that no content-path step exits 0 for a
comparison or a build it could not make — and the two-value exit satisfies it. Nothing consumes
the distinction: CI chains the steps with `&&`, `package.json`'s composed `check` chains them the
same way, and `/verify` reports a discovered gate by its step name and its pass/fail, not by which
non-zero code it returned. The distinction SS5 protects is between *statuses a reader acts on*,
and on this path both non-zero cases have the same action — read the message, which names
`ExportStale` or `GitUnavailable` in as many words.
Rejected: Adopting 0/1/2 across the content path. More consistent on its face, and rejected
because it is a behaviour change plus a test update in service of a distinction no consumer reads,
and it would pull `package.json`'s composed `check` and the CI step into the same question for no
gain. Also rejected: leaving it unrecorded, which is what this section exists to prevent — the
silent assumption being that a red content gate always means "found something".
Reversibility: cheap — the entry is a record, and adopting 0/1/2 later is one `process.exit`.

---

### 2026-09-01 — The exporter raises `WriteFailed` rather than letting the filesystem's error escape
Context: `20-contract.md` § *Content path errors* gives the exporter a five-row table, and
`scripts/export-content.ts`'s own docstring says its errors carry "the contract's own reason".
Two rows had producers. `SurfaceChanged` and `SubmoduleAbsent` correctly had none — the contract
says in as many words that the typecheck and module resolution raise them, before the exporter
runs. `WriteFailed` carried no such note and no producer either: a filesystem rejection inside
the write loop escaped as a bare errno, so the one row the contract singles out as *not* leaving
`content/` byte-identical, and the one failure `10-design.md` calls the only partial-failure
window in either system, was a reason no caller could ever branch on. Found by /reconcile
against the tree at `4cfac44`.
Chosen: Wrap the write phase and rethrow as `ExportError("WriteFailed", …)`, carrying the
original error as `cause` so the path and the errno survive. `src/export-content.test.ts` drives
it through a real filesystem rejection — a regular file where a directory has to be — rather than
a stub, and asserts the reason and the cause. Verified by reverting: removing the wrap fails the
new case on `toBeInstanceOf(ExportError)`, and leaving the wrap with the wrong reason fails it on
the reason.
Rejected: Annotating the contract row to say the failure surfaces as the filesystem's own error,
the way the `SurfaceChanged` and `SubmoduleAbsent` rows already say they arise elsewhere. One
sentence, and cheaper — rejected because that row's `Caller does` cell tells a caller what to do
about `WriteFailed`, and a caller cannot branch on a reason the taxonomy names but nothing
produces. Also rejected: recording it as known and retained, which leaves the exporter's own
docstring claiming a table it satisfies two-fifths of.
Reversibility: cheap — one `try`/`catch`, one union member, one test case.

---

### 2026-08-31 — The catalog card names the unwritten collections rather than the authored ones
Context: `stableLifeCatalog.contentNotice` enumerated what was authored — "6 courses, 15 of 30
random events, 20 purchasable items, 8 NPCs and 3 starting backgrounds" — so every slice that
filled a collection had to revise a file it was not otherwise touching, and none did. It still
read "15 of 30 random events" after S21 wrote the other 15, and that sentence is published in
`content/stable-life.json`: the one thing a host shows a player before loading had been wrong
through four merged slices. `20-contract.md` § *Content path records* calls the card's fitness
fields "content-fitness statements rather than presentation flags", so a false one is the card
failing the job the contract gives it, not a cosmetic lapse.
Chosen: The notice names the collections that are *unwritten* and nothing else, and
`stable-life.test.ts` asserts it names exactly those and none of the authored ones. The empty set
only ever shrinks, the suite already asserts precisely what is in it, and the notice is now
checked against that same set rather than against a count a slice has to remember. Verified by
reverting: the old sentence fails the new case on `courses` and passes once restored.
Rejected: Correcting the counts and adding a test that matches each number in the notice against
its collection's length — it keeps the richer sentence a player reads, and is rejected because
the assertion then has to find numbers inside an English sentence, so it couples to the phrasing
and breaks on a harmless rewording. That is the prose-comparison brittleness this repository
avoids elsewhere by comparing ids. Also rejected: correcting the counts and adding nothing, which
would be the fourth slice-sized fix to this string with nothing to stop the fifth.
Reversibility: cheap — one authored string, one test case, and a re-export.

---

### 2026-08-31 — A projected marker in the corpus is a finding; form consistency is checked per root
Context: `20-contract.md` claimed in two places — § *The marker vocabulary* and the
`DuplicateRegionId` row — that an id appearing in both marker forms "anywhere in the repository"
is raised by the spec-set index. Nothing enforced it for the corpus: `Get-DeclaredRegions` matched
only the declared form, and `IdCollision`, which does enforce the policy, runs over the
design-state document set that § *Artifacts of a unit kind* never resolves into
`docs/docs/games/`. The gap was not theoretical. Dropping `:declared:` from both markers of
`mirror-AttributeState` made the region invisible, took the obligation guarding the `wisdom`
defect the brief is named for with it, and the run still reported `Valid`, exit 0, with the
obligation count quietly down from two to one.
Chosen: A projected-form marker anywhere in the corpus is `MalformedRegion`, not a both-forms
collision. A both-forms rule would not have caught this at all — the typo drops `:declared:` from
the start and the end together, so the id never appears in declared form and there is nothing to
collide with. The corpus has no projector (SS1 makes every module read-only), so a rendered region
there is always wrong and can be rejected on its own. `MalformedRegion` absorbs it rather than a
new reason being minted, on the reasoning that widened `AnchorMissing` and `EnforcementUnevidenced`
rather than splitting them. The two contract sites are narrowed to what is actually checked —
`(document, id)` uniqueness within the corpus — and the half that stays open is named: an id
declared in the corpus and projected outside it is checked by neither root, because CP9 keeps the
spec-set checker to one corpus root. The 2026-08-21 policy is untouched; only who enforces it
where is now written down truthfully.
Rejected: Correcting the contract and leaving the index alone — prose only, no code, and rejected
because it writes the silent retirement of an obligation down as accepted when the fix is one
alternative in the pattern the file already owns (SS2) plus a test. Also rejected: adding
`docs/docs/games/*.md` to § *Artifacts of a unit kind*'s document row so `IdCollision` covers the
corpus, which would make the repository-wide claim literally true — rejected because it raises
`UnrecordedArtifact` on all eight corpus files at once, and changes the installed design-state
path's policy for another path's benefit, the shape `90-decisions.md` (2026-08-30, the content
path is contracted as a third scope) already rejected by name when it declined to make
`src/campaigns/` a unit kind.
Reversibility: cheap — one regex alternative, one guard, one test, and three prose edits.

---

### 2026-08-31 — The `lifecycle-` marker vocabulary is reserved to the derived concept set
Context: `Test-SpecSet.ps1`'s concept check raises a third finding the contract's § *Checks* table
does not list — a `lifecycle-` region whose name is outside the derived concept set — and S6.5
tests it. § *Authored records* meanwhile says stateless mechanisms "are outside the derived
concept set and are judged on the full-audit path", which reads as the checker staying out of the
way for them, while the check next door fails the build on one. Two readings of one rule, with the
code and the prose each holding a different half.
Chosen: The contract gains the finding row and the rule behind it — the `lifecycle-` vocabulary
is reserved to the derived set, a stateless mechanism's lifecycle is documented in ordinary prose
where the full-audit path reads it, and a region naming anything else is a finding. This is SS15's
rule one check over ("only a closed declaration may carry a mirror obligation") and is kept for
the same reason: what the reservation actually buys is the misspelling. `lifecycle-PlayerStat` is
otherwise an orphaned region every check silently skips, on a document the report then calls
clean. No new `SS` id is minted for it — an id is assigned once and never renumbered, and the
finding row plus the sentence already bind.
Rejected: Deleting the third variant and its S6.5 test, which makes the contract true as written
and lets an author put a stateless mechanism's lifecycle in a marked region. Rejected because it
removes tested behaviour to match prose rather than the other way round, and because it buys that
freedom by making the typo case silent — the mirror check flags "names a declaration that does not
exist" for exactly this reason, and the two checks would then disagree about the same mistake.
Also rejected: adding the row and leaving § *Authored records* alone — cheapest, and it leaves the
sentence still reading as though the checker stays out of the way, which is the two-readings state
this entry exists to end.
Reversibility: cheap — one table row and one paragraph, and the deletion stays available.

---

### 2026-08-31 — CP2 and CP3 are scoped to production sources, and the CP3 check is tightened to match
Context: `/reconcile` found CP3 ("Nothing in this repository reads a file under `content/`",
Enforcement `Code`, Evidence `src/published-surface.test.ts`) broken in the tree:
`src/check-clean.test.ts` reads `content/manifest.json` in order to perturb and restore it, which
is how the CP11 test proves `ExportStale` fires against the directory the gate actually guards.
Its own check missed it — the CP3 predicate resolved string-literal targets and otherwise flagged
only a target naming `contentDir` or `outputDir`, and the read went through `manifestPath`, one
hop from the path that was not innocuous. The same question had already been answered the other
way for CP2, whose check excludes `*.test.ts` with the reasoning in a code comment and nowhere
else, so the contract and its evidence asserted different rules and only one of the two rows knew
it. Two test files write under `content/` on the same footing.
Chosen: CP2 and CP3 both read "production source", and the carve-out is written into
`20-contract.md` § *Content path invariants* with the obligation it carries — a test that leaves
`content/` differing from the committed export has failed, whatever else it asserted, which is
why every such test ends on a `git status` assertion. `10-design.md` § *Module boundaries* and
§ *The combined graph* are scoped to match. The CP3 check is rewritten to resolve a file's local
bindings to a fixed point, so a read through any identifier built from a `"content"` segment or
from `contentDir`/`outputDir` is caught however many hops away the literal sits, and it is scoped
to production files as CP2's already was. It ships with a negative case asserting it rejects the
exact one-hop form that slipped through and accepts an equivalent read of `package.json`.
Rejected: Changing the tests to match the contract as written — run the clean check against a
scratch checkout with its own `content/` rather than the real one, and drop the `orphan.json`
fixture. Rejected because it removes the property `check-clean.test.ts`'s own header claims and
that makes the gate worth trusting: "a black-box test proves what a reviewer trusting the gate
actually gets, not what an internal function happens to return." A gate proven only against a
scratch directory is not proven against the directory a host fetches. Also rejected: scoping the
contract and leaving the check alone — one prose edit, no code, and rejected because it leaves a
`Code` row whose check would miss the next violation written the same way, which is the shape the
2026-08-29 entry below took six `SS` rows to task for; a scope written down and still unenforced
is the same defect one layer up.
Reversibility: cheap — two invariant statements, one paragraph, and one predicate. The rejected
scratch-checkout form stays available and is not foreclosed by either edit.

---

### 2026-08-31 — A `.length` narrowing on a collection field is CP10-compliant; S21.3 is fully met
Context: #103 landed S21 with S21.3 only partially met — of the three required conditions
(housing, an NPC relationship, a course in progress), only the housing one
(`event-boiler-gives-up`, on `player.housing.damage`) was authored; the other two were left
entirely unconditioned, on the reasoning that `player.relationships`/`player.education
.enrollments` are arrays with no addressable per-item field, and that a documented weaker
condition ("approximation") is exactly what CP10 forbids. A parallel session (this one)
started the same slice independently before #103 merged, authored the relationship and
course conditions as `player.relationships.length greater_than 0` and `player.education
.enrollments.length greater_than 0`, and reported S21.3 fully met. Two sessions reached
opposite conclusions about the same contract line (`20-contract.md` § *Content path errors*
CP10: "the source omits it visibly and names the omission... Never approximate: an
approximation is a silent divergence") on the same criterion, so this needed a decision
rather than either PR simply landing first.
Chosen: `.length` narrowing is compliant, and S21.3 is fully met. Verified directly against
the pinned engine (not inferred): `player.relationships.length` and `player.education
.enrollments.length` both resolve without throwing, correctly false on an empty array and
true once populated (`kinds/simulation/conditions.ts`'s generic per-segment walk treats
`.length` as an ordinary property access, since JS arrays carry a real `length` property).
The deciding distinction from the rejected `player.relationships.0.affinity` form: index
addressing names a *specific* NPC by position, so it is wrong the moment the array
reorders — a silent divergence, exactly what CP10's "never approximate" forbids. `.length`
names no item at all; it is an aggregate cardinality check that cannot be made wrong by
reordering, only ever weaker than the corpus's own per-item gate. That is the same shape of
narrowing S16.5 already used and shipped unchallenged across four merged slices
(`event-job-interview-invitation`'s "currently unemployed" stands in for "has a pending
application," a different and weaker question, not the one §11.3 asks either) — CP10's
"never approximate" is read as forbidding a *silent* divergence, and "the source omits it
visibly and names the omission" as satisfied by a narrower condition that is named as
narrower, not only by an absent condition. `event-friend-needs-a-favor` and
`event-tutor-offers-extra-session` (S21's own events) were updated to the `.length` form;
`event-landlord-inspection` and `event-neighbor-borrows-again` were left as before, since
S21.3 needs only one event per condition and a second relationship-shaped omission is still
worth keeping visible. The S16.5/S21.5 open item and `stable-life.ts`'s file header are
updated to a running total of four omitted quantifiers, not five.
Rejected: Leaving #103's landed reading in place (S21.3 partially met, escalate to the
engine repository or a `/slices` amendment before it can be fully satisfied) — the more
conservative reading of CP10, and rejected because a `.length` check is not a workaround
invented to dodge the rule; it is a real, engine-supported field the same shape as every
other narrowed condition already accepted in this campaign, so treating it differently here
would make CP10's own accepted precedent (S16.5) retroactively non-compliant too, for no
stated reason the corpus or the contract gives. Escalating to the engine repository is still
the right move for the *fully* correct per-item conditions (a real per-NPC relationship
gate, a real active-enrollment gate) — that gap remains open under S21.5 for
`event-landlord-inspection` and `event-neighbor-borrows-again` — but is not a reason to
leave a weaker, honestly-narrower, already-precedented condition unauthored when one is
available.
Reversibility: cheap — two `conditions` fields and their comments, revertible in one commit
if a future reading of CP10 draws the line differently.

---

### 2026-08-30 — /kit-sync merges four AGENTS.md additions; no other kit-owned file diverged
Context: `/kit-sync` fast-forwarded `~/.agent-kit` (`2f9c664` → `5095a55`, 4 commits: #168 `/clean`/`/next`/tier-stamp, #169 the 2026-08-29 contract revision, #170 S19–S22, and a work-mirror refresh). `Sync-Kit.ps1 -DryRun` reported zero `Divergent-Skipped`/`Collision-Skipped`/`Unmigrated-Blocked`/`RemovedUpstream` rows — every core (`clean.md`, `kit-help.md`, `redteam.md`, `track.md`, the four `Invoke-CodexCommand`/`Invoke-DoneHousekeeping` scripts and their tests) took the update outright, and `next.md` was a clean add with no name collision. `AGENTS.md` diffed against the kit's prior synced copy showed only this repo's own three prior edits (the *Project identity* section, the `/install-all` row order, the `docs.ps1`/`tools/*.ps1` parenthetical) — no new local edits since the last sync — so the only real question was which of the kit's newer `AGENTS.md` content to pull in. `CLAUDE.md`, `agent.md`, `.claude/COMPANIONS.md`, `templates/design/`, `.github/ISSUE_TEMPLATE/*` and `codex/PROFILES.md` were all byte-identical to the kit's copies at the prior sync commit, so none needed reconciling.
Chosen: Merged four additions into `AGENTS.md` verbatim, each an addition rather than a rewrite of anything this repo had customized: the `AGENTKIT_TIER` environment-stamp resolution paragraph (ahead of the existing configuration-then-self-report fallback) in *Vendor model aliases*; the `/next` row in *Command routing*; the derived-design-state-record exception to "no work lands on the default branch" in *Git and delivery*; and the force-delete-on-tip-comparison extension to the `/clean` delegation bullet, also in *Git and delivery*. Verified the merge left no unresolved kit content: diffing the merged file against the kit's current `AGENTS.md` shows only the same three pre-existing local edits, nothing else.
Rejected: Skipping the merge and leaving `AGENTS.md` as last synced — cheapest, and rejected because it leaves this repo's contract referencing none of `/next` (once installed), the `AGENTKIT_TIER` stamp `Invoke-CodexCommand.ps1` now sets, or the tip-comparison evidence `Invoke-DoneHousekeeping.ps1` now requires before a force-delete — three cases where the prose and the installed tooling would silently disagree.
Reversibility: cheap — four independent, easily-revertible AGENTS.md hunks; no tool or command behavior in this repo depends on them beyond what the newly-synced cores already assume.

### 2026-08-30 — The content path is contracted as a third scope with its own CP invariant namespace
Context: `/contract` ran against the extended `10-design.md`, which now designs two systems where it designed one. `20-contract.md` § *Contract scopes* named two standing paths with two id namespaces — `SS`, hand-authored for the spec-set checker, and `I<n>`, projected into the document from `design/state/invariants/*.md` for the installed AgentKit mechanism. The content path's design landed as system 2 with no contract scope at all, and two things it needs were undetermined by the design doc: which namespace its invariants take, and whether they become design-state records like the `I` rows or stay hand-authored like the `SS` rows. That second question is not free, because § *Artifacts of a unit kind* resolves the `script` kind to `tools/*.ps1`, so `src/campaigns/*.ts`, `scripts/export-content.ts` and `scripts/check-clean.mjs` sit outside every globbed unit kind and are unrecordable without adding one.
Chosen: A third scope, `CP<n>`, hand-authored in `20-contract.md` beside `SS`, with no `design/state/` records and no change to § *Artifacts of a unit kind*. The table gains an `Evidence` column the `SS` table does not have, and an em dash in it means the row is a requirement this contract asserts that nothing yet enforces.
Rejected: Extending the `SS` namespace to cover both systems — one prefix, no new convention to learn, and rejected because `SS` names a read-only PowerShell checker with a different owner, a different failure taxonomy and a different gate, and because ids are assigned once and never renumbered, so a namespace that turns out to have been shared is expensive to unpick and cheap to have avoided. Also rejected: recording the content path's invariants as design-state invariant records under a new unit kind covering `src/` and `scripts/` — the most consistent answer, and it is consistent with the wrong thing: it changes the installed path's policy (the glob table, and with it `GlobDisagreement` and `UnrecordedArtifact`) for a different path's convenience, and every row carrying `Enforcement: code` with no evidence would raise `EnforcementUnevidenced` and block the build immediately, for requirements no slice has landed yet. Also rejected: following the `SS` table's shape exactly and omitting the `Evidence` column — cheapest and most symmetrical, rejected because the 2026-08-29 entry below exists precisely because that shape let six rows claim `Code` while nothing enforced them; a table written after that finding can start with the fix rather than reproduce the defect and wait to be audited for it.
Reversibility: cheap for the column, expensive for the prefix — an id is cited by slices and issues once it exists, and renaming one is forbidden rather than merely awkward.

### 2026-08-30 — The engine's published surface is enforced by a check, not only by prose
Context: `AGENTS.md` § *Game content* says the campaign sources are authored against `@the-running-dev/game-engine` and its `/authoring` subpath "and nothing else", and that "reaching past those into engine internals is how a consumer stops being a consumer". Nothing enforces it. The engine repository enforces its own surface by packing a tarball — what is not exported is not there — and that boundary does not survive the submodule: `engine/src/engine/src/` sits inside this working tree, a relative path away from every campaign source, and the package's `exports` map is bypassed the moment an import is written as a path rather than as a package name. Such an import typechecks, runs, passes every gate, and keeps working until the pin moves or someone tries to run the campaign on a published engine version. The repository has already ruled on the general case: the 2026-08-29 entry below took six `20-contract.md` rows marked `Enforcement: Code` that no test enforced and wrote the tests rather than downgrading the claim.
Chosen: A test on the existing content suite asserts that no source in this repository imports the engine by anything other than its two published specifiers, and that no relative import escapes this repository's own sources. It rides a gate that already runs, in CI and locally, and adds no dependency. `10-design.md` § *Module boundaries* → *System 2* states the boundary and names this as its enforcement; the invariant itself belongs to the contract scope `/contract` adds next.
Rejected: Leaving the rule in `AGENTS.md` prose — the status quo, zero cost, and rejected because the submodule makes the violation easier than the compliant form and the failure is silent until it is expensive. Also rejected: an ESLint configuration with a restricted-import rule — the idiomatic answer and what the engine repository itself does, rejected because it buys a lint toolchain, its plugin tree and its own configuration surface for one rule, in a repository whose content gate is four commands long; that is a new dependency in the sense this repository requires a logged decision for, and a test can assert the same thing against files it already reads. Also rejected: consuming a packed tarball instead of the submodule source, which reproduces the engine's own boundary exactly and is the most honest form of the constraint — rejected as not currently available, because the authoring surface this content is written against exists in no published version, which is why the submodule was chosen in the first place. It becomes correct the moment the engine publishes a version carrying that surface, and this check is what keeps the sources honest until then.
Reversibility: cheap — one test, and both rejected forms stay available.

### 2026-08-30 — A published campaign's provenance stays in git, not in the artifact
Context: The exported JSON under `content/` is a pure function of the campaign sources and the pinned engine, and it records neither. A behavioural change in the engine can change every published byte with no source edit, so "which engine built this" is a real question a reader will eventually ask, and today it is answered only by the commit that published the export and the submodule pin recorded in it.
Chosen: That is the answer, and nothing is added to say it again. Provenance is git's, the pin move and the re-export land in one commit so the cause and the effect are in one diff (`10-design.md` § *Control flow* path 5), and the artifact carries only what a host consumes.
Rejected: A sidecar provenance file beside the JSON naming the engine commit and the export time — rejected because it is a maintained second copy of a fact git already holds exactly, it would be the only file under `content/` that is not a campaign, and its only reader is a person already inside the repository. Also rejected: recording the engine commit inside the manifest, which is the natural place and is unavailable — the manifest's shape is the engine's published type, so adding a field is an engine change made in the engine repository for one consumer's benefit; raising it there is the correct route if a host ever needs it, and inventing a local variant of an engine-owned type here is exactly the consumer-stops-being-a-consumer failure the entry above is about.
Reversibility: cheap — nothing is written, so nothing has to be unwritten.

### 2026-08-30 — Section citations from campaign sources into the corpus stay unchecked
Context: `src/campaigns/` cites `docs/docs/games/03-game-design.md` by section number throughout — the map is §16.2, the scenario §16.3, the economic baseline §16.4 — and those citations are the only link in either direction between the content and the specification it was transcribed from. Nothing traverses them. `Test-SpecSet.ps1` reads `docs/docs/games/` and no other root, so a renumbering that updates every corpus-internal link and reports clean can leave every citation in `src/` pointing at the wrong section. The corpus's ordering is positional and `agent.md` already advises appending for this reason; the content path widens the blast radius of ignoring that advice into a tree the checker does not look at.
Chosen: The citations stay, they are not machine-checked, and their rot is the full-audit path's to catch. `10-design.md` § *Failure modes* records the hazard under renumbering rather than leaving it to be discovered.
Rejected: Widening the checker's read scope to include the campaign sources so its reference check resolves `§` citations wherever they appear — the one mechanism that would catch the class, rejected on three independent counts: it closes a cycle the combined module graph is drawn to avoid, making the corpus's checker depend on the corpus's consumer; it turns `Test-SpecSet.ps1`'s single corpus root into two, which is a contract amendment and not a design preference; and it puts the PowerShell restricted grammar to work on TypeScript comments, applying its fragility to a second language for a much smaller return. Also rejected: dropping the section numbers and citing by title, which does survive renumbering — rejected because a title is not an address, it survives a rename no better than a number survives a renumber, it cannot be followed to a line, and it blunts the most valuable thing in those files for a reader in exchange for a partial fix.
Reversibility: cheap — both rejected forms remain available, and leaving the citations as comments forecloses neither.

### 2026-08-30 — The game-content path enters `design/` through a design pass before it is contracted or sliced
Context: The 2026-08-30 content-ownership decision put `src/campaigns/`, `content/`, `scripts/` and the pinned `engine/` submodule in this repository, #75 landed the scaffold, `00-brief.md` § *Definition of done* now carries a line about `content/` being built from the sources and matching them on every run, and `.github/workflows/verify.yml` gained a `content` job that gates it. None of that reached `design/`. `10-design.md` opens by scoping itself to "the spec set and the machinery that holds its invariants — not the game", and `20-contract.md` § *Contract scopes* names exactly two standing paths, neither of them the content toolchain. So a third path exists in the tree, is required by the brief, and is enforced in CI, while the two documents `/slices` derives from say nothing about it. A `/slices` run found this with the spec-set path complete — S1–S11 landed, `## Outstanding` empty, `Test-SpecSet.ps1` `Valid` at `f6ebab4` on a clean tree with zero findings, one open issue (#44) that is a doc-reference defect rather than a slice — so the only outstanding work in the repository was the fourteen empty content collections that no contract carries a signature for.
Chosen: The content path is designed before it is contracted, and contracted before it is sliced. `/design` extends `10-design.md` with it as a third system — its failure modes (the engine pin drifting, the exported JSON becoming nondeterministic, a moved pin changing the authoring surface under sources already written), its module boundary (authoring reaches `@the-running-dev/game-engine` and its `/authoring` subpath and nothing past them), and its rejected alternatives. `/contract` then adds a third contract scope carrying the invariants CI already enforces. `/slices` derives the authoring slices only after that, so this run appended nothing and `30-slices.md` § *Outstanding* stays empty.
Rejected: Contract-only, skipping the design pass — one session cheaper, and it has a real precedent in the installed design-state path, which is contracted here with no design document behind it. Rejected because that precedent does not transfer: the design-state path has no local design document because its design lives upstream in AgentKit, whereas the content path is authored here and has nowhere else for its failure modes to live. It would also leave `/redteam` with nothing to attack on the half of the repository the brief now says is the reason the spec set is checkable at all. Also rejected: leaving content authoring outside `design/` entirely and tracking the fourteen collections as issues, on the reading that `20-contract.md` already excludes "the corpus's own meaning — the game, the engine, the numbers". Cheapest, and rejected because the content path has invariants that are not game meaning — that `content/` matches `src/campaigns/` on every run, that the pin moves deliberately rather than incidentally, that authoring reaches only the published surface — and leaving them in `AGENTS.md` prose puts the brief's own completion line behind no contract and gives the collections no acceptance criteria checkable without judgement.
Reversibility: cheap — it is a sequencing choice about which command writes next, and nothing is written into `10-design.md` or `20-contract.md` by it.

### 2026-08-30 — Life in the Fast Lane's campaign content is owned in this repository, not in a separate content repository
Context: The engine's `simulation` kind is built and proven — W88 exported `buildSimulationCampaign` and the `*Source` types on the `/authoring` subpath, W89 committed a 150+ week replay fixture — and nothing anywhere is the game. The spec set here describes it, the engine can run its kind, and there was no artifact between them. Three documents named three different owners for that artifact: the engine's W89 body says the content "lives in SubZeroDev.GameOfLife"; this repository's own brief and `AGENTS.md` listed source code as a permanent non-goal and called the repository docs-only; the engine's W103.4 requires every retained fixture to name "the external Content repository as the publication authority", pointing at a fourth thing that does not exist for this game. The ecosystem has one working precedent, `SubZeroDev.Adventures.Content`, which owns the story-graph campaigns in a repository separate from any spec set.
Chosen: The game — specs and content — is owned here. `src/campaigns/` holds the campaign sources, `content/` holds the portable JSON exported from them, and the engine is consumed as a pinned `engine/` submodule resolved through `file:engine/src/engine`. The brief's non-goal is narrowed from "engine or client source code" to "engine source code", with campaign content explicitly in scope; `AGENTS.md` § *What this project is* now states both halves. Adventures.Content contributes its scaffold shape — submodule pin, build-then-export, committed JSON, a clean-check gate — and not its ownership model. The reason the two differ: Adventures.Content serves a repository (SubZeroDev.Adventures) that owns no spec set, so its content had nowhere else to live; here the spec set and the content are the same artifact seen twice, and separating them puts a repository boundary through the one pair that drifts fastest. That pair is what this repository's entire checker pipeline exists to hold together.
Rejected: A new `SubZeroDev.GameOfLife.Content` repository — matches the existing precedent and keeps the docs-only non-goal intact, and rejected because it makes the spec-to-content drift a cross-repository problem, which is precisely the class of drift `Test-SpecSet.ps1` was built because nobody catches. Also rejected: authoring the campaign inside SubZeroDev.GameEngine beside the `stable-life` fixture — closest to the types, and rejected because 20 §19 forbids publishing a campaign from the package and W103.4 requires retained fixtures to disclaim publication authority; the game would have had to be a fixture pretending not to be one. Also rejected: consuming the engine from GitHub Packages rather than as a submodule — simpler, and not currently possible: the engine's `package.json` says 0.10.0 and its newest tag is `v0.8.0`, so the surface W88 added is not in any published version.
Reversibility: cheap for the decision, moderate for the tree — extracting `src/`, `scripts/`, `content/` and the submodule into their own repository later is a file move plus a CI job, and the decision is recorded here so a later split does not relitigate the reasoning. Nothing outside this repository depends on the layout yet.

### 2026-08-30 — /kit-sync adopts the upstream #62 fix; the local encoding fork is retired
Context: Issue #62 ("Every `/track` work-mirror refresh leaves the build red") describes a self-perpetuating loop — `Update-WorkMirror.ps1` stamped `MirroredAt` to the current commit SHA on every run, unconditionally; committing that stamp changed the SHA, so the mirror was stale the instant it landed, and the next `/track` run "refreshed" it again. Ten consecutive `/track`→`/clean` cycles reproduced it live in this session. The fix already existed upstream — `SubZeroDev.AgentKit#131`, merged 2026-08-26, before this loop even started here — but `~/.agent-kit` was 17 commits stale and, more to the point, `tools/Update-WorkMirror.ps1` had been `Divergent-Skipped` by every `/kit-sync` since 2026-08-19/20, when this repo forked its own UTF-8 subprocess-decoding fix for `gh` output (`Invoke-Gh`) under a different helper name than the kit's. Each subsequent sync re-confirmed "same fix, different name" without re-diffing the whole file, so the kit's later, unrelated improvements (the write-only-on-change behaviour itself, plus #113's `StateSetAbsent`/`WorkRef`-adoption fix and #161's snapshot/restore guard) never crossed over. Five tool scripts carried the same fork: `Update-WorkMirror.ps1` + `.Tests.ps1`, `Test-DesignState.ps1` + `.Tests.ps1`, `Update-DesignProjection.Tests.ps1`.
Chosen: Fast-forwarded `~/.agent-kit` (`d57880d` → `2f9c664`) and took all 5 divergent files from the kit outright, plus 4 trivial core command updates and 2 new test files `Sync-Kit.ps1` already classified `Updated`/`Added`. Diffed every divergent file by hand first: in each, this repo's encoding fix survives unchanged in spirit under the kit's `Invoke-GhRaw` name, so nothing local was lost. Taking the kit's `Test-DesignState.ps1` wholesale clobbered two of this repo's own customizations to its self-referential S18.6 test — the decision-file path it exercises (this repo's own `2026-08-20-marker-vocabulary-…` decision, not the kit's `2026-08-03-ticking-checkbox-…`) and the freeze-conditional expectation logic from the 2026-08-25 entry below, which exists specifically because a hardcoded expectation broke twice across a `/freeze` toggle. Restored that `It` block verbatim from this repo's prior version rather than merging. Separately, the newly-taken core commands (`contract.md`, `design.md`, `reconcile.md`) now cite `AGENTS.md § *Writing a design-state record*`, a section this repo's `AGENTS.md` never had (upstream #44) — added it verbatim from the kit, since it is generic, portable content, not repo-specific prose. Also added a matching skip guard to this repo's own `tools/Test-CIWorkflow.Tests.ps1` (not a kit-tracked file, so it hadn't picked up the coupling the kit's `Test-DesignState.ps1` self-test assumes) so `S12.7` accurately reports it as satisfied here rather than failing on a file the kit doesn't own. Verified live rather than by trust: two consecutive `Update-WorkMirror.ps1` runs both wrote 0 records (previously every run rewrote all 14 unconditionally); full Pester suite 343/343; `Test-DesignState.ps1` and `Test-DesignDrift.ps1` both exit 0 with zero findings.
Rejected: Hand-porting only the write-only-on-change logic into the local fork — smaller diff, but leaves the file diverged (so the next `/kit-sync` flags it `Divergent-Skipped` again instead of closing the loop), and skips #113 and #161 for no reason. Also rejected: merging the kit's S18.6 test as-is — would have silently dropped this repo's freeze-conditional fix and the next `/freeze` would reintroduce the exact flip-flop the 2026-08-25 entry already paid down. Also rejected: leaving the AGENTS.md heading gap unaddressed and marking `Test-RecordWritingSequenceCitation.Tests.ps1` as a known failure — the gap was self-inflicted by taking the core command updates in the same change, not a pre-existing condition to merely document.
Reversibility: cheap — every file is independently revertible; `.claude/kit.json` records the prior `commit`/`syncedCommit` this can roll back to.

### 2026-08-29 — Six SS invariants gain the tests their Enforcement column already claimed
Context: `/reconcile` found that `20-contract.md` § *Spec-set checker invariants* marks SS1, SS2, SS8, SS9, SS10 and SS12 `Enforcement: Code`, and that no test enforces any of them. The table's own opening sentence is that enforced-by-code rows are "the only ones a reader may trust without checking", so the column was asserting a guarantee that did not exist for six of eighteen rows. All six held in fact — verified by inspection: no regex operator outside `Read-SpecSet.ps1`, no write cmdlet or file redirection in either script, no `-Fix`/`-Write`/`-Apply`/`-EnginePath` parameter, the git stamp present, every corpus marker a closed HTML comment. They were unguarded, not broken. Three of them had been specified as acceptance criteria — S1.6 is SS10, S1.7 is SS2, S1.8 is SS1 plus SS9's parameter half — and issue #8 closed without them, so this is a slice that reported criteria met that were not.
Chosen: Write the missing tests, so the code side moves to meet the contract rather than the contract being downgraded to match the tree. Each assertion was verified by mutation rather than by passing, per *Verification*: adding a regex operator, a `-Fix` parameter, an `-EnginePath` parameter, a `Set-Content` call, a file redirection, a closure parameter, dropping the git stamp, and unclosing a corpus marker each fail exactly their own test and nothing else. Suite 343/343, from 333. Two of the assertions were written wrong first and corrected against what the tree actually guarantees: `2>$null` is a stream discard rather than a write, and an inline region body puts visible prose on the same line as its markers, so neither "no redirection at all" nor "the marker owns its line" was the right rule.
Rejected: Downgrading the six cells to `Enforcement: Instruction` — cheap, immediately honest, and rejected because SS1 and SS2 are the module boundaries the 2026-08-20 *Two files, with the module boundaries enforced by AST inspection* decision is named for; marking them instruction-enforced reopens that decision rather than recording it, and retires six invariants to the full-audit path the design is trying to spend on meaning instead of counting. Also rejected: enforcing SS1/SS2/SS9 and downgrading SS8/SS10/SS12 — a defensible line, but SS10 is one assertion over a field that already exists, so the split bought almost nothing. Also rejected: filing it and changing neither side — the contract would keep asserting something false, and #19 is the standing example of an issue that sat open past its own fix.
Reversibility: cheap — the tests are additive and in one file.

### 2026-08-29 — The work-mirror projection is regenerated by hand; the coupling that breaks it is filed upstream
Context: `main` had been red for six consecutive commits (#55–#60), five of which contained nothing but a re-stamp of `MirroredAt` on twelve `WorkRef` records. `Update-WorkMirror.ps1` stamps `MirroredAt` to the current head; committing that changes the head, so the stamp invalidates itself, and `/track` was re-run to clear a `MirrorStale` report the contract already declares expected. Underneath it is a contract-level coupling: `20-contract.md` § *The divergence classes* puts `MirrorStale` under *Reported, never blocking* because "the mirror is stale by construction; that is its documented state, not a divergence" — but `design/state-index.md`'s `outstanding` region renders `MirroredAt` as a column, and `ProjectionStale` **is** blocking. The fact the contract exempted blocks anyway, one hop away. `.claude/commands/track.md` § *Refresh the work mirror* names `Update-WorkMirror.ps1` and never names the projector those records feed.
Chosen: Regenerate the region and land it (PR #61), separating the urgent from the durable, and file the coupling as issue #62 rather than fixing it here. Both writers are kit-installed — `.claude/commands/track.md` is `unit/command/track`, and `tools/Update-DesignProjection.ps1:188` renders the `Mirrored at` column — and `~/.agent-kit` at `ba4fb22` carries the same code, its own HEAD commit being `/track: refresh work mirror (#124)`. A fix written in this repository is reverted by the next `/kit-sync`, which is the same shape as #44.
Rejected: Amending `20-contract.md` to exempt the `outstanding` region from `ProjectionStale`, or to drop `MirroredAt` from the projection — a local contract fork against a kit-installed projector, which re-renders the column on the next sync and leaves the exemption dangling. Also rejected: regenerating and recording nothing — the same five commits recur on the next `/track` run with the diagnosis lost. Also rejected: changing `/track` to skip a refresh whose only delta is the sha — the right shape, but it is a behaviour change to a kit-installed command that does not survive a sync, and `main` stays red while it goes upstream.
Reversibility: cheap — one regenerated region, revertible by one commit.

### 2026-08-26 — /kit-sync reconciliation: AGENTS.md tier/routing merge, House conventions correction, codex/PROFILES.md install, done→clean rename
Context: `/kit-sync` fast-forwarded `~/.agent-kit` (`9911712` → `d2ff850`, 17 commits) and re-ran `INSTALL.md`'s reconciliation. `Sync-Kit.ps1` took `.claude/commands/kit-help.md`, `tools/Invoke-DoneHousekeeping.ps1`, `tools/Read-DesignState.Tests.ps1`, and `tools/Test-DesignDrift.ps1` outright (core, no local edits); flagged `.claude/commands/done.md` as removed upstream (renamed to `clean.md`); and left `tools/{Test-DesignState,Test-DesignState.Tests,Update-DesignProjection,Update-DesignProjection.Tests,Update-WorkMirror}.ps1` divergent (this repo's own encoding-bug fixes from PRs #47/#49). AGENTS.md diverged in several real-content spots since the last sync: the kit retired the "High volume" tier and haiku/Luna model routing, folding that work into Implementation tier; generalized branch/commit/push/PR delegation to all work, not just named commands; changed `/code-review` to default to `high` effort and always `--fix`+auto-commit; reworded Vendor model aliases to resolve tier from session configuration rather than self-report, introducing a live reference to `codex/PROFILES.md`. Separately, the 2026-08-20 House Conventions entry's "Mac host, `/Users/ben/Dropbox/Projects/`" line was found to be wrong for this repo, which runs on Windows at `D:\Dropbox\Projects\` (confirmed via `git status`/OS info) — likely never correct, or stale from an environment change never caught.
Chosen: Diffed the 5 divergent tool scripts by hand rather than trusting the "Divergent-Skipped" label at face value: the kit converged on the same fix pattern (`ProcessStartInfo` + explicit UTF-8 `StandardOutputEncoding`, bypassing PowerShell's `&` call operator) this repo's own PRs already applied, just with different helper names — no functional gap, kept this repo's versions untouched. Merged the kit's AGENTS.md tier/routing/delegation/code-review changes in, preserved this repo's Project identity and (corrected) House conventions sections verbatim. Installed `codex/PROFILES.md` from the kit despite no confirmed Codex use here, to keep the new Vendor-model-aliases reference live rather than dangling. Applied the `/done`→`/clean` rename (deleted `done.md`, added `clean.md`) since `done.md` carried no local edits and the merged AGENTS.md text now names `/clean`. Corrected the House Conventions line to Windows/`D:\Dropbox\Projects\`, superseding the 2026-08-20 entry.
Rejected: Taking the kit's tool-script versions wholesale for the 5 divergent files — would have discarded this repo's own encoding fix (and, for `Update-WorkMirror.ps1`, its extra closed-issue re-fetch behavior the kit's copy lacks) for a functionally-equivalent kit rewrite. Also rejected: skipping `codex/PROFILES.md` per the kit's own "skip by default" rule — technically correct per that rule alone, but leaves the just-merged AGENTS.md linking to a file that doesn't exist. Also rejected: leaving `/done`/`done.md` in place alongside the merged text that already says `/clean` — would leave the doc and the command set inconsistent.
Reversibility: cheap — every change here is a small, named, independently revertible edit (a handful of AGENTS.md hunks, one file rename, one new file, one JSON field). The tool-script diffing was verification, not a write.

### 2026-08-25 — S18.6 derives its freeze-dependent expectation instead of pinning it
Context: `tools/Test-DesignState.Tests.ps1` S18.6 strips `SupersededBy` from a real record and asserts what `Invoke-DesignStateCheck` does about it, against this repository's own tree. I21 makes that answer conditional on `design/FROZEN.md`: frozen, `EnforcementUnevidenced` is downgraded and the run exits 0 with the hit in `Reported`; unfrozen, it blocks and the hit is in `Findings`. The test wrote a constant. It failed when the freeze went on (#38, fixed in PR #40 by writing the other constant), and failed again the moment the freeze came off — same test, opposite direction, two fix cycles for one defect. A self-test whose subject is the repository it runs in inherits every conditional the repository's own state carries.
Chosen: The expectation is computed from `Test-Path design/FROZEN.md` — the exit code and which of the two buckets the finding lands in are both derived, so the test asserts I21's conditional rather than one branch of it. Verified in both states rather than reasoned: 123/123 with the marker present and 123/123 with it absent.
Rejected: Flipping the literal back to 1 — the smallest diff and green immediately, and it is exactly what PR #40 did, so it schedules the same failure for the next `/freeze`. Also rejected: asserting only the finding's presence and dropping the exit-code assertion — it would never break on a toggle, but the exit code is what I21 is about and I20 makes precedence between findings and could-not-evaluate load-bearing, so dropping it removes the part worth testing. Also rejected: running the self-test against a fixture tree instead of the real one — no freeze coupling at all, but S18.6 exists precisely to prove the class fires on this repository's own records, which a fixture cannot show.
Reversibility: cheap — one test, and the derivation is three lines.

### 2026-08-23 — An unresolvable subject is not an unchecked run; SS5 splits the list
Context: `30-slices.md` § *Contract questions* 1, which blocks S4 by name — "do not start until SS5 is settled". SS5 escalated any unchecked entry to exit 2, § *Error semantics* classified a reference into SubZeroDev.GameEngine as an unchecked entry described as "the permanent steady state, not a degraded one", and § `.github/workflows/verify.yml` fails the step on 2. The corpus carries 8 such references — 5 in `bulgaria-adventure.md`, 3 in `life-in-the-fast-lane.md` — made permanently unresolvable by *No `-EnginePath`* (2026-08-20). Composed, those three make `Verify` red from the commit S4 lands and unfixable by any edit to this repository: the same outcome that decision rejects `-EnginePath`'s finding variant for, "exactly what trains people to ignore a check". Verified rather than reasoned: the checker exits 0 on `d488715` today only because reference extraction is S4's and the index reports 0 references.
Chosen: One word was doing two jobs. *Unchecked* now means only a degraded run — environmental, unintended, fixable — and still forces exit 2, so `AGENTS.md` § *Verification* and I19/I20 are untouched. A second list, *unresolvable*, holds a check that completed against a subject a recorded decision placed out of reach; it is reported and counted every run and never changes run status. `CrossRepositoryUnresolvable` moves there and `RegisterAbsent` stays. SS5 rewords, SS6 counts four buckets so S4.6's sum still holds, SS9 keeps "never passed, never broken" verbatim, and new SS18 requires every completed run to name its unresolvable count — including one reporting `Valid` — so the report carries the fact the exit code no longer does. The unresolvable list is closed at one member and admission requires a recorded decision, not a hard check; widening it is a contract amendment.
Rejected: Leaving SS5 and dropping exit 2 from the CI step — the smallest edit, and it keeps the checker's semantics untouched, but an unreadable document, an unparseable fence or an absent register would also stop failing the build, which is the *could not look read as nothing wrong* failure § `.github/workflows/verify.yml` rejects in as many words. Also rejected: leaving everything and accepting a permanently red `Verify` — self-consistent, and honest that 8 claims here cannot be verified, but a gate red on every commit distinguishes nothing and every later real failure lands in a build already red. Also rejected: deleting the 8 `engine/*.md` references from the corpus — no contract change at all, but it removes legitimate content the corpus is meant to carry, it is a change to the corpus's meaning that this contract is not permitted to make, and it strands SS17, whose only subjects are those 8.
Reversibility: cheap — merging the two lists again is one invariant and one table, and no corpus edit depends on the split.
Note: *No `-EnginePath`* (2026-08-20) is **not** superseded and stays `accepted`. Its operative choice — no parameter — is unchanged and still cited by SS9 and S4's *Out of scope*, and the references remain permanently unresolvable exactly as its title says. Only the status-2 consequence stated in its Chosen line is revised here, and marking it superseded would read as reopening the parameter.

### 2026-08-23 — A mirror obligation is all-or-nothing, and the bound is recorded rather than widened
Context: `30-slices.md` § *Contract questions* 2. § *Error semantics* raises a `mirror` finding when an obligated declaration has a member absent from its region body, and it has to be read literally because judging whether prose *describes* a member is the one thing `10-design.md` establishes cannot be computed. So an obligation is dischargeable only by prose naming every member by identifier, which fits exactly two corpus sites — `03` §3.1's `AttributeState` and `NeedState`, both landed by S3 and both reported by the index today. §12.1 names four of `RelationshipState`'s ten members; §13.3's "Classic Mode / Open Life Mode / Challenge Mode" contains none of `classic`, `open_life`, `challenge` as identifiers.
Chosen: No amendment to the check and no new marker form. `20-contract.md` § *Authored records* now states that an obligation asserts its body is a complete restatement of the declaration's membership, that a site describing a subset is not a weak obligation but not an obligation, and that such a site is reduced per *Reduce the mirrored surface* (2026-08-20) or left to the full-audit path. The bound is written beside SS16's rather than under it: SS16 says the obligation set cannot be proven complete, this says even a complete set reaches only the exact restatements.
Rejected: A partial-obligation marker form checking only that named members exist — it would cover §12.1 and §13.3, but it cannot catch a *missing* member, which is precisely the `wisdom` defect the brief names, so a passing partial obligation proves almost nothing; it adds a fifth id form as public surface; and it hands an author a weaker form to reach for whenever the strong one is inconvenient, which is how the strong one stops being used. Also rejected: editing `03` so §12.1 and §13.3 name every member and obligating both — real coverage with no new mechanism, but it deliberately grows the duplicated surface in order to check it, which is the direction *Reduce the mirrored surface* rejected, and that decision records reversing an edit to `03`'s prose as expensive.
Reversibility: cheap — the bound is prose, and neither the checker nor the corpus changes.

### 2026-08-22 — The `§8.7 Housing quality` row's settling condition is the simulation harness
Context: Two earlier decisions composed into a permanently red build. *`04` §22.2 is the sole provisional register* (2026-08-20) accepted as a deliberate consequence that the Housing quality row "has no condition to migrate and is a finding on the first run"; *The checker is a CI gate, and a finding fails the build* (2026-08-20) makes any finding fail CI. Together they mean `Verify` cannot go green on any branch until that one cell is written — and it had not been, so `main` and every branch off it failed the spec-set gate. S5's own acceptance criterion S5.1 requires all six rows non-empty, so the slice was not in fact complete; S5's *Out of scope* directed that the condition be asked for rather than invented, and the question had never been put.
Chosen: The cell reads "Once the simulation harness produces real housing-outcome data, the comfort/safety/damage weighting is revisited." The condition names the same instrument as the *Need drift rates* and *Scenario economics* rows, so the three balance-derived numbers settle against one artifact rather than three. The prose paragraph in `04` §22.2 that described the empty cell as intended behaviour is removed, and the test that asserted exactly one finding now asserts none — S5.1 is satisfied rather than documented as unsatisfiable.
Rejected: Tying it to playtest distinguishability ("once playtesting shows whether players can tell a high-quality home from a low-quality one") — a sharper condition and closer to how the number is actually experienced, but it defers settling past a milestone that does not exist yet, while the harness is already the named instrument for the other two balance numbers. Also rejected: an explicit indefinite-deferral marker in the cell, with the checker taught not to treat it as a finding — it keeps the honest statement that nothing settles the formula yet, but it reopens the *condition optional* alternative the 2026-08-20 decision rejected on the grounds that it cannot distinguish deliberate indefinite deferral from an unfinished row, and it buys a permanently unsettled number in exchange for a green build.
Reversibility: cheap — one table cell and one test assertion.

### 2026-08-21 — Restore the installed design-state contract locally
Context: The pinned AgentKit install shipped design-state readers, checkers, projectors,
commands, and their tests, but the later spec-set contract replaced the repository-scoped
artifact instead of preserving the landed path. CI therefore had implementation with no local
closed class list, artifact policy, invariant set, or public-surface semantics to validate.
Chosen: design/20-contract.md carries both paths. The AgentKit commit in .claude/kit.json is
provenance, while this local file is the offline contract the installed checker parses. Restore
the nine installed surfaces, persisted state schema, closed divergence classes, artifact globs,
and I-prefixed invariants without changing or weakening the SS-prefixed spec-set contract.
Rejected: Excluding the imported tests or removing the design-state gate — makes CI green by
stopping it from checking the installed tools. Also rejected: resolving the contract through
the sibling AgentKit checkout — makes identical commits evaluate differently depending on
external working-copy state and breaks offline operation.
Reversibility: expensive — removing the local contract again strands installed implementation
and state records without semantics.

### 2026-08-21 — Marked-region identity is document-scoped and form is repository-wide
Context: Restoring the installed design-state contract exposed a contradiction. The spec-set
contract required every region id to be unique across the corpus, while every installed command
legitimately carries the same declared `companion` id and the design-state checker permits that
repetition. The checker does reject an id that appears in both projected and declared form.
Chosen: A region is identified by `(document, id)` and occurs at most once in that document. The
same id may recur in other documents in the same form. An id may not be projected anywhere and
declared anywhere else; form is consistent repository-wide. `provisional-register` remains a
separate, explicit corpus-wide singleton. This supersedes the corpus-wide namespace clause in
the 2026-08-20 marker-vocabulary decision; the rest of that decision stands.
Rejected: Corpus-wide id uniqueness — it would require renaming every command's `companion`
region and changing the installed checker and projector without gaining any disambiguation, since
every projection already names its target document. Also rejected: form scoped per document — it
would let a marker typo change ownership from projected to declared without the repository-wide
collision detecting it.
Reversibility: expensive — changing scope requires migrating every repeated marker and both
readers' collision rules.

### 2026-08-20 — No `-EnginePath`; cross-repository references are permanently unchecked
Context: `10-design.md` § *Open questions* 3, the last signature `20-contract.md` left open. SS9 already fixed the semantics — a reference into SubZeroDev.GameEngine is unchecked, never passed, never broken — so the only question was whether a parameter exists to resolve them against a checkout sitting beside this repository. A public interface, so not a slice's to add later without an amendment.
Chosen: No parameter. `Read-SpecSetIndex` takes `-CorpusPath` only. Cross-repository references contribute to the did-not-run list and status 2, permanently, and `SpecReference.PinnedSha` (SS17) is the whole guarantee they carry.
Rejected: Adding `-EnginePath` and treating a pin that is not an ancestor of the checkout's HEAD as unchecked — verifies a class of reference currently taken on trust, and mirrors the ancestry check `Test-DesignDrift.ps1` already performs, but makes the checker's result depend on a second working copy's state, so two authors get different answers on the same commit. Also rejected: the same, but treating a stale pin as a finding — the strongest guarantee against the corpus asserting something that stopped being true, and the one whose findings depend on how recently someone pulled the other repository, which is exactly what trains people to ignore a check.
Reversibility: cheap in mechanism, ceremonious by design — adding the parameter is a contract amendment, which is the point.

### 2026-08-20 — Tooling is in scope; the checker is PowerShell in `tools/`
Context: `10-design.md` § *Open questions* 5. The brief's environment says "no runtime", and this design's central mechanism is a program. If the exclusion applied, the data model and the module boundaries both fell with it and the answer became a documented full-read discipline instead.
Chosen: In scope. The brief's non-goals name exactly three things — engine source, hosting, base-image changes — and tooling is not among them; `tools/` already carries 27 PowerShell files with Pester tests beside them; `AGENTS.md` § *What should stop being model work* classifies counting and set arithmetic over files as red, belonging in code. "No runtime" is read as describing the absence of a game or server, not a prohibition on scripts.
Rejected: Out of scope, with a documented full-read discipline replacing the checker — honest to the strictest reading of the environment section, but it leaves the brief's conditions enforced at whatever rate full reads happen, which is the rate the brief is complaining about. Also rejected: markers now, checker later — gets the authored records in place but leaves the invariants unenforced meanwhile, which is the current state with extra syntax.
Reversibility: expensive — most of `10-design.md` is predicated on it.

### 2026-08-20 — `04` §22.2 is the sole provisional register, and every row carries a settling condition
Context: `10-design.md` § *Open questions* 4. Three documents disagree about the population: `04` §22.2 lists six items, `AGENTS.md` names four, `agent.md` names five and adds travel costs. The brief's third condition ranges over a set nobody had written down. Separately, §22.2's rows carry a reason but not always a condition — "Pure balance; expect it to change" is a reason with no condition.
Chosen: §22.2 is authoritative and is the only register. The lists in `AGENTS.md` and `agent.md` become pointers to it. Every row must carry both a reason and a checkable settling condition; a row with only a reason is a finding, because the brief asks for "the condition that would settle it" in as many words. Recorded as SS13 and SS14. The table's `Why it may need revisiting` column splits into `Reason` and `Settles when`, so the check is "the cell is non-empty" rather than a judgement about whether a sentence contains a condition — the latter is prose reading, which this system is not permitted to do. Consequence, accepted deliberately: the `§8.7 Housing quality` row ("Pure balance; expect it to change") has no condition to migrate and is a finding on the first run.
Rejected: Reason required, condition optional — permits a number deferred with nothing that would ever settle it, and leaves the check unable to distinguish deliberate indefinite deferral from an unfinished row. Also rejected: reconciling all three lists item by item before fixing the register's shape — more rigorous, and it blocks the contract on a separate pass over three documents when the shape decision does not depend on the outcome.
Reversibility: cheap for the condition requirement; the two pointer edits are a deletion each.

### 2026-08-20 — A concept is a state-bearing entity
Context: `10-design.md` § *Open questions* 1. The brief's fourth condition requires every concept to have a stated lifecycle, and "concept" was undefined. The narrow reading is what `04` holds in game state; the broad reading adds stateless mechanisms — the eviction ladder, promotion, the check formula.
Chosen: Narrow. The set is enumerable from the index, and `04` §5.4.1 already provides the worked form. Stateless mechanisms are judged on the full-audit path.
Rejected: The broad reading — closer to the literal brief, but the broad set is not enumerable mechanically, so the check degrades to "is there a marker" with no way to know what is missing, and the completeness gap already admitted for mirror obligations gets much larger. Also rejected: narrow plus a hand-marked opt-in for stateless mechanisms — stops the broad set being all-or-nothing, at the cost of more authored surface and a second judgement call per mechanism.
Reversibility: cheap — markers are additive and inert.

### 2026-08-20 — The checker is a CI gate, and a finding fails the build
Context: `10-design.md` § *Open questions* 2, and a premise the design got wrong. Alternative 5 chose "a gate the repository's verification command discovers and runs", but `/verify` discovers a gate only from a `# verification: true` comment in `.github/workflows/*.yml`, and this repository has no `workflows/` directory at all. Without one the checker lands in `/verify`'s optional "worth running if run" bucket and is not a discovered gate.
Chosen: Create `.github/workflows/verify.yml` with two flagged steps — the checker, and the Pester suite over `tools/`. Exit 1 and exit 2 both fail the step, matching how `Test-Companion.ps1` and `Test-DesignState.ps1` already behave. This makes Alternative 5's choice true rather than aspirational.
Rejected: No CI, a manually invoked script only — cheapest and honest about the repository having none, but the check's enforcement rate stays exactly as voluntary as the full read it is replacing. Also rejected: CI that reports without failing — a non-blocking signal beside a red/green one is the one people learn to scroll past. Also still rejected, unchanged from Alternative 5: a pre-commit hook, which blocks legitimately mid-edit commits on a corpus-wide invariant.
Reversibility: cheap — deleting the workflow returns the checker to a manually invoked script.

### 2026-08-20 — Marker vocabulary: four declared id forms, visible bodies, one corpus-wide namespace
Context: `10-design.md` fixed the four authored records and reused `AGENTS.md` § *Marked regions*' declared form, but named no ids and did not say what a region's body contains. The checker cannot be specified without both.
Chosen: `mirror-<QualifiedName>` in `03`, `provisional-register` once corpus-wide in `04` §22.2, `provisional-site-<Key>` at each number, `lifecycle-<ConceptName>` where the concept is introduced. Ids are unique across the corpus, sharing one namespace with any projected region. A region's body is the visible prose that was going to be there anyway — the marked span of `03`'s description, the existing register table, the sentence carrying the number, the lifecycle paragraph — so only the two markers are comments.
Rejected: Hidden bodies carrying machine-readable data inside the comments — parses more easily and needs no judgement about what prose counts, but a body a reader has no use for is a sidecar wearing a marker, and it breaks the one-way dependency that lets the checker be deleted without orphaning anything. Also rejected: one region per document listing its obligations, rather than one per obligation wrapping the prose — simpler to author, but it decouples the obligation from the sentences that discharge it, so the check could no longer see whether a member is actually described.
Reversibility: cheap — markers are additive and inert.

### 2026-08-20 — Two files, with the module boundaries enforced by AST inspection
Context: `10-design.md` names five modules with an acyclic one-way dependency graph and requires the Index to contain every regular expression in the system. PowerShell has no module boundary the language enforces, so the claim is either checkable or decorative.
Chosen: `tools/Read-SpecSet.ps1` holds Corpus access and Index; `tools/Test-SpecSet.ps1` holds Checks, Report and Runner and dot-sources the reader. This matches the repository's existing `Read-DesignState.ps1` / `Test-DesignState.ps1` split for the same shape. SS2, SS3 and SS4 are then enforced by parsing the scripts with `[System.Management.Automation.Language.Parser]` — the same mechanism the kit's CI recipe already uses for its parse-check — and asserting no match operator outside the reader and no file cmdlet inside a check function.
Rejected: Five separate files, one per module — closer to the design's diagram, but Corpus is the markdown rather than code and Report and Runner are a few functions each, so three of the five files would exist only to look like the diagram. Also rejected: one file with naming conventions for the boundaries — matches `Test-DesignState.ps1`'s single-file shape, but a convention no test reads is exactly the "enforced by instruction" category SS2 was supposed to escape.
Reversibility: cheap — splitting or merging PowerShell files behind the same function names changes no caller.

### 2026-08-20 — Typed classes for the records, `[pscustomobject]` for the result envelope
Context: `/contract` requires explicit nullability and forbids untyped dictionaries, and `[pscustomobject]@{}` is an untyped dictionary by construction. But `/verify` already consumes a `[pscustomobject]` with `State` and `Detail` from `Test-Companion.ps1` and `Test-DesignState.ps1`.
Chosen: PowerShell 7 `class` declarations for the nine record types, and `[pscustomobject]` for the single result object the entry point emits. Internal records are typed; the external shape matches the consumer that already exists.
Rejected: `[pscustomobject]` throughout, matching all 27 existing tools — one less style in the repository, but nine record types with no declared field set is precisely where a field silently appearing or disappearing goes unnoticed, which is the defect class this project is about. Also rejected: classes throughout, including the result — would force a change in `/verify` or an adapter, for no gain.
Reversibility: cheap — the classes are internal to two files.

### 2026-08-20 — Spec-set invariants derived from the prose, not from a sidecar
Context: `/design` for the spec set. The brief's completion conditions are invariants over a 177 KB corpus that only a whole-set read can currently check. Any mechanical check needs the corpus's types, numbers and concepts in a form it can compute over.
Chosen: Derive every mechanical record (declarations, closure, references) from the markdown on each run and persist none of it. Judgement that cannot be computed — mirror obligations, the provisional register, the concept set — is authored as declared marked regions inside the document it describes, using the marker mechanism `AGENTS.md` § *Marked regions* already defines.
Rejected: A YAML/JSON sidecar enumerating types, fields and provisional numbers. Trivially parseable and needs no grammar, but it is a second copy of `04`'s declarations — the exact defect class the brief exists to eliminate, and worse than the current one, because the checker would report the corpus clean from the stale copy while the prose disagreed. Also rejected: a new marker syntax, when the repository already has one.
Reversibility: expensive — a sidecar, once written, becomes an input everything else assumes.

### 2026-08-20 — Restricted grammar that fails loudly, not a TypeScript parser
Context: Extracting `04`'s 172 declarations, and in particular deciding *closure* (fixed membership vs content-supplied), requires parsing TypeScript out of fenced blocks. The repository's toolchain is PowerShell Core throughout and the brief describes it as offline-capable with no runtime.
Chosen: A restricted grammar accepting the declaration forms the corpus actually uses, which exits 2 on anything it does not recognise. Never guesses, never partially matches. The coverage gap is loud and located rather than silent.
Rejected: Parsing the fences with the real TypeScript compiler via Node. Strictly more correct — closure is a syntactic property it would decide exactly — but it introduces a Node runtime, a package tree and a lockfile into a docs repository, standing for years, as a new dependency. The deciding argument is that a parser failing safely at 95% coverage beats one covering 100% at the cost of a runtime.
Reversibility: cheap — extraction is one module behind a record-set boundary. Reverses when unrecognised forms become frequent enough that status 2 stops meaning "look at this".

### 2026-08-20 — Mirror obligations declared, not inferred from prose
Context: The brief's second condition is conditional — every declaration in `04` *that `03` describes in prose*. Nothing can compute "describes"; mentioning, contrasting and describing are indistinguishable to a parser.
Chosen: `03` declares which closed declarations it holds prose for. The check becomes set arithmetic over ids, matching the repository's existing rule that drift is compared on ids and never on prose. The stated limit: the checker proves declared obligations hold and cannot prove the obligation set is complete — that stays a full-read judgement.
Rejected: Inferring obligations by scanning `03` for identifier mentions. Needs no markers and covers the corpus immediately, but would flag `03` §3.5's twelve skills forever — content against an open registry, and correct as it stands — while a passing mention would manufacture obligations nobody intended. A report that is mostly false positives is not read.
Reversibility: cheap — markers are additive and inert.

### 2026-08-20 — Closure distinguishes a mirror obligation from content
Context: `03` §3.4 once listed attributes and drifted (the `wisdom` defect); it now states only the rule and holds no list. `03` §3.5, three lines away, still lists twelve skills — but `04` holds skills as a keyed map naming none, so that list is content, not a restatement. The two look identical to a naive checker and are opposite cases.
Chosen: Derive *closure* per declaration — fixed membership (interface, literal union, enum) versus content-supplied membership (keyed map or record). Only closed declarations can carry a mirror obligation. Closure is derived from the declaration's form, never declared.
Rejected: A hand-maintained closed/open flag — the second copy this design exists to avoid. Also rejected: ignoring the distinction, which reports §3.5 as a defect on every run.
Reversibility: cheap.

### 2026-08-20 — Reduce the mirrored surface rather than mirror everything
Context: The maximal reading of the brief's second condition obligates every closed declaration `03` mentions. `03` §3.4 demonstrates the alternative: the restatement was deleted and the rule kept, so nothing about attributes can go stale in `03` any more.
Chosen: Treat §3.4 as the pattern. Where `03` restates a closed declaration's shape, prefer deleting the restatement and keeping the rule; obligate and check only what genuinely must be described in both. Reduce the mirror, do not eliminate it.
Rejected: Obligating everything — maximises the surface that can drift in order to check it, when the pair that cannot diverge is the one that exists once. Also rejected: pure single-ownership with no mirror at all — `03` is a design document written to be read, and prose that names nothing concrete is unusable as design.
Reversibility: expensive — deleting prose from `03` and reconstructing it later is a rewrite, and the deleted version exists only in history.

### 2026-08-20 — The checker is read-only, and a verification gate rather than a hook or CI
Context: A checker that could fix what it finds would be a generator over the design documents, which is the loop `AGENTS.md` § *The design freeze* exists to escape. Separately, the check needs an invocation point, and the repository has no CI at all.
Chosen: No module writes to the corpus, and none may gain that power later — checking must be a fixed point, and fixing is a person's decision and an editing command's job. The check is a gate the repository's verification command discovers and runs, invoked deliberately. Status 2 takes precedence over 1, matching the existing tooling.
Rejected: A pre-commit hook — right moment, but it blocks legitimately mid-edit work-in-progress commits on a corpus-wide invariant, and the predictable outcome is a habit of bypassing it. CI — would introduce a workflow, a runner and a green/red signal as a side effect of a checker decision, when whether this repository has CI is a policy question that outranks this design; raised as an open question instead.
Reversibility: cheap in both directions — the check is a command, and what invokes it is a separate choice.

### 2026-08-20 — AGENTS.md/CLAUDE.md direction on kit install
Context: First install of SubZeroDev.AgentKit. `CLAUDE.md` already held this repo's real content (project identity, doc-set map, tooling); `AGENTS.md` didn't exist. The kit's default is AGENTS.md-holds-content, CLAUDE.md-as-pointer — the opposite of how this repo already had it.
Chosen: Flip to the kit's default. Moved CLAUDE.md's existing content into a new AGENTS.md, merged the kit's contract sections in (target's content first, under "Project identity", then the kit's sections verbatim), reduced CLAUDE.md to a one-line `@AGENTS.md` pointer.
Rejected: Keeping CLAUDE.md as the content file and making AGENTS.md the pointer — smaller diff, but the user explicitly chose the bigger move to match the kit's own arrangement.
Reversibility: cheap — the content is unchanged, only which file holds it.

### 2026-08-20 — House conventions path on kit install
Context: The kit's AGENTS.md House Conventions section states a machine/path convention specific to the kit repo itself (Windows, `D:\Dropbox\Projects\`). This repo runs on a Mac at `/Users/ben/Dropbox/Projects/`, but does use PowerShell Core for scripts (`docs.ps1`), so the section wasn't entirely inapplicable.
Chosen: Adapt the line to this repo's actual environment (Mac, `/Users/ben/Dropbox/Projects/`) rather than dropping the whole section. Kept PowerShell-for-scripts, UTF-8/LF, raster-assets, and commit-message conventions verbatim since they're project-independent and already true here.
Rejected: Dropping the House Conventions section entirely — would have discarded conventions (UTF-8/LF, no-AI-attribution commits) that already apply here and aren't stated anywhere else in the repo.
Reversibility: cheap — one line.

### 2026-08-20 — Measure-Session.ps1 hooks on kit install
Context: `.claude/settings.json` didn't exist yet, and `pwsh` is on PATH — the install's one carved-out exception to "never touch settings.json" (installing `Measure-Session.ps1` as the `SessionEnd` and `UserPromptSubmit` hooks) was eligible.
Chosen: Install both hooks. Created `.claude/settings.json` containing only `hooks.SessionEnd` and `hooks.UserPromptSubmit`, matching the kit's own settings.json verbatim (repo has no `permissions`/`model` keys to protect).
Rejected: Skipping the hooks and installing `tools/Measure-Session.ps1` unwired — would have left the script present but session-cost tracking silently off.
Reversibility: cheap — delete the two hook keys.

### 2026-08-23 — /kit-sync reconciliation: AGENTS.md content forks, and three tools test files left divergent
Context: `/kit-sync` fast-forwarded `~/.agent-kit` (`ba2fe6e` → `9911712`, 11 commits) and re-ran `INSTALL.md`'s reconciliation. `Sync-Kit.ps1` classified `.claude/commands/{done,install-all,kit-help,kit-sync}.md` and the new `.claude/commands/install-code-review-agent.md` as core, applied outright. `tools/Read-DesignState.Tests.ps1` likewise. AGENTS.md diverged from the kit's current copy in two real-content spots (beyond the already-correct Mac/PowerShell house-convention line, which needed no change): the Command routing table was missing a row for the new `/install-code-review-agent` command, and the *Working with me* PR carve-out paragraph didn't yet name `/install`/`/kit-sync` as PR-opening commands even though `INSTALL.md` phase 4 step 8 (which both execute) already does that. Separately, `tools/Test-CIWorkflow.Tests.ps1`, `Test-DesignState.Tests.ps1`, and `Update-DesignProjection.Tests.ps1` came back `Divergent-Skipped`: this repo already adopted `design/state/`, so its versions carry substantive repo-specific tests (S2.4 CI-workflow regression, S8 migration, S11.5 tracker) the kit's generic versions lack; the kit's newer copies only add a skip-guard for repos that haven't migrated yet.
Chosen: Added the `/install-code-review-agent` row (kit's wording verbatim) and updated the carve-out paragraph to name `/install` alongside `/slice`/`/fix`/`/pr`, citing `INSTALL.md` phase 4 step 8, plus a note that `/install-all` is deliberately excluded. Left the three tools test files as this repo's versions — untouched, not merged with the kit's skip-guard.
Rejected: Taking the kit's generic versions of the three test files — would have deleted real, passing, repo-specific test coverage (S2.4/S8/S11.5) to gain a skip-guard this repo's tests don't need, since `design/state/` already exists here and the guard would just no-op.
Reversibility: cheap — both AGENTS.md edits are two isolated spots; the left-alone test files are unchanged from before this sync.

### 2026-08-30 — /kit-sync fast-forwards to `aedb94c`, and S19's ceiling change is deferred
Context: `/kit-sync` fast-forwarded `~/.agent-kit` (`5095a55` → `aedb94c`, 2 commits: #175 `install: stop enumerating tools/*.ps1 by name in phase 1`, and #176 `S19 — The ceiling counts the file a session actually opens`). `Sync-Kit.ps1 -DryRun` reported `tools/Test-DesignState.ps1` as a clean `Updated` and `tools/Test-DesignState.Tests.ps1` as `Divergent-Skipped` on this repo's standing S18.6 fork (per the 2026-08-25 and 2026-08-30 kit-sync entries). #175 only touches `INSTALL.md`, which is never installed into a target. Before applying the `Updated` file, running the new code against this repository showed it is not a mechanical change: S19 makes the orientation closure count each unit's own tree artifact — a unit's `Anchor`'d file — in addition to its records, and against this repository that turns 14 units blocking, including `unit/document/agents-md` (61,102 bytes against the 16,384 ceiling), `unit/document/design-20-contract` (82,021 bytes), and nine `tools/*.ps1` script units. The same check run against `~/.agent-kit`'s own working copy at `aedb94c` shows the identical state — `ExitCode 1`, `AGENTS.md` there at 63,811 bytes — because S19 is deliberately the meter and not the relief: the kit's own `design/30-slices.md` states the artifact-inclusive ceiling is "contracted and not implemented; it is S19–S22", and only S19 has landed. The kit's own `Test-DesignState.Tests.ps1` still asserts `ExitCode | Should -Be 0` against its own repo, which is currently false there too.
Chosen: Take #175 (no target effect) and advance `.claude/kit.json`'s `commit` to `aedb94c` — the whole-kit reconciliation marker, since the reconciliation pass did happen — but hold `tools/Test-DesignState.ps1` at its pre-S19 body and leave `syncedCommit` at `5095a55`, honestly recording that nothing from this pair of commits was actually taken into a synced file. `tools/Test-DesignState.Tests.ps1` is therefore also left untouched: its S19-shaped additions have nothing to test without the code. Re-attempt at the next `/kit-sync` once S20–S22 land upstream with the actual relief (`design/90-decisions.md`'s 2026-08-30 kit entry names it a `retired/` companion split for oversized units).
Rejected: Taking S19 now and accepting the 14 new blocking findings, tracked as follow-up cleanup — rejected because it knowingly lands a violation of an active, code-enforced invariant (I23, "ceiling... never rises") on a mechanical sync, with no scoped plan in this repository for clearing it and no guarantee upstream's own S20–S22 will fit this repository's units without local changes too. Advancing `syncedCommit` to `aedb94c` while reverting the one file it covers — the literal state `Sync-Kit.ps1` left after being run and then hand-reverted — was rejected as the exact "a version marker written ahead of the work claims an upgrade that did not happen" trap `INSTALL.md`'s re-running guidance names for `commit`, applied here to `syncedCommit` instead.
Reversibility: cheap — one file held at its prior body, one JSON field left unadvanced. Re-running `/kit-sync` after S20–S22 land is the intended path back.

### 2026-09-21 — /sync reconciliation: 12-command rename pass, and codex/PROFILES.md taken wholesale
Context: `/sync` fast-forwarded `~/.agent-kit` (`6b32e7d` → `e4e9955`, 177 commits) and re-ran `INSTALL.md`'s reconciliation. Local `main` was 3 commits behind `origin/main`; pulled first so the pass landed on current content. Kit commit `68c0250` ("Rename twelve commands to their natural-language form (#315)") renamed `/brief-check`→`/brief`, `/contract`→`/spec`, `/freeze`→`/hold`, `/install-code-review-agent`→`/install-review`, `/kit-help`→`/help`, `/kit-sync`→`/sync`, `/make-human-docs`→`/docs`, `/reconcile`→`/align`, `/refine`→`/tune`, `/slices`→`/plan`, `/unfreeze`→`/resume`, `/verify`→`/check`; this repo's `AGENTS.md` and `.github/ISSUE_TEMPLATE/story.md` still used the old names throughout (34 references). Separately, `codex/PROFILES.md` had drifted from the kit's current version: the kit added an `author` profile (workspace-write, same model/effort as `architect`), raised two `model_reasoning_effort` values, and added an "Output and context budget" section covering `model_verbosity`, `model_auto_compact_token_limit`, `tool_output_token_limit`, and `project_doc_max_bytes`.
Chosen: Mechanical, text-only rename pass across `AGENTS.md` (Command routing table, Session boundaries table, the design freeze section, Working with me, Writing a design-state record) and the one reference in `story.md` — no rule content changed. Took `codex/PROFILES.md` wholesale from the kit, since this repo has no local fork of it to preserve. Installed the kit's `commit-msg` hook (`.git/hooks/commit-msg`, absent before, `core.hooksPath` unset) — not staged or committed, per its own nature as machine-local git config rather than repository content.
Rejected: Leaving the old command names in place — would have left AGENTS.md's own routing table pointing at commands that no longer exist under those names, the exact drift *Command routing* exists to prevent. Merging `codex/PROFILES.md` line-by-line instead of taking it wholesale — no local divergence existed to preserve, so a merge would only reproduce the wholesale copy with extra steps.
Reversibility: cheap — both are text-only changes; the commit-msg hook is a single local file outside version control.

### 2026-10-04 — /sync reconciliation to `6292aeb`: pointer resolved at read time, kit-owned copies retained
Context: `/sync` found `~/.agent-kit` already current at `6292aeb` (`v2026.09.24-21-g6292aeb`) and re-ran `INSTALL.md`'s reconciliation; this repo was 33 commits behind (`e4e9955`). Three artifacts diverged: `AGENTS.md`'s pointer section carried a baked-in `C:/Users/Ben/.agent-kit/...` path where the kit now requires a read-time resolution instruction (#406); `.github/ISSUE_TEMPLATE/bug.md` line 31 lacked the kit's standard-mode wording and handoff-mode override. The kit also no longer installs commands or `tools/*.ps1` into a target, while this repo tracks both and CI depends on them.
Chosen: Rewrote the `AGENTS.md` pointer to "resolved from `$env:AGENTKIT_HOME` if set, else `$HOME/.agent-kit`". Took the kit's `bug.md` line 31. Advanced `.claude/kit.json` `commit` and `syncedCommit` to `6292aeb`, `version` to the `git describe` string, `installed` to 2026-10-04, keeping the two non-schema fields. Left the tracked `.claude/commands/` and `tools/` kit copies and the kit-derived `design/state/` records exactly as they were, and staged them as a `## Open` item.
Rejected: Keeping the literal pointer path — correct only on the installing machine and account. Keeping the target's `bug.md` line — the rest of the file already matched the kit, so it was an older copy rather than a local triage process, and it cannot express the handoff override. Removing the tracked commands, `tools/` copies, and kit design-state records now — `verify.yml` runs `./tools/Test-DesignState.ps1` and Pester over `tools/`, this session runs the old-named commands from `.claude/commands/`, and the 130 blocking findings are not yet attributed to those records. Dropping `version` and `syncedCommit` — their readers were not checked.
Reversibility: cheap — three small text edits and one JSON file; the retained copies are unchanged.

### 2026-10-07 — Retire the copy-based AgentKit machinery from this repository
Context: AgentKit v2026.10.07 runs entirely from the machine-wide checkout (`~/.agent-kit`) as `/agentkit:<name>` and keeps nothing in the repository. This repository still carried the old command copies in `.claude/commands/`, the design-state records and checker tooling that described them, and a `verify.yml` that checked AgentKit out three times at pinned old commits to materialize the retired PowerShell toolchain. Removing `.claude/commands/` (after #146 removed `kit.json`) failed CI because that toolchain's records anchored on those files.
Chosen: Delete `.claude/commands/`, the stale `.claude/gates.json` and `verify-report.json` caches, and the design-state mechanism (`tools/Test-DesignState.Tests.ps1`, `tools/Update-DesignProjection.ps1`, `design/state-index.md`, and the `units/`, `contracts/`, `invariants/` and `work/` records). Drop the three AgentKit checkouts, the materialize step, the companion-split step and the design-state step from `verify.yml`; keep Pester over this repository's own tools, `Test-SpecSet` and the `content` job. Strip the design-state, kit-pin and command sections from `design/20-contract.md` and the kit-owned sections from `AGENTS.md`, leaving the project rules and the pointer to `AGENTS.shared.md`. Existing decision entries and `design/state/decisions/*` are left unchanged as history; nothing reads them.
Rejected: Keeping `design/state/` and pinning the old checker in CI — it is the retired toolchain and nothing in this repository's own product reads it. Rewriting the historical decision entries — they are append-only.
Reversibility: cheap — all of it is recoverable from git history.

### 2026-12-27 — Publish the docs with the shared workflow; keep the Pages DNS record in Infra
Context: The site deployed for `game-of-life.subzerodev.com`, which had no DNS record and was not set in Pages, so the github.io address served it without CSS or JS. The two local workflows hardcoded nothing about the address, and the fix was not to depend on manual dashboard steps.
Chosen: Replace `docs-ci.yml` and `docs-deploy.yml` with one caller of GitHub-ActionTemplates `docs.yml@v2`, running `Test-Documentation.ps1` as `pre-build`. `docusaurus.config.ts` takes `url` and `baseUrl` from the workflow, which reads the Pages settings. The `CNAME` is managed by OpenTofu in `SubZeroDev.Infra`. `docs/Dockerfile` and `docs.ps1` stay for local preview.
Rejected: Keeping the local workflows — they duplicate the shared one and ignore the Pages settings. Serving from the github.io subpath — the other SubZeroDev sites use `subzerodev.com` names. Creating the record by hand in Cloudflare — it leaves nothing in code. Putting the record in `SubZeroDev.GitHub` — it manages repository settings and has no Cloudflare provider.
Reversibility: cheap — two workflow files and one DNS record.

### 2026-12-27 — The homepage is a hand-authored React page with inline SVG art
Context: The site root was a 14-line Markdown page. The project needs a page that presents the game to someone who has not read the specs, while the specs stay at `/docs`.
Chosen: `docs/src/pages/index.tsx` with a CSS module and original inline SVG in `_art.tsx`. Its rules, numbers and quoted lines come from `docs/docs/games/01`–`03`. It uses only what the shared docs template already ships, and scopes every class so neither template's global styles leak in.
Rejected: A separate marketing site (second build and deploy for one page); raster art (cannot follow the light and dark themes, and adds binaries); a generated page (nothing to generate it from); art or characters from *Jones in the Fast Lane* (not ours, so the page names the lineage and draws its own town).
Reversibility: cheap — restore `index.md` and delete the three files.

### 2026-12-28 — Initial release scope: one solo scenario on the weekly plan
Context: the specs, the campaign, the engine and the Ogre reference disagree on what a first playable game holds (`design/40-initial-release.md`).
Chosen: a first slice of "Stable Life" alone, mode `challenge`, weekly plan with a per-entry preview, two career paths, one scenario goal. The rival, savings and negotiation follow within the initial release; investments, economy movement and layoffs come later (`40` §5).
Rejected: Ogre's immediate actions, which drop the plan-then-commit point of `03` §2.4. A rival in the first slice, which needs contested resources and a fair strategy before the solo loop is proven. Keeping four scenario goals, since any goal still active stops a game resolving.
Reversibility: cheap

### 2026-12-28 — Missing mechanics are requested as opt-in engine fields
Context: the engine cannot express job time and attendance, job change, consumption, need consequences, one-off event effects, single-charge rent arrears or a planning preview.
Chosen: seven changes in GameEngine (E1–E7), built on its `main` at `d8712e7`; new campaign fields default to today's behaviour.
Rejected: approximating them in content, which CP10 forbids. Deriving costs and forecasts in the client, a second rules engine. `previewAction("end_week")` as the forecast, which reveals the week's random events. Changing defaults outright, which would alter replay for other campaigns.
Reversibility: expensive

### 2026-12-28 — The clients and the Windows host belong to this repository
Context: the brief put clients in GameEngine and hosting in Platform; the release needs a web and a Windows game. The owner decided.
Chosen: this repository owns content, presentation, the shared client, the web application, the Windows host and their builds. GameEngine keeps reusable simulation, runtime, authoring and client integration; Platform keeps shared hosting. Hollow Moon is a reference only.
Rejected: game UI in GameEngine; a separate client repository; a dependency on Hollow Moon.
Reversibility: expensive

### 2026-12-28 — The rival is required for the release and follows the first slice
Context: the owner requires the rival; the engine only has a seam for it.
Chosen: deferred from the first slice, built as engine R1–R5 and S31. Contests go to the larger margin with a seeded tie-break; a same-week finish goes to the player. E1–E14 are written actor-generically.
Rejected: tie-breaking on actor id, which decides every tie the same way. Building the rival into the first slice, before the solo loop is proven. Calling the solo slice Classic mode.
Reversibility: cheap until a rival save exists

### 2026-12-28 — The preview shows the failed case, and no roll can refuse a week
Context: an independent review found that rolled checks, a preview that hides rolls, and strict in-order validation contradict each other. A successful roll could make a later entry invalid and have the whole week refused, which also disclosed the roll.
Chosen: preview and strict validation assume every draw fails; an entry a real draw invalidates is skipped, without cost.
Rejected: refusing the week, which leaks the roll and lets the player re-plan around it. Requiring content to make checks harmless, which no validator enforces. Validating against every outcome, which grows with each draw and refuses reasonable plans.
Reversibility: cheap

### 2026-12-28 — Job changes take effect after the week is paid
Context: the engine paid work done in one job at another's rate and carried its committed hours over.
Chosen: the job held at week start is paid at its rate then; changes apply after pay; a dismissal and a change both happen.
Rejected: pro-rata pay, which needs a record of when in the week each thing happened. Immediate change on acceptance, which needs per-job attendance state. Letting a change cancel a dismissal, which makes applying elsewhere a way to escape it.
Reversibility: cheap until a release is published

### 2026-12-28 — Save compatibility is carried by the campaign version
Context: the engine does not check `engineVersion`, so the earlier contract's replay promise did not hold across builds.
Chosen: after first publication, any engine or content change takes a new campaign version and a migration; history is shown only when a replay reproduces the loaded state.
Rejected: promising replay across versions, which the engine cannot do. A rules digest beside the envelope, which an exported file would lose.
Reversibility: expensive once a version is published

### 2026-12-28 — Backup recovery is reported, and damaged bytes stay put
Context: the design allowed a damaged main file to be read from its backup with no one told.
Chosen: storage returns `recovered`, keeps the damaged slot read-only, and play resumes in a new slot.
Rejected: silent fallback. Renaming the damaged file aside and carrying on in the same slot, which hides the loss after a restart.
Reversibility: cheap

### 2026-12-28 — A verification report is not acceptance
Context: the slice list let verification finish with features absent or checks not run.
Chosen: a separate qualification gate that any unpassed required item blocks, waivable only by the owner.
Rejected: letting each slice decide what "verified" means.
Reversibility: cheap

### 2026-12-28 — The landed slice index was deleted by mistake and is restored
Context: a scripted edit cut `30-slices.md` at the first occurrence of "## Outstanding", which was inside a sentence, and removed S1–S23, the resolved questions and the section itself.
Chosen: the file is restored from `main` with S24–S35 appended.
Rejected: rewriting the history by hand.
Reversibility: cheap

### 2026-12-28 — Exhaustion costs time and health but always leaves three units
Context: verification found that a full-time job and exhaustion together take all 14 units, which the player cannot escape.
Chosen: an engine floor on free time, set to 3 by the campaign, and a health cost at energy 0.
Rejected: lowering only the exhaustion units in the campaign, which fixes this case but not a job plus a course (15 units). Removing the time penalty, which leaves exhaustion without a felt cost.
Reversibility: cheap

### 2026-12-28 — A running cost the player cannot pay becomes debt
Context: week-end item costs took cash below zero under the arrears rule.
Chosen: cash stops at 0 and the remainder is debt.
Rejected: adding it to overdue rent, which would push eviction for a bicycle. Forgiving it, which makes owning things free for a player with no cash.


### 2026-12-28 — Classic is two campaigns, each with one rival and one difficulty
Context: design 40 §4 asks for at least two rival personalities and an explicit difficulty selection, and the engine takes both from the campaign.
Chosen: `classic` (standard difficulty, the `steady` personality) and `classic-hard` (hard difficulty, the `climber` personality). Hard gives the rival higher starting skills and discipline and nothing else. `rivalRules` is set on these two only, so solo Stable Life behaves as it did. The engine pin moves to the S213 branch for the rival, on top of the week rules of PR 837.
Measured, 100 fixed seeds against the scripted competent player, alternating career paths: the rival is beaten often on standard and seldom on hard. The exact counts are bounded in `src/campaigns/classic.playthrough.test.ts`. A scripted player is not a person, so these say the race can go either way and nothing about how hard it feels.
Rejected: choosing personality and difficulty separately, which needs a campaign for every pair or a choice at game creation that the engine does not offer; a rival with extra money or time, which §4's fairness rule excludes.
Reversibility: cheap

### 2026-12-28 — Engine fixes are opt-in so old logs still replay
Context: the unconditional fixes in the week rules changed historical outcomes under unchanged versions while saves still claimed to be replayable.
Chosen: every behaviour change sits behind a campaign field, fixes included, and historical fixtures are not edited.
Rejected: raising the kind version, which ends replay for every consumer's saves. Keeping the fixes unconditional and updating snapshots, which makes `replayCompatible` false in fact.
Reversibility: cheap until published

### 2026-12-28 — A commitment is met whole or not at all
Context: clamping committed time let a job be worked and paid without its hours. This replaces the plain clamp and the energy health cost in the exhaustion entry above.
Chosen: under a passed threshold keep three units free; a job or course that does not fit is missed, with its pay and attendance.
Rejected: clamping hours and paying in full, which pays unearned wages. Pro-rata pay, which needs a new rule for attendance too. Keeping the floor at all times, which stops a full-time worker taking any course.
Reversibility: cheap

### 2026-12-28 — A conditional entry is any entry after a draw
Context: the review asked for guaranteed, conditional and invalid to be told apart.
Chosen: conditional when an earlier entry draws.
Rejected: evaluating every combination of outcomes, which grows with each draw. Accepting actions that need a successful roll, which lets a plan rest on luck.
Reversibility: cheap

### 2026-12-28 — A 0.1.0 save is migrated
Context: the earlier design said no `0.1.0` save needed preserving; the owner requires historical saves and progression preserved.
Chosen: `0.2.0` ships a migration from `0.1.0`.
Rejected: refusing them because `0.1.0` cannot be played through.
Reversibility: cheap

### 2026-12-28 — A course commits from the week after enrolling
Context: a second engine review found a class could be attended in the week of enrolling, before any hours were committed.
Chosen: the enrollment week is not a course week, as a new job does not pay in the week it is taken.
Rejected: committing the hours at once, which can exceed the week's remaining time and needs a second allocation rule. Allowing the class without commitment, which is progress for hours never set aside.
Reversibility: cheap until published

### 2026-12-28 — The design follows the merged engine, and the two qualification gates are separate
Context: the engine changes merged as `e04e9c8`, with its own reason code, forecast and planning types, and the single qualification list made the rival a condition of the solo slice.
Chosen: use `time_not_committed` (the entries above that say `commitment_unmet` mean this), take the planning and forecast types from the engine, and qualify the solo slice and the initial release as separate gates.
Rejected: asking the engine to rename the code or add forecast fields to match the request. One gate, which would keep the solo slice unqualified until the rival exists.
Reversibility: cheap

### 2026-12-28 — `eat` restores nothing, and item rewards are not authored
Context: no location gates `eat`, so it restored satiety for free anywhere. The engine at `d8712e7` applies no `item` event reward.
Chosen: `eatNeedDeltas: { satiety: 0 }`, so food is bought. The four `item` rewards are removed from events.
Rejected: leaving `eat` as it is, which makes groceries pointless; keeping rewards that silently do nothing, which shows a player a gift that never arrives. Item rewards are looked at again when the campaign turns on `rewards: "all"`.
Reversibility: cheap

### 2026-12-28 — Slice S26 turns the week rules on; four content choices go with them
Context: design 40 §6 names the rules. Playing them through showed content that could not work as authored, and nothing gave a figure for debt interest.
Chosen: food is bought and consumed, and `eat` and `rest` are location-gated (this replaces the `eatNeedDeltas` workaround in the entry on `eat` above). Debt interest is 100 basis points a week, provisional. The short night class now awards a certificate, as §16.4 calls it, and is the affordable way to the goal's certificate. Course skill rewards are raised to reach the requirement they open, because a skill reward sets a level and does not add to it.
Rejected: keeping course rewards at 20, which left line cook, systems administrator and supervisor closed to their own courses; raising starting cash to avoid the arrears of the first weeks, which §16.3 does not ask for.
Reversibility: cheap

### 2026-12-28 — Starting cash is $350, so a sensible opening has no arrears
Context: a first wage arrives in the third week, after two rents of $128 and a week of food. From §16.3's $200 every game opened in arrears, whatever the player did, which is a penalty with no choice attached.
Chosen: $350, in `03` §16.3, the campaign and the site's homepage. This supersedes the sentence in the entry on S26 that rejected raising it.
Rejected: delaying the first rent or paying an advance, which the engine has no rule for; a shorter application wait, since the engine requires at least one week.
Reversibility: cheap

### 2026-12-28 — A scripted player that does not always win is accepted for the first version
Context: the win rate of the scripted players was the only measure of balance available, over ten seeds on each career path.
Chosen: accept a narrow win rate and leave wages and needs as they are. The player is simple, so the rate is not a measure of difficulty for a person. With the $350 opening above it wins 7 of 10 seeds by food service and 8 of 10 by clerical work.
Rejected: tuning wages or needs until the script wins more often, which would tune the game to the script.
Reversibility: cheap

### 2026-12-28 — A published version is kept whole under `releases/`, and publishing checks it

Context: the release rule of `design/40` needs each published version's manifest, envelope and replay log, and nothing stopped a version being published without them.
Chosen: `releases/<version>/` holds `release.json` (engine commit and content digest), the exported campaign and a save written by that build, whose seed and action log are the replay log. `npm run release:check` fails unless the current version's record is complete and matches; `.github/workflows/release.yml` runs it, and any publish job added later needs it. The 0.1.0 pin and digest are also written in `src/release.test.ts`. 0.2.0 has no record until it is published.
Rejected: a record for 0.2.0 now, which would register an unpublished build; a digest-only record, which cannot show what was published or be replayed.
Reversibility: cheap

### 2026-12-28 — The release check trusts nothing in the manifest, and publishing runs the whole check first
Context: review of PR 162. `release:check` took the version from `content/manifest.json` without comparing its identity, version or resolution digest with the export, and the release workflow ran no tests.
Chosen: every manifest field is compared with the exported campaign, and anything that disagrees or is malformed stops the check. The workflow runs `npm run check` before `release:check`.
Rejected: leaving the other checks to `check:clean`, which a publish step might not run; accepting a manifest with several campaigns, because a release record names one.
Reversibility: cheap

### 2026-12-28 — CP3 excepts the release check
Context: `scripts/check-release.ts` must compare the manifest with the exported campaign before a publish, and CP3 said no production source reads `content/`.
Chosen: CP3 names that one script as an exception. The rule is unchanged for game and client code.
Rejected: rebuilding the export into another folder to check it, which would not test the files a publish would take; dropping CP3, which still keeps the content path from reading its own output.
Reversibility: cheap

### 2026-12-28 — The microwave gets its own event, and a theft can be reported
Context: the solo pass found `design/41` O25 one item short (the bicycle and the neon sign) and O14 unmet (the pickpocket offered no mitigation). The neighbour also asked for a toolkit the player might not own.
Chosen: a new event for the microwave, the 31st; the pickpocket is a choice between writing the loss off ($20, free) and reporting it ($8, one time unit); the neighbour asks to borrow "something".
Rejected: gating "The Fridge Dies" on the microwave, which removed a penalty from everyone else and moved scripted wins from about 585 to 705 of 1,000; gating the neighbour on the toolkit, which removes the event from most players.
Reversibility: cheap

### 2026-12-29 — A theft is taken as it happens, and an answer only recovers it

Context: review of PR 165. Both thefts were settled by the answer, a week later: spending first changed or avoided the loss, a theft in the last week never happened, and neither answer showed its cost. This replaces the pickpocket part of the 2026-12-28 entry on the microwave and reporting.
Chosen: the event's `automaticOutcome` takes the money and the stress as it fires, and its choices only give back, under the engine's `corrections: "apply"` rule. Reporting a pickpocket returns what was taken less $8 (`keepCents`); a successful run from a mugging returns all of it and its stress. The mugging is included because it had the same three faults. Stress moves into `automaticOutcome` so that a game ending that week keeps it. The engine states what each answer brings, and the client shows that rather than working it out.
Rejected: the loss as an answer's price, which would gate the free answer on cash; a fixed refund of $12, which gives money back that was never taken when less than $20 was held; settling unanswered choices when a game ends, which decides for the player; theft accounting in the client, which would be a second set of rules.
Not changed: events that only offer choices still do nothing until answered, so one that fires in the last week is never applied.

### 2026-12-28 — Every job can be taken, and the top job asks for management
Context: the only programming course raises the skill to 30, so the infrastructure engineer (55) could never be taken. The Wi-Fi job paid $780 for a uniform and no hiring check, against its own description.
Chosen: infrastructure asks programming 30 and keeps its check at difficulty 60. The Wi-Fi job asks management 45, the most a course gives, by application and by promotion, with a check at difficulty 70. A test holds every job requirement to what the content can give.
Rejected: a second programming course, which is new content; programming 60 for the Wi-Fi job, which nothing reaches.
Reversibility: cheap

### 2026-12-29 — Borrowing is limited by recent pay

Context: an idle player could borrow without limit and never be evicted. The owner asked for a cap, set by earnings as a bank would.
Chosen: half of the wages paid over the last four weeks, less the debt, with no base amount. Medians of 30 games: an idle player is evicted in week 8; one who works 8 weeks, stops and borrows everything, in week 18 owing $459.
Rejected: a flat $500, which ignores earnings; 100% of pay (evicted week 21 owing $947); a base amount for the unpaid, which no working player needed (0 of 200 behind on rent in weeks 1 to 6).
Reversibility: cheap

### 2026-12-29 — A step that would not fit in a save is not taken

Context: the load path refused saves over 2 Mi characters, but the browser wrote them and reported them saved. The action log grows with every planned change.
Chosen: every storage refuses a save over the limit, and the session goes back to the last save when an action would produce one. Seeds are at most 200 characters.
Rejected: playing on unsaved, which leaves progress that cannot be saved, exported into a loadable file or recovered; trimming the action log or the envelope, which breaks replay and the checksum; a higher limit, which only moves the point.
Reversibility: cheap

### 2026-12-29 — The Classic campaigns are built and tested but not exported
Context: the release checks on `main` require the manifest to list exactly one campaign, and the rival is still provisional.
Chosen: keep `classic` and `classic-hard` as sources with their tests, out of `content/`. A client cannot offer them until a release may carry them. This supersedes the export in the entry on Classic above.
Rejected: widening the release check for unfinished campaigns, which changes what `main` accepts for release.
Reversibility: cheap


### 2026-12-29 — S31: Classic is four campaigns, and Hard is skills and discipline
Context: The owner decided difficulty and rival personality are chosen separately, with a quarter and a half as provisional rival win rates, declared advantages only, and one place each for professional and senior posts and the premium homes.
Chosen: One campaign per difficulty and personality, built from Stable Life. Hard gives the rival +30 cooking, +30 programming and +30 discipline. Rival progress is measured against a player who only works, over 104 seeds, because a player who wins early cuts the rival's year short.
Rejected: **New-game options in the engine**, a contract change for the same choice. **Starting cash on Hard**, which the engine refuses and the owner did not want for a win rate. **Exact win rates as test thresholds**, which the owner ruled out; the tests hold that Standard is a contest and Hard is harder on each seed set. **A premium-home contest no rival takes part in**: `climber` now moves to a better home when the money is made and the happiness is not.
Reversibility: cheap; balance is measured again after savings, raises and performance.

### 2026-12-29 — Harmful events act at once

Context: an event that only offered choices did nothing until answered, so one firing in the last week was never applied: a player at health 62 met the flu and still won. The owner chose "harmful events act at once".
Chosen: the flu, dental emergency, broken boiler, friend's favour and broken fridge take their harm to health and happiness in an `automaticOutcome`, in every week, and their answers give part back, as the thefts do. Stress stays on the answers, since no amount is common to both and it is not a goal. The flu takes the 4 energy both answers share, and powering through takes the other 8. No answer is chosen for the player. Because the harm now lands before the week's actions, anything that week does to a need acts on the reduced figure: exercise can win back harm that it would have wasted at full health. Consequences accepted: where happiness stops at 0 the generous answer still gives back its whole amount (up to 4 points more for the favour, 3 for the fridge); health gives back up to 3 more when stress of 80 or more takes it to 0 in the answer week; a save from before, waiting at low health, can end healthier (largest differences found in the tested range: 6 flu, 6 dentist, 3 boiler), and in a few the old build ended the game where this one plays on (flu ending at 7 health, boiler at 4); the free favour and fridge answers can cost 5 more stress; any of the five can block or delay a win; and a flu that finds health at 10 or less when it arrives ends the game even for a player who would have stayed in bed.
Rejected: choosing an answer for the player in the last week, which decides for them; harm only in the last week, which makes one week play by other rules; taking the whole free-answer stress or energy on arrival, which lets a clamped need give back more than was taken; changing the engine or the pin.
Deferred: the engine records the money taken by an event and pays back no more (`takenCents`), but keeps no such record for a need. A recorded need loss with a capped give-back would remove both happiness edges.
Reversibility: cheap

### 2026-12-29 — Ordinary CI runs the release check

Context: `release:check` ran only from the publishing workflow (a tag or a manual start), so CI had never run it and no test showed it refusing a release.
Chosen: a test runs the check's command line as a child process, against the repository and against release records it writes to a temporary directory, so it runs wherever `npm test` does and publishes nothing. The script takes optional releases and content directories for that. `release.yml` is unchanged.
Rejected: a `release:check` step in ordinary CI, which fails on every development version.
Reversibility: cheap

### 2026-12-29 — S32: savings, a limit on raises, scored work, and the Bulgaria pack

Context: The owner decided: savings are safe from theft, pay nothing and count towards the $2,000 goal; a raise can be asked for once in eight weeks and never takes pay past 15% above the job's wage; work is judged on attendance, skill, energy and stress, with warnings and a way back; the Bulgaria pack is in English, in euros, with local prices.
Chosen: Stable Life turns the engine's `deposit_savings`, `withdraw_savings`, `negotiate_job_terms`, `raises` and `performanceRules: "factors"` on, so Classic has them too. Every job dismisses below a performance of 55, after two warnings. Attendance weighs 40, the job's skill 30, energy 30 and stress 30 (counted against). Stress falls by 2 a week, not 5, so a player who never rests carries it into the score. The Bulgaria pack is content only: Stable Life with its amounts replaced and an English Sofia text table, with string keys of its own because a host loads every campaign into one table. Sources and the amounts that are estimates are in `src/campaigns/bulgaria/SOURCES.md`. This ends the entry that kept Classic out of `content/`: the export holds six campaigns, and the release check wants a record for each.
Measured (seeds `rate-0` to `rate-999`, food service and clerical; a scripted player that plans shift, class and rest together): Stable Life 53.2% and 52.9% wins, against 53.5% and 54.0% on the game without this work (200 seeds each); Sofia 51.1% and 48.2%. That player is warned in 0.6% to 3.3% of games and dismissed in 0% to 2.4%. A player who never rests (200 seeds) is warned in 40% to 86% and dismissed in 20% to 61%.
Rejected: removing the weekly fall of stress, which works and changes more of the game; new weights with the old fall, under which a player who never rests is almost never warned; stress added by low energy, which warned most players who do rest; a night class of 2 hours, because a player who plans the week fits the 3-hour class beside part-time work.
Rejected: a second copy of the campaign for Sofia, which would drift from Stable Life; engine support for packs, which content alone does not need.
Not settled: Sofia's prices are partly estimates. Three `campaign.*` strings would collide if a second pack used another currency. The scripted player is not a person.
Reversibility: cheap

### 2026-12-31 — A Windows installer, packaged with Velopack and nothing else from it

Context: The installer is required for the first release and was to follow the owner's other apps, which all package with Velopack; Velopack had been left out of scope for the client.
Chosen: The owner approved Velopack as the packaging tool, with the shared SubZeroDev.Automation scripts at a pinned commit. Setup.exe, per-user MSI and portable zip, self-contained, app id `SubZeroDev.LifeInTheFastLane`, unsigned acceptance builds, releases in this repository. New dependencies: the `Velopack` package in the host and the `vpk` build tool, both 1.2.161. The approval does not extend to automatic updating.
Rejected: Inno Setup or a WiX MSI, which avoid Velopack but add a second packaging convention and scripts to maintain; the shared updater, which adds signing keys, a feed and network use to an offline game.
Not settled: whether public releases are code-signed.
Reversibility: expensive once players have installed it

### 2026-12-31 — 0.2.0 has release records before it is published
Context: The owner asked for the 0.2.0 records of all six campaigns as part of preparing the Windows installer. This replaces "0.2.0 has no record until it is published" in the entry of 2026-12-28 on `releases/`.
Chosen: `releases/0.2.0/` holds Stable Life's record, with one folder for each other campaign, and `generate.mjs` there says how the saves were made. The records do not publish anything: publication still needs the owner's approval. Until 0.2.0 is published a change to a campaign or to the engine pin means making its records again; after that they are never regenerated.
Rejected: a new version for each change before publication, which would number builds nobody received.
Reversibility: cheap until published

### 2026-12-31 — The game is named Goose in the Bus Lane
Context: The owner never chose "Life in the Fast Lane" and picked a new name before anything was published. Earlier entries keep the old one.
Chosen: "Goose in the Bus Lane" wherever a player or reader sees the name: the window, `GooseInTheBusLane.exe`, app id `SubZeroDev.GooseInTheBusLane`, package title, shortcuts, icon, clients, release notes and current documents. The owner also renamed the save folder, to
`%LOCALAPPDATA%\GooseInTheBusLane`: the first start copies the former folder and never changes it. Campaign ids, the browser database name, the `fastlane.local` origin and internal project names stay, because saves and history depend on them.
Rejected: renaming those internal names too, which would strand existing saves or buy nothing a player sees.
Reversibility: cheap until published, expensive after

### 2026-12-31 — Publication stays off until the shared publisher can verify the release tag
Context: The owner's review found that the release guard showed neither that the tag could not move nor that anyone had approved the run, and that the shared `Publish-Release.ps1` publishes its draft without checking the tag.
Chosen: The guard refuses anything it cannot see: a ruleset bypass list that is absent or not empty, administrator bypass of the `release` environment, a run without an authorised approval, a package no acceptance job installed, and a publisher without `-ExpectedCommit`. The last keeps publication off until SubZeroDev.Automation changes, which needs the owner's approval.
Rejected: wrapping `gh` to add the checks around the shared script, a second publication path to maintain; an administration credential in the publish job, far more access than publishing needs.
Not settled: the workflow token is not shown bypass lists, so how the owner wants that evidenced is still to decide.
Reversibility: cheap

### 2026-12-31 — Publish from a pushed tag without proving the ruleset's bypass list is empty
Context: Supersedes the same day's "Publication stays off". The shared publisher now takes `-ExpectedCommit`. The workflow token is not shown ruleset bypass lists, and the owner chose to publish the way HotCorners does.
Chosen: Pushing `v<version>` builds, tests and publishes after approval of the `release` environment. A bypass list that is not shown is warned about, never reported as empty; one shown with actors still refuses. Publication stays in this repository until the owner decides otherwise.
Rejected: a preflight on the owner's machine (a second step the owner did not want); an administration credential in CI (far more access than publishing needs); a separate releases repository (not decided, and `-ExpectedCommit` checks the tag where the release is made, which there holds no source commit).
Reversibility: cheap
