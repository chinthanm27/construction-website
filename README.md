# Anugraha Constructions website

[![The house being built, from the website](docs/preview.gif)](docs/website-tour.mp4)

**Videos:** [tour of the website](docs/website-tour.mp4) · [the build film](docs/build-film.mp4)

| | |
|---|---|
| ![Home page](docs/home.jpg) | ![Build film on scroll](docs/build.jpg) |
| ![Inside the house](docs/interior.jpg) | ![Live 3D model](docs/3d-model.jpg) |
| ![Projects](docs/projects.jpg) | ![Contact form](docs/contact.jpg) |
| ![Admin login](docs/admin-login.jpg) | ![Managing projects in the admin](docs/admin-projects.jpg) |
| ![Adding a project](docs/admin-add.jpg) | <img src="docs/phone.jpg" alt="On a phone" width="240"> |

## Run it

    npm install
    npm run admin    # create the admin login on this computer (or give it a new password)
    npm start        # website, admin and database on this computer: http://localhost:5173

Everything runs on Cloudflare: `site/` (built pages), `worker/index.js` (backend), D1 database (`migrations/`).

## Going online

1. Make a free Cloudflare account in the client's name, then `npx wrangler login`
2. `npx wrangler d1 create anugraha` and paste the id into `wrangler.jsonc`
3. `npm run deploy`
4. `npm run admin -- --remote` and let the client type their own password
5. Connect the domain in the Cloudflare dashboard, then send one test enquiry

Forgotten password: run step 4 again.

- `public/film/d`, `public/film/m` the rendered film for wide and phone screens: `film.0.bin` + `film.1.bin` or `film.bin` (build and walk; split because Cloudflare allows 25 MB a file), `orbit.bin` (opening shot), stills, and numbered pictures used only by browsers without WebCodecs
- `src/film.js` film player: decodes short H.264 groups on the processor (the graphics chip stutters when it has to decode and draw) and shows whole pictures in order on an even beat (phones, with fewer pictures, glide between them)
- `src/main.js` scroll choreography, content rendering, form
- `src/model.js`, `src/model-data.js` the live 3D architect's model in the Architectural Design service (WebGL2; the flat drawing shows where that is missing). `film-source/model.py` makes the data from `house.json`. The view for each line is chosen from its wording in `viewFor`
- `src/data.js` content snapshot; live content comes from the backend
- `src/style.css` colours are set once at the top (`--ox`, `--deep`, `--gold`, `--lime`)
- `film-source/` the Blender scene the film was rendered from (Blender 4.5, Python). Needed only to change the house or re-render
- `previous-version/` the earlier real-time 3D version, kept for reference. Not part of the build

## Admin

`/admin/` is the staff area (`admin/index.html`, `src/admin.js`, `src/admin.css`). The backend checks the login on every call. The browser turns the password into a key (`src/key.js`), so the password itself is never sent or stored. A login lasts 12 hours or until the tab is closed. After 8 wrong tries it is blocked for 15 minutes.

`npm run demo` starts a practice copy with a temporary login and no server: changes stay in the browser. The login is in `src/demo.js`. Never publish `dist-demo/`.

Scanned materials, skies, plants and furniture are from Poly Haven (CC0, free for commercial use). The house is original.
