# Terrapin Works Electric Boat Team website

A static site for the University of Maryland Terrapin Works Electric Boat Team: a home page that follows the UFO hydrofoil conversion for PEP East 2027, plus a team roster with one profile page per member. `npm run build` turns `standalone/` into plain files in `dist/`, with no network requests and no framework.

It is not GitHub Pages, despite the repository's original name. There is no Jekyll build and no `github.io` URL.

## Where it's hosted

| Where | URL | How it updates |
| --- | --- | --- |
| Cloudflare (production) | https://website.vcasado.workers.dev | Automatically on every push to `main` |
| Cloudflare (previews) | Linked from the Cloudflare check on each PR | Automatically on every push to any other branch |
| UMD static hosting | https://electricboat.it-prod-webhosting.aws.umd.edu/ | By hand with `scripts/upload-umd.sh` ([below](#upload-to-umd-static-hosting)) |

Uploading to UMD does not change where `electricboat.umd.edu` points. That is a UMD IT setting.

## Working on the site

Needs Node.js 20 or later. There are no runtime dependencies to install for the build.

```bash
npm run build      # write dist/
npm run preview    # build, then serve dist/ locally
npm test           # node --test
```

```
standalone/
  index.html, styles.css, script.js   home page
  team.css                            team roster and profile pages
  team.json                           team data (see Team pages)
public/independent/                   images the build copies into dist/assets/
  team/, team/gallery/, resumes/      headshots, profile photos, resume PDFs
scripts/
  build-independent.mjs               the build
  team-pages.mjs                      renders /team/ and /team/<slug>/
  upload-umd.sh                       uploads dist/ to UMD hosting
src/worker.js                         Cloudflare fallback: 404 for anything not in dist/
wrangler.toml                         Cloudflare Worker config
test/                                 node:test suites
```

Everything else (`content/`, `campuspress.json`, `public/assets/`, and the other files in `scripts/`) belongs to the old CampusPress workflow. See [Legacy CampusPress files](#legacy-campuspress-files).

## Home page

Edit `standalone/index.html`. Images are referenced as `assets/<filename>`. The build copies only the images named in the `images` list at the top of `scripts/build-independent.mjs`, so add a new photo there as well as to `public/independent/`. The build checks every required file before it replaces `dist/` and names any that are missing.

| File in `public/independent/` | Subject |
| --- | --- |
| `logo.png` | Official team logo |
| `workshop.jpg` | IMG_9444, team around the white boat |
| `workshop-detail.jpg` | IMG_9445, UFO workshop hero |
| `boat.jpg` | Whole UFO on grass, 960 x 723; shown without upscaling |
| `mount.jpg` | Mast socket and adjacent front strut opening with measuring tape |
| `foil-detail.jpg` | Front strut cross-section (not a foil cross-section) |

Photos come from the [team Drive folder](https://drive.google.com/drive/u/0/folders/1_S-kUNB81nEOsZ3k1AI9-FXeU9Zkqt-x); keep those filenames. Other photos at the top level of `public/independent/` are not shipped.

How the page behaves: on desktop, one sticky photo changes as its matching description scrolls through the middle of the screen. Phones and no-JavaScript views show each photo next to or above its own text. JavaScript also adds a slight scroll-linked pan on the hero. Reduced-motion settings turn off the pan and the photo transitions. Manrope and Barlow Condensed load from Google Fonts, with system fonts as a fallback. Everything else is local, and the text reads fine without JavaScript. Search indexing is allowed. The social preview image points to `https://electricboat.umd.edu/assets/workshop-detail.jpg`, which only resolves once that domain serves this site.

Content sources: the Drive document **Systems for UFO hydrofoil conversion - PEP2027**, and [ASNE's PEP page](https://www.navalengineers.org/Education/Promoting-Electric-Propulsion-PEP) for the competition (PEP East, Portsmouth, Virginia, April 13-16, 2027). Recheck those dates before publishing. The page makes no measured performance or race-result claims; cooling, cabling and clearance are still under study. "Join the team" links to the team's interest form, and sponsorship inquiries go to the team email.

## Team pages

The build generates `/team/` and one page per person at `/team/<slug>/` from `standalone/team.json`.

- **Order:** anyone whose role isn't `Member` is a lead. Leads are shown first, with their role as a tag; everyone else follows untagged. Within each group, the order follows the file.
- **Fields:** `slug`, `name`, `role`, `study`, `bio` (a list of paragraphs, trusted HTML, so links are allowed), `links`, and optional `photo`, `resume`, `gallery` and `video`.
- **Files:** headshots go in `public/independent/team/` (4:5 crop, about 800 x 1000). Extra photos go in `public/independent/team/gallery/`, and each gallery entry needs the photo's pixel `width` and `height`. Resume PDFs go in `public/independent/resumes/`.
- Someone without a photo shows their initials. The build fails if a file named in `team.json` is missing.

Clicking a headshot animates it into the person's page in Chrome, Edge and Safari. Other browsers, and reduced-motion settings, just load the page. Resumes are embedded on desktop, with Open and Download buttons on every screen size.

## Deploy to Cloudflare

Cloudflare Workers Builds is connected to this repository. The build command is `npm run build` from the repository root.

- `main` runs `npx wrangler deploy` (production).
- Every other branch runs `npx wrangler preview`. The preview link appears in the Cloudflare check on the PR.

Previews need the empty `[previews]` block in `wrangler.toml` and `wrangler` 4.135.0 or later (pinned in `package.json`).

## Upload to UMD static hosting

You need a UMD directory account in the `webhosting-static-electricboat` SIMS group; ask the site administrator to add you. Off campus, connect to the UMD VPN first.

### With the script (Linux or WSL)

One-time setup on Ubuntu or WSL Ubuntu 22.04+ (which already has OpenSSH 8.4 or later):

```bash
sudo apt install git openssh-client
curl -o- https://raw.githubusercontent.com/nvm-sh/nvm/v0.40.3/install.sh | bash
source ~/.bashrc
nvm install 22
git clone https://github.com/Electric-Boat-Team/Website.git
```

In WSL, clone into your Linux home folder (`~`). It also works under `/mnt/c`, but builds are slower there. Node installed on Windows isn't visible inside WSL.

Each time you publish:

```bash
cd Website
scripts/upload-umd.sh
```

What it does:

1. Pulls the latest `main` and builds `dist/`. It stops if you're on another branch or have uncommitted changes.
2. Prints the upload plan, then asks for your directory ID and password. If the password is wrong, it says so and lets you retype it. If UMD asks for Duo or another code, that prompt appears for you to answer.
3. Signs in once and uploads everything to the `electricboat` folder, stopping at the first failed upload.
4. Makes the server folder match the build. Every file and folder on the server that isn't in `dist/` is listed and, after you confirm, deleted, including hidden files (names starting with `.`). If the list is longer than the site itself, you have to type the folder name to confirm. Nothing is deleted if the upload failed, or if the server listing doesn't show the files that were just uploaded.
5. Checks that the home page and `/team/` load.

| Option | Effect |
| --- | --- |
| `--dry-run` | Build and print the upload plan without connecting |
| `--no-pull` | Upload the current checkout (any branch, including uncommitted edits) |
| `--yes` | Delete stale files without asking |
| `--keep-old` | Upload, but don't delete anything |

`UMD_SFTP_USER` and `UMD_SFTP_PASS` skip the prompts. The password reaches `ssh` through a temporary helper file that is deleted on exit, and it never appears on a command line.

If WSL can't reach the server while the VPN is on in Windows, add `networkingMode=mirrored` under `[wsl2]` in `%UserProfile%\.wslconfig`, run `wsl --shutdown`, and reopen the terminal.

### By hand (PowerShell or any SFTP client)

With Git, Node.js 20+, and the Windows OpenSSH client:

```powershell
git clone https://github.com/Electric-Boat-Team/Website.git   # once
cd Website
git switch main
git pull --ff-only origin main
npm run build
cd dist
sftp YOUR_DIRECTORY_ID@sftp.it-prod-webhosting.aws.umd.edu
```

Complete the sign-in prompts, then at `sftp>`:

```text
cd electricboat
put index.html
put styles.css
put script.js
put team.css
put -r assets
put -r team
ls
exit
```

`put -r` uploads a folder with everything in it, and creates it if it's missing. Files with matching names are replaced. Unlike the script, this doesn't remove old files; delete those with `rm` at the `sftp>` prompt.

## Legacy CampusPress files

The site used to be pushed into the UMD CampusPress (WordPress) theme. That code is kept for reference, but nothing in the current build or deploy uses it, and its GitHub Actions workflows have been removed.

- `content/*.html`: page fragments in Gutenberg block markup.
- `campuspress.json`: the CampusPress URL and page title overrides.
- `scripts/build-site.mjs` and `scripts/pages.mjs`: built a preview inside the published CampusPress theme.
- `scripts/deploy-campuspress.mjs` (`npm run deploy:wp`, `deploy:wp:dry`): created or updated drafts through the WordPress REST API.
- `scripts/upload-team-photos.mjs` and `public/assets/`: uploaded photos to the CampusPress media library.
- `test/content-navigation.test.mjs` and `test/draft-sync.test.mjs`: tests for the above. They still run with `npm test`.

`docs/team-research.md` has background research on the team.
