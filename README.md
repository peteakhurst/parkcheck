# ParkCheck

Photograph a Victorian street parking sign pole → "Yes, until 4:30pm" / "Don't park here".

**Demo:** https://parkcheck-demo.netlify.app (sample signs only, so it runs without an API key). Run it locally with your own key to read real photos: `npm start`.

- `src/schema.js` – what Claude is asked to read off the signs (and how Victorian signs work)
- `src/extract.js` – sends the photo to Claude, gets structured restrictions back
- `src/rules.js` – pure logic: given restrictions + a time, can you park and until when
- `public/index.html` – the phone UI

## Run

    cp .env.example .env      # paste your API key in
    npm start                 # prints a URL to open on your phone (same Wi-Fi)

## Test

    npm test                  # parking logic, Melbourne scenarios, no API calls
    npm run make-signs        # render synthetic sign images into test/signs/
    npm run eval              # send test/signs/* to Claude and grade the answers

To test with real photos, drop `name.jpg` into `test/signs/` with a `name.json`
holding `{ "expect": [...] }` in the same shape as `test/signs/cases.js`.
Photos without a `.json` are still read and printed, just not graded.

## Demo site

- `npm run build` assembles `dist/` (page, rules engine, sample signs). Netlify runs it with `DEMO_MODE=samples`, which hides live photo reading.
- `samples/readings.json` holds the sample readings. `npm run mock-samples` builds them from `samples/photos.json` (real photos, read by hand) and the answer keys in `test/signs/cases.js`; `npm run read-samples` has Claude read them for real instead (needs `ANTHROPIC_API_KEY`).
- `netlify/live/read-sign.mjs` is a ready serverless version of the API with daily caps (30 reads a day, 3 per visitor, counted in Netlify Blobs). It isn't deployed; `netlify.toml` says how to turn it on.

## Photo credits

The real sign photos in `samples/photos/` are openly licensed and were resized for the demo. Their hand-made readings are in `samples/photos.json`.

- "Parking sign - 2P - 9am to 6pm" by Matthew Paul Argall, [CC BY 2.0](https://creativecommons.org/licenses/by/2.0/), [source](https://www.flickr.com/photos/79157069@N03/24472236753)
- "Signs - Owner Onus Applies, Parking Area 2P Unless Otherwise Specified" by Matthew Paul Argall, [CC BY 2.0](https://creativecommons.org/licenses/by/2.0/), [source](https://www.flickr.com/photos/79157069@N03/28848684051)
- "Sign: Loading Zone, 9am to 5pm" by Matthew Paul Argall, [CC BY 2.0](https://creativecommons.org/licenses/by/2.0/), [source](https://www.flickr.com/photos/79157069@N03/42703335761)
- "No standing sign and tow away sign on Operations Road, Melbourne Airport" by philip.mallis, [CC BY-SA 2.0](https://creativecommons.org/licenses/by-sa/2.0/), [source](https://www.flickr.com/photos/122687277@N03/53058575826). The resized copy is shared under the same licence.
- "Permit zone / No standing" by gemsling, [CC BY 2.0](https://creativecommons.org/licenses/by/2.0/), [source](https://www.flickr.com/photos/23876767@N00/374364663)
