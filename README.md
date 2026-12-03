# Avatar

![The Druplicon avatar waving hello](images/druplicon.png)

Talking avatars that site builders manage: a 3D character with a voice, ears
and eyes, that remembers the people it knows. Place one with the **Avatar**
block, or open its own page at `/avatar/{id}`.

The module installs one avatar, the **Druplicon**, the Drupal drop: the
default. It also comes with a second character as an option, the **Pink
Druplicon**: the same drop in soft pink. Both are built in code
(`tools/build-druplicon.mjs`).

![Druplicon](images/druplicon-face.png) ![Pink Druplicon](images/drop_pink-face.png)

Each person may change their colors, size and voice in the avatar's *Avatar
and voice* menu, and pick another character the site offers for the avatar
(*Other characters a person may pick* in the avatar form), such as the Pink
Druplicon or another module's character. The module also comes with a
**scripted mind** that answers from keywords you write, so an avatar works
with no AI at all.

The same builder makes **drop friends** on the Druplicon for other modules to
ship: `node tools/build-friends.mjs --out <dir> <keyword>` (the presets:
`node tools/build-druplicon.mjs --list`), with hats, hair and colors. Avatar
Space ships a male and a female for each of its spaces this way, and an avatar
uses one as `<module>:<keyword>`.

Avatars that used the characters of 1.0.0-alpha1 (Cora, Professor Sage, The
Explainer, Coach, Nurse, Inspector) or of 1.0.0-alpha2 (Lulu and her versions)
move to the Druplicon or the Pink Druplicon when the site runs its updates.

The [AI Avatar](https://www.drupal.org/project/ai_avatar) module gives an avatar a
Drupal AI mind, ears and voice, and eyes that can see a camera picture.

## Features

- **Avatars as configuration**: name, persona, greeting, model (the Druplicon,
  the Pink Druplicon, another module's character, or any VRM 1.0 file), picture, voice, abilities and mind, at
  *Administration » Structure » Avatars*. Recipes can change them with the
  `setAbilities`, `setPeopleSettings`, `setVoice`, `setLook` and `setMind` config actions.
- **Its look, for the site and for each person**: the size of the stage
  (Small to Huge) and the colors of the character's parts (`Hair | #ff8fab`,
  one a line), in the avatar's *Look* settings or with the `setLook` config
  action. Each person may change the size, the colors and the voice for
  themselves in the avatar's *Avatar and voice* menu; their choices are kept
  in their browser, and *Back to the site's look* clears them.
- **An avatar of their own**: people with the *Have their own avatar*
  permission press *Make it mine* to keep their copy of an avatar on their
  account: its character, size, colors, voice and the parts it shows (a hat,
  a prop). It follows them to every device. The mind, persona and abilities
  stay the site's.
- **A 3D stage**: three.js and three-vrm, idle breathing, blinking, a mouth
  that follows the voice, 85 moves for every character, from a wave, a nod and a shrug to a dance, a spin, a peekaboo, a yawn and a salute, some with a little prop by the head or in a hand (stars, hearts, music notes, a book, a magnifier, a telescope, a globe, a rocket) and
  a flying pose for an avatar that flies over the page (the AI Avatar
  chatbot does). People who ask for reduced motion see it still; a browser
  that cannot draw in 3D gets a picture, and everything else works the same.
- **A voice**: answers are spoken with a browser voice you choose, with a
  Mute button.
- **Ears**: *Hold to talk* (or, when you turn it on, hold the Space bar anywhere on the page),
  *Keep listening* that sends each phrase when the person pauses, and *Listen
  for its name*: the microphone stays on and only what is said with the
  avatar's name (or other names you give it) goes to it, so it can sit in a
  room with people. Its name alone makes it listen to the next phrase. Set
  how long a pause ends a phrase. While it speaks or thinks, it hears nothing.
  Other modules can use the ear: the `avatar/ear` library, `Drupal.AvatarEar`.
- **Eyes**: one camera, or several at once (up to four), for example a face
  and a sheet of homework. A camera picture goes with a message only when the
  person presses *Look*, or with each message while a camera is on, as the
  site builder chooses.
- **People and memories**: tell an avatar which content types are people (a
  family member, a teacher, a researcher...) and which fields hold their
  relation or role, birth date or age, and "about". It knows them, works out
  their age each day, and keeps short notes about them. People of a content
  type without the relation field are named by their kind ("Student").
- **What it may look up**: choose content types an avatar may find and read
  (homework and materials, policies, questions and answers). The
  `avatar.knowledge` service searches them and reads an item as the person
  talking sees it on its page, published content they may see only; recipes
  set it with the `setKnowledge` config action.
- **A screen**: beside the avatar, a board it writes on, line by line, and
  people draw on (the drawing goes with their next message, as a picture);
  a video player for YouTube (its privacy mode), Vimeo or the site's own
  video files; a browser for pages of the site, and of the sites you allow;
  and a 3D map that flies to one of 40 cities. Each is an ability: *Board*,
  *Videos*, *Browser* (with *Allowed sites*) and *Cities*. The browser never
  opens pages that sign out, edit, delete or administer.
- **Minds as plugins**: `#[AvatarMind]` plugins decide how an avatar answers.

## The avatar studio

*Structure » Avatars » Studio* shows an avatar on its stage. Pick any avatar,
play every gesture that comes with the module and every move of your own, and
start a new avatar like the Druplicon or the Pink Druplicon (the add form
opens with that look).

**Moves of your own** (*Structure » Avatars » Moves*) are configuration: a
name, a length in seconds and keyframes in YAML. Each keyframe is a point of
the move from 0 (its start) to 1 (its end), and the move starts and ends at
rest:

```yaml
- at: 0.3
  bones:
    leftUpperArm: [0, 0, 1.2]     # radians round x, y and z
    rightUpperArm: [0, 0, -1.2]
  face:
    happy: 1                      # 0 to 1
  hands:
    left: open                    # open, point, fist, thumbsup, peace
    right: open
- at: 0.6
  bones:
    head: [-0.15, 0, 0]
  face:
    surprised: 0.3
```

A move is data, never code: only the bones, expressions and hand shapes the
stage knows are kept, in safe ranges. *Try it* on the form plays the move on
an avatar before it is saved. A mind makes a move by giving its machine name
as the gesture.

## Privacy and safety

Avatars are meant for homes and schools, where children talk to them.

- The microphone and the cameras are off until the site builder offers them
  and the person presses their button; the browser asks first. A badge shows
  while a camera is on, there is one click to turn it off, and leaving or
  hiding the page turns everything off.
- Nothing is recorded. A camera picture lives for the one message it goes
  with; the server passes it to the mind and keeps nothing.
- Speech recognition and online voices are the browser's own: some browsers
  send the audio or the text to their vendor. Say so to the people who use
  your site.
- Notes an avatar makes itself can wait for review (on by default): a parent
  or teacher with *Manage what avatars remember* approves them before the
  avatar uses them, and can change or delete any note. Notes can expire after
  a number of days, and when a person's content is deleted their notes go too.
- The 3D libraries can be served from your own site instead of the jsDelivr
  CDN (see below). The screen does reach other sites when it shows them:
  YouTube (youtube-nocookie.com) or Vimeo for a video, an allowed site in the
  browser, and for a city the MapLibre library (from `/libraries/maplibre-gl`
  when there, jsDelivr otherwise) with the OpenFreeMap map tiles. Leave those
  abilities off to keep visitors' browsers on your site alone.

## Requirements

- Drupal 11.2 or later, or Drupal 12.
- The Node and Options modules (in core).

## Installation

```bash
composer require drupal/avatar
drush en avatar
```

Then give the roles that may talk to avatars the *Talk to avatars*
permission, and *Show avatars something with a camera* where cameras are
offered.

## Configuration

- *Administration » Structure » Avatars*: each avatar's look, voice,
  abilities, people and mind.
- *Administration » Structure » Avatars » Settings*: where the browser loads
  three.js and three-vrm from. With *auto*, copies in `/libraries/three`
  (three.js's `build` and `examples/jsm` folders) and `/libraries/three-vrm`
  (three-vrm's `lib` folder) are used when both are there, the jsDelivr CDN
  otherwise.
- *Administration » Content » Avatar memories*: what avatars remember.
- For cities, put MapLibre GL JS's `dist` folder in `/libraries/maplibre-gl`
  to serve it from your site.

On a site with Drupal Canvas, the avatar's import map joins the one Canvas
keeps for the page.

In a recipe, the Druplicon is a config entity, and a recipe installs a
module's simple configuration only, so import it by name to have it:

```yaml
install:
  - avatar
config:
  import:
    avatar:
      - avatar.avatar.druplicon
  actions:
    avatar.avatar.druplicon:
      setAbilities:
        microphone: true
        cameras: 2
```

## Writing a mind

```php
#[AvatarMind(
  id: 'my_mind',
  label: new TranslatableMarkup('My mind'),
)]
final class MyMind extends AvatarMindBase {

  public function respond(AvatarTurn $turn): AvatarReply {
    return new AvatarReply('You said: ' . $turn->message, 'nod');
  }

}
```

A turn carries the avatar, the message, the camera pictures and a drawing
(for this turn only), the conversation so far, and when known the person
talking. In a chat (AI Avatar), it also carries the page the person is on:
its title and the places on it (menu links, headings, elements marked with
`data-avatar-place`) an avatar can fly to and point at. The `avatar.people`
service gives a mind the people the avatar knows and what it remembers about
them.

A mind shows things on the screen with lines in its answer, at the start of a
line or inline. The site takes them out of the words and checks them; each is
kept only when the avatar has its ability:

- `BOARD: <text>` writes a line on the board.
- `VIDEO: <link>` plays a YouTube or Vimeo link, or a video file of the site.
- `OPEN: <link>` opens a path of the site, or an https page of an allowed
  site.
- `CITY: <name>` flies to a city the map knows.

## Development

- PHPUnit: `tests/src/Kernel`.
- Acceptance tests: webship-js with `@webship-js/drupal-core-steps` and
  `@webship-js/drupal-cms-steps` (`tests/features`, see `tests/README.md`).
  CI runs them on a fresh Drupal CMS.
- The Druplicon: `npm install && npm run build:druplicon` writes
  `models/druplicon.vrm`.
- The Pink Druplicon: `npm run build:friends` writes `models/drop_pink.vrm`.
- Drop friends for another module: `node tools/build-friends.mjs --out <dir>
  <keyword>` (`tools/build-druplicon.mjs --list` names the presets in
  `FRIENDS`).
- Characters of other modules: a module can ship its own character, as
  `models/<name>.vrm`, `images/<name>.png` and `images/<name>-face.png`, and
  avatars name it `<module>:<name>` as their model and picture. Build one from
  a definition (a JSON file read by `tools/build-character.mjs`, with the pieces
  it shares in `tools/character-kit.mjs`: colors, hair `long`, `pixie`, `tufts` or `wild`, glasses,
  a moustache, a full beard, a shirt or a bow tie, a cap (`true` for a graduation
  cap, `'sport'` with a visor, `'nurse'` with a plus, `'detective'` with a brim), a whistle, a magnifier, a
  pin, and the body: `headScale` (a bigger head), `legScale` (shorter legs), `nose`, `openSmile`, `torso` (the half width and depth of the torso from the hips to the
  shoulders, rounder with a belly or slimmer) and `limbs` (thicker arms and
  legs, 1 is the default)...):
  `node tools/build-character.mjs path/to/name.json --out path/to/module/models`.
- Their pictures, `images/<keyword>.png` (waving) and `images/<keyword>-face.png`
  (for small spots such as a chat header), are rendered from that model on the
  module's own 3D stage, with a transparent background.

## Credits

The Druplicon is licensed under the GPL (https://www.drupal.org/druplicon);
Drupal is a registered trademark of Dries Buytaert. The model in this module
is built in code after the Druplicon and is not an official Drupal asset. The
gestures and the Druplicon builder come from the Webship avatar work.
