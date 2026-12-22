import { access, cp, mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { renderContact, renderNotFound, renderPerson, renderSitemap, renderSponsors, renderTeamIndex, teamAssets, validatePeople } from './team-pages.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const source = path.join(root, 'standalone');
const assets = path.join(root, 'public/independent');
const destination = path.join(root, 'dist');
const pages = ['index.html', 'styles.css', 'script.js', 'team.css', 'robots.txt', 'google0806b8ec207722f6.html'];
const images = [
  'logo.png', 'logo-small.png', 'workshop.jpg',
  'workshop-detail.jpg', 'workshop-detail-1200.avif', 'workshop-detail-1440.avif', 'workshop-detail.avif',
  'boat.jpg', 'boat-720.avif', 'boat.avif',
  'motor-mount.jpg', 'motor-mount-800.avif', 'motor-mount.avif',
  'foil.jpg', 'foil-800.avif', 'foil.avif',
  'team-group.jpg', 'team-group.avif',
  'hull-scan.jpg', 'hull-scan.avif',
  'rudder-cad.jpg', 'rudder-cad.avif',
  'team-selfie.jpg', 'team-selfie-800.avif', 'team-selfie.avif',
];
const fonts = ['manrope.woff2', 'barlow-condensed-500.woff2', 'barlow-condensed-600.woff2', 'OFL.txt'];

const { people } = JSON.parse(await readFile(path.join(source, 'team.json'), 'utf8'));
const { sponsors } = JSON.parse(await readFile(path.join(source, 'sponsors.json'), 'utf8'));
validatePeople(people);
const personFiles = teamAssets(people);
const sponsorLogos = sponsors.map(sponsor => path.join('sponsors', sponsor.logo));
const sharedAssets = [...images, ...fonts.map(file => path.join('fonts', file)), ...sponsorLogos];

// Validate inputs before replacing a previously successful build.
const required = [
  ...pages.map(file => path.join(source, file)),
  ...sharedAssets.map(file => path.join(assets, file)),
  ...personFiles.map(([from]) => path.join(assets, from)),
];
const missing = [];
for (const file of required) {
  try {
    await access(file);
  } catch {
    missing.push(path.relative(root, file));
  }
}
if (missing.length) {
  throw new Error(`Independent build is missing required files:\n${missing.join('\n')}\nPlace the supplied photographs and logo in public/independent/.`);
}

await rm(destination, { recursive: true, force: true });
await mkdir(destination, { recursive: true });
for (const file of pages) {
  await cp(path.join(source, file), path.join(destination, file));
}
for (const file of sharedAssets) {
  await cp(path.join(assets, file), path.join(destination, 'assets', file));
}
for (const [from, to] of personFiles) {
  await mkdir(path.dirname(path.join(destination, 'assets', to)), { recursive: true });
  await cp(path.join(assets, from), path.join(destination, 'assets', to));
}
await mkdir(path.join(destination, 'team'), { recursive: true });
await writeFile(path.join(destination, 'team', 'index.html'), renderTeamIndex(people));
for (const person of people) {
  await mkdir(path.join(destination, 'team', person.slug), { recursive: true });
  await writeFile(path.join(destination, 'team', person.slug, 'index.html'), renderPerson(person));
}
await mkdir(path.join(destination, 'sponsors'), { recursive: true });
await writeFile(path.join(destination, 'sponsors', 'index.html'), renderSponsors(sponsors));
await mkdir(path.join(destination, 'contact'), { recursive: true });
await writeFile(path.join(destination, 'contact', 'index.html'), renderContact());
await writeFile(path.join(destination, '404.html'), renderNotFound());
const indexes = (await readdir(destination, { recursive: true }))
  .map(file => file.split(path.sep).join('/'))
  .filter(file => /(^|\/)index\.html$/.test(file));
await writeFile(path.join(destination, 'sitemap.xml'), renderSitemap(indexes));
console.log(`Built team pages for ${people.length} people.`);
console.log('Built independent site in dist/ (no network requests).');
