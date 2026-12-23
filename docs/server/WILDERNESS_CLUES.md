# Stage 7 wilderness clues

The first pilot uses the aftermath of a real Tobin caravan incident on the Mynoc–Vespar road. Give travellers a visible sign at the incident site, such as a drawn wagon rut or scattered packing straw. Use existing decorative assets where suitable. Any traveller on the road should be able to notice it in daylight without a skill check or map marker. This pilot depends on a committed incident from Stage 6.

| Clue | Audience | Lifetime and detail |
| --- | --- | --- |
| Wheel ruts or scattered packing straw | Any traveller who can see it | Lasts with the physical scene. Indicates a direction or broad area. |
| Witness account | A traveller within ordinary talk range | One account tied to what the witness observed. After the lead expires, an old account can describe past events without giving an actionable destination. |
| Tracks | A player who succeeds at Tracking | Bind the trail to particular evidence. Better Tracking can read it from farther away. A stale or severed trail ends without updated coordinates. |
| Obscured entrance details | A player who succeeds at Detecting Hidden | Reveal a nearby physical clue within the skill's reach. Keep the entrance discoverable by ordinary exploration. |
| Examined aftermath | A player close enough to examine remains | Forensic Evaluation can add context from evidence already available at the scene. Keep existing access and privacy rules. |

Each clue should refer to a committed incident, its location or coarse direction, visibility class and expiry. Treat it as a description of evidence. It does not create cargo, modify looting rights or promise a reward. Scope delivery to the realm and the intended recipients. Current actor Tracking can send exact positions, so use a separate clue payload for approximate evidence. Do not include an unrelated hidden actor's identity, coordinates or inventory. Revalidate range and eligibility when reading or following evidence. A failed or expired clue can report that it went cold without giving the last unseen movement.

The initial regression in `tests/server/unit/locks-tracking.test.ts` exercises the existing server Tracking command. A successful novice check cannot list the target beyond novice range. A skilled tracker can list and follow the same target. Other clients receive no trail messages from that follow. Hiding the target ends the trail and stops coordinate updates. This is a deterministic world fixture, with the target's hidden state set directly. It does not implement a wilderness clue.

For the live pilot, exercise two clients at the same encounter both with and without skill. Check daylight visibility, non-gory cues, sound alternatives, closed paths, expired leads, server restart and what a bystander receives. Verify phone and controller usability. Disabling advanced clues must leave ordinary visual discovery available.
