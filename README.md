# German Worksheets

Browser-based German handwriting, flashcards, crossword, word search, sound blending, text conversion, and packet generators.

The maintained website is in `outputs/`. The individual generators and Packet Builder share `outputs/assets/`; update that source once. Downloaded PDFs and historical scratch work are excluded from Git and Docker.

The interface uses AdminLTE 4.10.0, with its CSS, JavaScript, and MIT license bundled in `outputs/assets/` for offline use. Shared navigation and styling live in `app-shell.js` and `app-theme.css`. Source: https://adminlte.io/ and https://www.npmjs.com/package/admin-lte/v/4.10.0.

## Run with Docker

After the GitHub Actions build succeeds:

```sh
docker run -d --name germanworksheets --restart unless-stopped -p 8080:80 ghcr.io/clarencewollman-star/germanworksheets:latest
```

Open http://localhost:8080 on the Docker host. From another computer, use the host's address and port 8080.

GitHub may initially make the container package private. To allow pulls without signing in, change the package visibility to public in the package settings. Otherwise authenticate to ghcr.io with an account that can read the package.

## Build locally

```sh
docker compose up -d --build
```

## Update a server

From a checkout of this repository:

```sh
docker compose pull
docker compose up -d --no-build
```

## Update the website

After editing the site or changing the version, run `node scripts/stamp-version.cjs` to refresh local previews. The script rebuilds `outputs/assets/generated/`, public HTML references and `outputs/sw.js`. Docker also regenerates these files. Edit the service worker in `scripts/offline-worker.js`.

Edit the existing files in `outputs/`, then commit and push to `main`. The Docker workflow checks JavaScript, builds the image, verifies every served HTML/JS/CSS file, and publishes `latest` and a commit-specific tag to GitHub Container Registry. A server needs to pull and restart to use a new image.

The site can also be opened locally using `outputs/index.html`. No server stores worksheet text; generation happens in the browser.

## Offline access

Use HTTPS at the site root or run `python feedback/local.py` with Pillow installed and visit http://127.0.0.1:8080/. A local file or a plain HTTP address on the school network cannot register the offline app.

Open the menu and wait for **Available offline**. Installation is optional. If you install the app, open it once online and check the status inside the app too. Expand the status to check for updates or remove the local copy. Removing it turns off automatic downloads until you choose **Enable offline access**. Browsers can also clear stored files when space runs low.

The build includes the homepage, its tool cards and their local scripts, styles and images. Add lazy dependencies to the list in `scripts/stamp-version.cjs` and include them in the Docker context. Keep large media separate from automatic downloads. The test directory, admin pages and feedback service require a connection.

Each file is verified before saving. Interrupted downloads resume on reconnect or the next online visit. Once a complete update is ready, new pages use it automatically. Open worksheets stay in place until you navigate or reload. For the offline regression test, install Playwright and Chromium, then run `node scripts/test-offline.cjs` after stamping. Set `CHROME_PATH` to use another Chrome executable.

## Fonts

The embedded handwriting and Fraktur fonts retain their original ownership and licensing; the repository's software license does not relicense third-party fonts.
