# Terrapin Works Electric Boat Team website

The website of the University of Maryland Terrapin Works Electric Boat Team. It has a home page about the team's UFO hydrofoil conversion for PEP East 2027, a roster with one page per member, and a sponsors page. `npm run build` turns `standalone/` into plain HTML, CSS and images in `dist/`. There is no framework, and the build makes no network requests.

The repository was once a GitHub Pages site, but nothing here uses GitHub Pages or Jekyll now.

## Where it's hosted

| Where | URL | How it updates |
| --- | --- | --- |
| UMD static hosting | https://electricboat.umd.edu/ (also https://electricboat.it-prod-webhosting.aws.umd.edu/) | By hand with `scripts/upload-umd.sh` |
| Cloudflare | https://website.vcasado.workers.dev/ | Automatically on every push to `main` |
| Cloudflare previews | Linked from the "Workers Builds: website" check on each commit | Automatically on every push to any other branch |

`electricboat.umd.edu` points at the UMD static hosting, so an upload there changes the public site. Pushing to `main` updates only the Cloudflare copy.

## Working on the site

You need Node.js 20 or later.

```bash
npm install        # only needed for wrangler; the build has no dependencies
npm run build      # write dist/
npm run preview    # build, then serve dist/ at http://localhost:3000
npm test           # run every test in test/
```

```
standalone/
  index.html, styles.css, script.js   home page
  robots.txt                          points search engines to the sitemap.xml the build writes
  team.css                            roster and profile pages
  team.json                           team data
  sponsors.json                       sponsor list
public/independent/                   home page images (SOURCES.md says where each came from)
  team/, team/gallery/                headshots and extra profile photos
  resumes/                            resume PDFs
scripts/
  build-independent.mjs               the build
  team-pages.mjs                      renders /team/, /team/<slug>/, /sponsors/ and /contact/
  upload-umd.sh                       uploads dist/ to UMD static hosting
src/worker.js                         serves dist/404.html on Cloudflare for anything not in dist/
wrangler.toml                         Cloudflare Worker config
test/                                 node:test suites
```

Everything else belongs to the old CampusPress site. See [Legacy CampusPress files](#legacy-campuspress-files).

## Home page

Edit `standalone/index.html`. It refers to images as `assets/<filename>`. The build copies only the images in the `images` list near the top of `scripts/build-independent.mjs`, so a new photo goes in that list and in `public/independent/`. The build checks for every file it needs before it replaces `dist/`, and lists any that are missing.

| File in `public/independent/` | Shows |
| --- | --- |
| `logo.png` | Team logo |
| `workshop.jpg` | The team around the UFO in the workshop (link preview for team pages) |
| `workshop-detail.jpg` | The team leaning over the UFO (hero image and social preview) |
| `boat.jpg` | The whole UFO on grass, 960 x 723 ("Hull") |
| `motor-mount.jpg` | Two motors on one bracket ("Drive") |
| `foil.jpg` | Two UFO foils on a shop table ("Foils") |
| `team-group.jpg`, `hull-scan.jpg`, `rudder-cad.jpg` | The Founded, Measured and Designing steps of the roadmap |
| `team-selfie.jpg` | The team in the shop ("Join the team") |

Browsers that support AVIF use smaller copies of these photos. When replacing a photo, update its AVIF files in the same folder and keep the JPEG for older browsers and link previews. The header and favicon use `logo-small.png`. Originals are in the [team Drive folder](https://drive.google.com/drive/u/0/folders/1_S-kUNB81nEOsZ3k1AI9-FXeU9Zkqt-x).

The competition details (PEP East, Portsmouth, Virginia, April 13-16, 2027) come from [ASNE's PEP page](https://www.navalengineers.org/Education/Promoting-Electric-Propulsion-PEP). The page makes no performance or race-result claims, because the boat isn't finished. `script.js` counts the days to April 13, 2027 for the roadmap, shows "Race week" during the race, and leaves "PEP East 2027" afterwards. From April 13 it also makes Racing the current step, and after the race it marks every step done. Before then, when a roadmap step finishes, move its `done` or `now` class in `standalone/index.html`, and give the step a photo. A step without a photo shows a dashed box. The three papers are placeholders marked "Coming soon".

The site serves the Latin versions of Manrope and Barlow Condensed from Google Fonts. The files and their license are in `public/independent/fonts/`. The advisor's page embeds a YouTube video.

## Footer

Every page ends with round links to the team's GitHub, Instagram and LinkedIn, plus an envelope that opens the contact page. The links are written out twice, in `standalone/index.html` and in `foot` in `scripts/team-pages.mjs`, so change both.

## Team pages

The build writes `/team/` and one page per person at `/team/<slug>/` from `standalone/team.json`.

Each person has `slug`, `name`, `role` and `bio`, and can have `study`, `links`, `photo`, `resume`, `gallery` and `video`.

- `bio` is a list of paragraphs. They are inserted as HTML, so links work.
- `links` is a list of `{ "label", "url" }` buttons.
- `photo` is a file in `public/independent/team/`, cropped 4:5 (about 800 x 1000). Without one, the page shows the person's initials.
- `resume` is a PDF in `public/independent/resumes/`.
- `gallery` is a list of `{ "file", "width", "height", "alt" }`, with files in `public/independent/team/gallery/`. The width and height in pixels are required.
- `photoAvif` on a person and `avif` on a gallery entry are optional AVIF copies in the same folder as the original. A person can also have a smaller AVIF `thumbnail` for the roster. When changing a photo, replace its copies or remove those fields.
- `video` is `{ "youtubeId", "title" }`.

Anyone whose `role` isn't `Member` is listed first, with the role shown. Everyone else follows. Within each group, people appear in file order. The build stops if a slug is invalid or repeated, or if a file named in `team.json` is missing.

## Sponsors page

The build writes `/sponsors/` from `standalone/sponsors.json`, in file order. Every sponsor's logo scrolls across the top of the page. Each sponsor has:

- `name` and `url`.
- `logo`, a file in `public/independent/sponsors/`. Use a version made for light backgrounds.
- `square` (optional): `true` for a round or square mark, which is drawn taller so it matches the wide wordmarks.
- `about` (optional): a few sentences about the company. Sponsors with `about` also get a card below the strip that links to their site.

## Deploy to Cloudflare

Cloudflare Workers Builds is connected to this repository in the Cloudflare dashboard. A push to `main` deploys to https://website.vcasado.workers.dev/. A push to any other branch builds a preview. Both report back as the "Workers Builds: website" check on the commit, with a link to the build.

## Upload to UMD static hosting

You need a UMD directory account in the `webhosting-static-electricboat` group. Ask the site administrator to add you. Off campus, connect to the UMD VPN first.

### With the script (Linux or WSL)

One-time setup on Ubuntu 22.04 or later, including WSL:

```bash
sudo apt install git openssh-client
curl -o- https://raw.githubusercontent.com/nvm-sh/nvm/v0.40.3/install.sh | bash
source ~/.bashrc
nvm install 22
git clone https://github.com/Electric-Boat-Team/Website.git
```

In WSL, clone into your Linux home folder (`~`) and install Node inside WSL. A Windows install of Node isn't visible there.

Each time you publish:

```bash
cd Website
scripts/upload-umd.sh
```

The script:

1. Pulls the latest `main` from GitHub and builds `dist/`. It stops if you're on another branch or have uncommitted changes.
2. Prints the upload plan and asks for your directory ID and password (unless already saved in `~/.config/umd-sftp`, or set in the environment when no saved file exists). If the password is wrong, it lets you retype it. Once sign-in succeeds, any directory ID or password you typed is saved to `~/.config/umd-sftp` so later runs don't ask again. Duo and other prompts are passed through for you to answer.
3. Signs in once and uploads `dist/` to the `electricboat` folder. It stops at the first failed upload.
4. Lists every file and folder on the server that isn't in `dist/`, hidden files included, and deletes them after you confirm. If that list is longer than the site, you have to type the folder name to confirm. It deletes nothing if the upload failed or if the server listing is missing files that were just uploaded.
5. Checks that the home page, `/team/`, `/sponsors/` and `/contact/` return 200.

| Option | Effect |
| --- | --- |
| `--dry-run` | Build and print the upload plan without connecting |
| `--no-pull` | Upload the current checkout as it is, on any branch, uncommitted changes included |
| `--keep-old` | Upload, but delete nothing |
| `--yes` | Delete stale files without asking |
| `--help` | Print these options |

Once you sign in with a directory ID or password you typed (including one retyped after a wrong password), the script saves them in plaintext in `~/.config/umd-sftp` (`chmod 600`, readable only by you) so future runs don't ask again. Delete `~/.config/umd-sftp` to forget the saved login. When `~/.config/umd-sftp` doesn't exist, setting `UMD_SFTP_USER` and `UMD_SFTP_PASS` skips the sign-in prompts without writing that file unless you retype them, and the password never appears on a command line.

Duo still asks for approval if your account requires it.

If WSL can't reach the server while the VPN is on in Windows, add `networkingMode=mirrored` under `[wsl2]` in `%UserProfile%\.wslconfig`, run `wsl --shutdown`, and open the terminal again.

### By hand (PowerShell or any SFTP client)

With Git, Node.js 20 or later, and the OpenSSH client that ships with Windows:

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
put robots.txt
put sitemap.xml
put -r assets
put -r team
put -r sponsors
put -r contact
exit
```

`put -r` uploads a folder and everything in it. Files with the same name are replaced. Old files stay on the server, so remove those with `rm <file>` at the `sftp>` prompt.

## Legacy CampusPress files

The site used to be published into UMD's CampusPress (WordPress) theme. Its scripts are gone, and nothing in the current build or deploy uses these files.

- `content/*.html` holds the old pages, and `campuspress.json` holds the CampusPress URL and page titles.
- `public/assets/` holds the photos that were uploaded to the CampusPress media library.

`docs/team-research.md` has background research on the team.
