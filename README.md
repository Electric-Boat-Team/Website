# Terrapin Works Electric Boat Team — Website

Content and build for the team website.

## Experimental Independent Site (`no-campuspress`)

This branch builds a standalone site about the UFO conversion for PEP East 2027 rather than fetching the CampusPress theme. `npm run build` runs `scripts/build-independent.mjs`, copies `standalone/index.html`, `styles.css`, and `script.js` into `dist/`, and copies only its explicit image allowlist from `public/independent/` into `dist/assets/`. Unused source images are not shipped. The build makes no network requests and leaves the existing Wrangler configuration serving `dist/` unchanged. The CampusPress scripts and content are retained but are not used by this build. The CampusPress documentation below describes the original workflow, not this branch's default build.

The page allows search indexing, and its social image URL points to `https://electricboat.umd.edu/assets/workshop-detail.jpg`. The image will be available there after the production domain points to the static site. Google Fonts supplies Manrope and Barlow Condensed at runtime, with system font fallbacks if unavailable. All page content and images are local and remain readable without JavaScript. On desktop, one sticky photograph area changes as its matching description scrolls through the center of the viewport. Mobile and no-JavaScript views show each photo beside or above its own text. JavaScript also adds a subtle scroll-linked hero pan. Reduced-motion preferences disable the hero movement and photo transitions.

Required assets in `public/independent/`:

| File | Source / subject |
| --- | --- |
| `logo.png` | Official team logo |
| `workshop.jpg` | IMG_9444, team around the white boat |
| `workshop-detail.jpg` | IMG_9445, UFO workshop hero |
| `boat.jpg` | Whole UFO on grass, 960 x 723; displayed without upscaling |
| `mount.jpg` | Mast socket and adjacent front strut opening with measuring tape |
| `foil-detail.jpg` | Front strut cross-section, not a foil cross-section |

Asset provenance: [provided team Drive folder](https://drive.google.com/drive/u/0/folders/1_S-kUNB81nEOsZ3k1AI9-FXeU9Zkqt-x). Keep those filenames when preparing the supplied photographs. The builder validates all required inputs before replacing `dist/` and reports missing files explicitly.

```bash
node --check standalone/script.js
node --check scripts/build-independent.mjs
npm run build
npm run preview
```

Edit the independent page in `standalone/`. Image references use `assets/<filename>` relative to the page. The story follows the UFO, the planned motor leg through the mast socket, and the independently retained stock foil system. Cooling, cabling, and clearance are under study; the page makes no measured performance or race-result claims. The unrelated outdoor catamaran restoration and whiteboard photographs remain in the source directory but are not emitted.

Engineering provenance: the provided Drive document **Systems for UFO hydrofoil conversion - PEP2027**. Competition dates, location, and Maryland's crewed displacement listing are from [ASNE's PEP page](https://www.navalengineers.org/Education/Promoting-Electric-Propulsion-PEP): PEP East, Portsmouth, Virginia, April 13-16, 2027. Recheck the organizer's schedule before publication. Joining uses the team's actual interest form. Sponsorship inquiries link directly to the team email address.

## Team pages

`npm run build` also generates `/team/` and one page per person at `/team/<slug>/` from `standalone/team.json`. Anyone whose role is not `Member` is shown first as a lead, with their role as a tag; everyone else follows untagged. Display order within each group follows the file. Each entry has a name, role, study line, bio paragraphs (trusted HTML, so links are allowed), links, and optional `photo`, `resume`, `gallery`, and `video` fields. Put headshots (4:5 crop, about 800 x 1000) in `public/independent/team/`, extra photos in `public/independent/team/gallery/` (give each gallery entry its pixel `width` and `height`), and resume PDFs in `public/independent/resumes/`. A person without a photo shows their initials. The build fails if a referenced file is missing.

Clicking a headshot animates it into the person's page using cross-document view transitions in Chrome, Edge, and Safari; other browsers and reduced-motion settings load the page normally. Resumes are embedded on desktop and offered as Open and Download buttons everywhere.

## Live

- Production: https://website.vcasado.workers.dev
- Every branch and pull request gets a preview: `https://<branch>-website.vcasado.workers.dev`

This is a Cloudflare Worker serving static assets. It is **not** GitHub Pages; there is no Jekyll build and no `github.io` URL.

## Layout

```
content/                 HTML fragments, shared by both deployments
scripts/build-site.mjs   inserts content/ into the public CampusPress theme -> dist/
scripts/deploy-campuspress.mjs  pushes content/ to the WordPress REST API
campuspress.json         CampusPress URL and optional page title overrides
wrangler.toml            Cloudflare Worker config
```

## Adding content

Edit the files in `content/`. They are Gutenberg block markup and plain HTML at once — the `<!-- wp:... -->` markers are comments to a browser, so the same file feeds both Cloudflare and CampusPress.

Stick to native blocks (groups, headings, paragraphs, lists, tables, images) so the content renders on both. The Cloudflare build fetches the published standard-page shell from `electricboat.umd.edu/join-the-team/` and uses its public theme CSS, header, sidebar, footer, and UMD banner script. The build fails if that page is unavailable or its required shell markers or UMD script are missing; other theme changes may still affect the preview. WordPress-only features such as its editor bar and dynamic widgets may also differ.

Add a lowercase, hyphenated `content/<slug>.html` file. The build automatically serves it at `/<slug>/` (except `home.html`, served at `/`). The manual CampusPress sync creates or updates a draft at `draft-<slug>`. Add an optional title override under `pageMetadata` in `campuspress.json`; there are no WordPress IDs to maintain. Removing a source file does not delete any WordPress page.

## Build

```bash
npm run build      # writes dist/
npm run preview    # build and serve dist/ locally
```

## Deploy

**Cloudflare** is connected to this repo through Workers Builds:

- Production branch: `main` → `npx wrangler deploy`
- All other branches → `npx wrangler preview`, and the preview URL is posted on the PR
- Build command: `npm run build`, root directory `/` (requires access to `electricboat.umd.edu`)

`wrangler preview` needs the empty `[previews]` block in `wrangler.toml` and `wrangler >= 4.135.0` (pinned in `package.json`).

**CampusPress:** The legacy scripts remain in the repository for reference, but their GitHub Actions workflows have been removed. The standalone site does not use CampusPress.

## Upload to UMD static hosting

You need access to the `webhosting-static-electricboat` SIMS group and a UMD directory account. Ask the site administrator to add you if needed. Connect to the UMD VPN first when off campus.

### One command (Linux or WSL)

Needs Git, Node.js 20 or later, and OpenSSH 8.4 or later (Ubuntu 22.04+ and current WSL Ubuntu have it). In WSL, clone inside the Linux home folder (`~`), not under `/mnt/c`.

```bash
git clone https://github.com/Electric-Boat-Team/Website.git   # once
cd Website
scripts/upload-umd.sh
```

The script pulls the latest `main`, builds `dist/`, shows what it will upload, asks for your directory ID and password, and uploads everything to the `electricboat` folder. If the password is wrong it says so and lets you retype it; if UMD asks for Duo or another code, that prompt appears in the terminal for you to answer. It signs in once and stops at the first failed upload.

After a successful upload it makes the server folder match the build: every file and folder on the server that is not in `dist/` is deleted, hidden files (names starting with `.`) included. It shows the full list and asks first. If the list is larger than the site itself, you must type the folder name to confirm, since that is either a first big cleanup or the wrong folder. Nothing is deleted if the upload failed or the server listing doesn't include the files just uploaded. It finishes by checking that the home page and `/team/` load.

- `--dry-run` builds and prints the upload plan without connecting.
- `--no-pull` uploads the current checkout (any branch, including uncommitted edits) instead of pulling `main`.
- `--yes` deletes stale files without asking; `--keep-old` skips the cleanup.
- `UMD_SFTP_USER` and `UMD_SFTP_PASS` skip the prompts. The password goes to `ssh` through a temporary helper that the script deletes on exit; it never appears on the command line.

If WSL can't reach the server while the VPN is on in Windows, add `networkingMode=mirrored` under `[wsl2]` in `%UserProfile%\.wslconfig`, then run `wsl --shutdown` and reopen the terminal.

### Manual steps (PowerShell)

These commands work in PowerShell with Git, Node.js 20 or later, and the Windows OpenSSH SFTP client installed. Clone the repository once, then build the current `main` branch:

```powershell
git clone https://github.com/Electric-Boat-Team/Website.git
cd Website
git switch main
git pull --ff-only origin main
npm run build
cd dist
sftp YOUR_DIRECTORY_ID@sftp.it-prod-webhosting.aws.umd.edu
```

For later updates, start in the existing `Website` folder and run the commands from `git switch main` onward. Replace `YOUR_DIRECTORY_ID` with your UMD directory ID and complete the sign-in prompts. At the `sftp>` prompt, upload the built files:

```text
cd electricboat
put index.html
put styles.css
put script.js
put team.css
-mkdir assets
put -r assets
-mkdir team
put -r team
ls
ls team
exit
```

The leading `-` tells SFTP to continue if a folder already exists. `put -r` uploads each folder with its subfolders (team photos, resumes, and one folder per team member). The SFTP account must have write access to the `electricboat` folder. Verify the result at https://electricboat.it-prod-webhosting.aws.umd.edu/ before asking UMD IT to point the public domain to the static site. Uploading files does not change the domain. These commands replace files with matching names but do not remove old files from the server.
