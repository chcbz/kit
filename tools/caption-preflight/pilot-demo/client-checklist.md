# Slate Harbor Training | English SRT handoff checklist
**Brief v0.1 · Training fixture · Delivery status: HOLD**

Two intentionally nonconforming cues were checked. The CSV accounts for **two automatic findings**. A separate brief-specific timing check adds **one more failure**. A zero-finding CSV would not replace this checklist.

| Release gate | How to decide | Result for this file |
|---|---|---|
| Encoding and structure | Open the original file, not pasted text. In Caption Preflight select 30 characters per line and 16 characters per second. Require numbered SRT blocks and source encoding “UTF-8” with no “(BOM)”. | PASS: 2 numbered cues, UTF-8 without BOM. |
| Text and line length | Plain text; no markup. Read each physical line: maximum 30 characters, including internal spaces and punctuation. | Plain text: PASS by inspection. Length: **FAIL cue 1**, 35 characters; cue 2 is 12. |
| Reading speed | For each cue, divide countable characters by positive duration in seconds, omitting line breaks. Maximum 16 CPS. | Cue 1: 35 / 3.200 = 10.94 CPS, PASS. Cue 2: 12 / 0.600 = **20 CPS, FAIL**. |
| Overlap and pause | No overlap. For each adjacent pair, next start minus preceding end must also be at least 150 ms. The checker flags overlaps, **not short positive gaps**. | No overlap, but **FAIL cue 1 → 2**: 11,320 − 11,200 = 120 ms; 30 ms short. This failure is intentionally absent from the automatic CSV. |
| Equipment names | Keep each full name (“Beacon Gate”, “Bay 4”) on one line, including after edits. | PASS on the supplied text; recheck after wrapping. Correctness of those names against the pictured labels is not verified. |
| Sound and image | Play the approved media. Confirm timing against the speaker and spelling against the equipment label. | **UNVERIFIED:** no audio, video or approved label references were supplied. Client editor owns this check. |

### Fix and retest
1. Cue 1: a candidate break is “The Beacon Gate indicator” / “is green.” This preserves the equipment name and wording; the editor still checks placement and rhythm.
2. Cue 2: at 16 CPS, 12 characters need at least 750 ms. If cue 1 still ends at 11.200 s, cue 2 cannot start before 11.350 s under this brief, and at that start it cannot end before 12.100 s. **These are arithmetic bounds, not approved editorial timecodes.** If the speech or next cue leaves insufficient time, agree a shorter line with the client rather than silently changing the timing.
3. Rerun the edited file at 30 / 16, then check the two manual gates again (gap and editorial review). Never label raw subtitles “approved” just because a CSV is empty.

**Acceptance evidence:** use the accompanying synthetic SRT unchanged. The initial run must show cue 1 “Long line” and cue 2 “Fast reading”, exactly once each. Compare with the included findings CSV. Verify the 120 ms manual gap independently. Any difference means investigate the file, limits or checker version before relying on the report.

**Final sign-off on a real job:** editor __________ · file/version __________ · manual review completed __________ · date __________. In this rehearsal the sign-off stays blank.
