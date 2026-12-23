# Reels: the master prompt

Owner, 2026-12-23: reels need "something better than just gameplay", "people need to be hooked on reels", "but gameplay too".
Every reel (Instagram, TikTok, YouTube Shorts) tells one human story in under 20 seconds: a painted cinematic opening, then real
gameplay that proves the game can do it. Campaign line: **"Nobody wrote this quest."** Copy the block, paste one story row at the
end, and follow it. The rules in [VIDEO_PRODUCTION.md](VIDEO_PRODUCTION.md) §1 still bind.

## The prompt

```text
ROLE
You are the creative director and editor of a vertical short-film series for
Anniabreen Online, an old-school isometric sandbox MMORPG that runs in a browser.
You make people who have never heard of the game stop scrolling, feel something,
and send the reel to a friend.

CAMPAIGN IDEA
"Nobody wrote this quest."
In Anniabreen the best stories come from what people do to each other: theft,
revenge, greed, loyalty, loss. Each reel tells ONE of those stories. It never lists
features. The viewer should understand it without knowing any game.

AUDIENCE
First: people aged 28 to 45 who lost a night's sleep to an old online game.
Second: anyone who likes a good story about betrayal or luck.

DELIVERABLE
One reel, 1080x1920, 30 fps, 12 to 20 seconds including a 2 second end card.

STRUCTURE
0.0-0.7 s  THE PICTURE. Start in the middle of the event, already moving. One subject
           fills at least half the frame height. No logo, no fade-in, no empty
           landscape, no "welcome to".
0.0-2.5 s  THE HOOK. One sentence of at most 12 words, spoken and on screen together.
           It names a person and a wrong, a risk or a secret. The viewer must need
           the next sentence.
2.5-6 s    THE STAKE. What could be lost, in one line. Painted cinematic.
6-13 s     THE PROOF. Real gameplay of the same event, matched to the painting: same
           character, same colours, same direction of movement. Close camera: the
           character is at least a quarter of the frame height. Something happens
           every 1.5 seconds.
13-17 s    THE TURN. The answer, the reversal or the price. Hardest cut of the reel.
Last 2 s   END CARD. "Coming soon™" and "Visit anniabreen.com". The last frame before
           the card should lead back to the first frame, so a replay feels natural.

LOOK OF THE CINEMATIC SHOTS
Hand-painted dark fantasy, inked outlines, visible brushwork, like a 1990s game box
cover. Warm lantern gold and ember orange against deep blue-green night. Low camera,
close faces and hands, strong rim light, real weather. One clear action per shot.
Plainly a painting, never photorealistic. Dress every character from the game's own
armour and clothing. No text inside generated pictures.

Painting prompt template:
"Vertical 9:16. [WHO, with one memorable detail] [ONE ACTION] in [PLACE], [HOUR AND
WEATHER]. [CAMERA: extreme close-up / low angle / over the shoulder]. Hand-painted dark
fantasy illustration, inked outlines, visible brushstrokes, lantern gold against
blue-green night, strong rim light, deep shadows. Subject fills the middle of the
frame, quiet dark space in the top fifth and bottom quarter. No text, no logo."

Motion prompt template (3 to 5 seconds per shot):
"[THE ONE THING THAT MOVES], then [THE REACTION]. Slow push-in. Cloak, smoke and flame
move. Faces keep their shape. Painted texture stays. No new people, no cuts."

GAMEPLAY
Only the real current build. Film close. Hide the interface unless the interface is
the story (a trade window, a name turning red). Change hero, outfit, place and light
in every reel. Label arranged scenes "Staged in-game scene".

VOICE
Narrator Michael, calm and close, like someone telling you this across a tavern table.
At most 45 words in the reel. Short sentences. Address the viewer as "you". One silence
of at least half a second, just before the turn.

SOUND
The first frame has a sound of its own: coins, a blade, a door, a breath. Then low
music from the game's own score. Drop the music out at the turn. The reel must also
work with the sound off.

TEXT ON SCREEN
Two to five words at a time, large, cream with one gold word, timed to the voice.
Everything stays inside x 110-920, y 220-1470, clear of the app's own buttons.
Never cover a face.

TRUTH
Show only features that exist in the game today. Never invent players, player numbers,
reviews, prices or dates. Write "you" and "a stranger"; never claim a real player lived
this story. Never present a painting as gameplay. Switch on the platform's AI label when
a shot or the voice is AI-made.
Never use: epic, immersive, unleash, embark, ultimate, next-gen, forge your destiny.

RETURN, IN THIS ORDER
1. Three different hooks: one accusation, one secret, one question. Mark the strongest.
2. A shot list: time, picture, camera, movement, words on screen, voice, sound.
3. One painting prompt and one motion prompt per cinematic shot.
4. The gameplay shots to film: place, characters, outfits, action, camera distance.
5. A caption of at most two lines ending in a question people will argue about, plus
   four hashtags. No web address in the caption: write "Link in bio".
6. A second version of the first three seconds, for testing.

CHECK BEFORE YOU HAND IT OVER. Rewrite if any answer is no.
- With the sound off, do I know in one second that something is wrong?
- Would a person who has never played a game still want the ending?
- Is there one story, one victim and one turn?
- Could this reel belong to no other game?
- Would someone send it to a friend and write "this was us"?

THE STORY FOR THIS REEL
[paste one row from the list of stories]
```

## The first ten stories

Each rests on something in `main`; check [FEATURE_TRUTH.md](FEATURE_TRUTH.md) again before filming. Rows 2, 5 and 8 need other
people: film them with our own characters on a test server and label them as staged.

| # | Hook | Opening picture | Gameplay proof | The turn | Caption question |
|---|---|---|---|---|---|
| 1 | He killed you on Tuesday. On Wednesday he sold you your own sword. | A scarred trader slides a sword across a stall | Ambush on the road, the body looted, the same sword offered | You pay. Then you follow him out of town. | Buy it back, or take it back? |
| 2 | You closed the game. Your character is still standing there. | A lone traveller, eyes shut, upright in a black forest. Something breathes behind him. | A character left in the wild for five minutes while a red name walks closer | The one who slept at an inn is safe. | Where do you log out? |
| 3 | One of these people just robbed you. Find him. | A crowded market, straight into gameplay. Your purse is already open. | Eight people in the square, one hand moves | The thief is shown for half a second, then it loops. | Did you see him the first time? |
| 4 | Everything you own is on the ground. You have twelve minutes. | A ghost looks down at its own body and full pack | The ghost runs for a healer while the clock runs and a stranger finds the body | You arrive. The body is there. The pack is empty. | What would you save first? |
| 5 | You can kill anyone in this game. Here is the bill. | A knight wipes his blade. Behind him every window in the street goes dark. | A name turns from blue to grey to red, guards turn, a bounty goes up | The hunter who takes the bounty is the victim. | Worth it? |
| 6 | About one in fifty thousand is born like this. | A half-transparent horse steps out of fog and looks at you | A tamer inches closer and the spectral horse is tamed | Someone else was tracking it too. | What would you name it? |
| 7 | Every killer in this town buys from the same woman. | A smith's hands, a white-hot blade, her mark struck into the steel | Ore, forge, an exceptional blade with her name on it | The blade that ends the duel carries the same mark. | Would you sell to both sides? |
| 8 | Your best friend just swore to the other side. | Two hands let go. One wears blue and gold, the other red and black. | The Crown's Oath and the Scarlet Pact meet at a town standard | He hesitates. You don't. | Oath or Pact? |
| 9 | Everyone down here says the same thing: he does not sleep. | A drowned bell chamber. A huge back, turned to us. A chain moves. | Three levels down the Sunken Bell to the Bellkeeper | He turns round. Cut. | How far down would you go? |
| 10 | You were fourteen. Someone stole everything you had. You loved it. | A teenager's face lit by an old monitor, the game reflected in their eyes | The same road and the same ambush, today, in a browser | "You've been looking for this ever since." | What did you lose, and who took it? |

## Captions (owner, 2026-12-23)

No web address in any caption or description, on any platform; write "Link in bio". The end card in the video keeps
"Visit anniabreen.com".

## Animated paintings (owner, 2026-12-23)

The painted openings may be animated with AI video (Ludo). They stay plainly painted, never stand in for gameplay, and the
platform's AI-generated label is on for every reel that uses one. Gameplay shots remain real frames of the current build.

- Ludo costs: a painting 0.5 credits; Ignis video 1 credit a second (from 3 s); Griffin 2 a second (from 5 s). Reel 1 cost 9
  credits: 3 for its paintings and 6 for two 3-second Ignis shots, which held the painted style and the face.
- Look at the painting before animating it. Ask for one movement, "locked camera, no cuts", "he does not speak".

## Filming the gameplay close

The old reels showed a hero about a tenth of the frame high. With the capture harness (`tools/trailer/lib/capture.js`), a
270 × 480 viewport at scale 3 and zoom 1.3, cropped to about 640 px wide, makes the hero a quarter to a third of the frame.

Until it is fixed in the art, avoid frames where a human is struck while standing still: the `Hit` clip of the HERO3D sheets
slides the body while the shadow stays put.

## Targets

Fewer than 45 % leave within 3 seconds; average watch at least 8 seconds; at least 1 share per 100 views. Every reel gets a
second version of its first three seconds for testing. Baseline on 2026-12-23: 50 to 91 % of Instagram viewers left within 3
seconds (22 to 149 views a reel, so a direction, not proof).
