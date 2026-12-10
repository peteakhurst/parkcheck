# ParkCheck

Photograph a Victorian street parking sign pole → "Yes, until 4:30pm" / "Don't park here".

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
