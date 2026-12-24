---
name: t3-photos
description: In T3 Code, show real photos of the things an answer names. Use unasked when the reader would tell them apart, recognize or imagine them by sight, such as breeds, plants, dishes, places, buildings, artworks, gear or people. Skip code, math, abstract ideas and one-line facts.
---

Write one item per thing the answer compares or introduces, at most 12, and pipe them to the script. Load T3 `html_preview` and `html_render` in the same turn.

```sh
node <skill-dir>/scripts/photos.mjs <<'JSON'
{"items":[{"name":"柴犬", "find":"Shiba Inu", "note":"卷尾、立耳，独立爱干净。", "facts":[["体型","小型"]]}]}
JSON
```

- `name`, `note` and `facts` are what the reader sees, in their language. The note says in one short line what to look for in the photo or what sets this one apart. Give every item the same facts, at most three, or none.
- `find` is the exact title of the Wikipedia article, whose lead photo is used. Prefix a language when only that edition has it, as in `"zh:红烧肉"`. Pick the precise title, `Jaguar Cars` rather than `Jaguar`.
- `file` picks one Wikimedia file by name instead. Use it when the note is about an angle, part, stage or variety that a lead photo rarely shows, such as a crow's tail in flight. `node <skill-dir>/scripts/photos.mjs --list "American crow"` prints every photo in that article with its description.
- `image` with `page` takes a photo from the web, for products, news and anything Wikipedia lacks. Search first, then run `--list` with the address of the page that names the thing, several pages at once in parallel. It prints the images there with their captions. `page` is where the reader can check it. Prefer the maker's own page, and skip a page that fails rather than fight it.

The script prints what each photo shows and lists every MISSING item with the reason. Fix the title or search the web, then run it once more. Leave an item without a photo in the text rather than show a stand-in.

Preview the printed `view.html` and look at every photo. Is it the thing named, and does it show the trait the note mentions? Change a note its photo does not show. Replace a wrong, unclear or distressing photo. Then `html_render` it with a title and `height` 2000, so that the frame fits it on every screen. If photos keep failing, answer in text.

Look up facts you are not sure of before you write them, above all prices, dates, sizes and anything recent, and link the pages you used in the reply. The reply answers the question on its own in a few sentences. Do not repeat the cards. A choice needs a recommendation, not only a gallery.
