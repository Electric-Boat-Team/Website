// Renders the team list and per-person pages from standalone/team.json.
// Output paths are relative so the site works from any host root, except the 404 page.

const esc = value => String(value)
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;');

const arrow = '<svg aria-hidden="true" viewBox="0 0 16 16"><path d="M4 12 12 4M4 4h8v8"/></svg>';
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
// Link previews need absolute image URLs; the home page uses the same host.
const SITE = 'https://electricboat.umd.edu/';
const EMAIL = 'electricboatteam@gmail.com';
// The home page links to the same form.
const JOIN_FORM = 'https://forms.gle/Yx1wMFcBzP2RPE766';
const teamPhoto = { url: `${SITE}assets/workshop.jpg`, width: 1800, height: 1350, alt: 'Team members working through the UFO conversion with its foil components on the deck.' };

export function initials(name) {
  return name
    .replace(/[“”"][^“”"]*[“”"]/g, ' ')
    .split(/\s+/)
    .filter(Boolean)
    .map(part => part[0].toUpperCase())
    .filter((_, i, all) => i === 0 || i === all.length - 1)
    .join('');
}

// Plain-text version of a name, without nickname quotes, for alt text and file names.
const plainName = name => name.replace(/\s*[“”"][^“”"]*[“”"]\s*/g, ' ').trim();

export function validatePeople(people) {
  const seen = new Set();
  for (const person of people) {
    if (!SLUG.test(person.slug ?? '')) throw new Error(`Invalid team slug: ${person.slug}`);
    if (seen.has(person.slug)) throw new Error(`Duplicate team slug: ${person.slug}`);
    seen.add(person.slug);
    for (const key of ['name', 'role']) {
      if (!person[key]) throw new Error(`${person.slug} is missing ${key}`);
    }
    if (!Array.isArray(person.bio) || !person.bio.length) throw new Error(`${person.slug} is missing bio`);
    for (const g of person.gallery ?? []) {
      if (!(g.width > 0 && g.height > 0)) throw new Error(`${person.slug} gallery ${g.file} needs width and height`);
    }
  }
}

export function validateSponsors(sponsors) {
  for (const [i, sponsor] of sponsors.entries()) {
    const has = key => typeof sponsor?.[key] === 'string' && sponsor[key].trim();
    const label = has('name') || has('url') || has('logo') || `number ${i + 1}`;
    for (const key of ['name', 'logo']) {
      if (!has(key)) throw new Error(`Sponsor ${label} is missing ${key}`);
    }
    if (!has('url') || !/^https:\/\//.test(sponsor.url) || !URL.canParse(sponsor.url)) throw new Error(`Sponsor ${label} needs an https:// url`);
  }
}

// Files each person needs: [source relative to public/independent, output relative to dist/assets].
export function teamAssets(people) {
  const files = [];
  const add = file => files.push([file, file]);
  for (const p of people) {
    if (p.photo) add(`team/${p.photo}`);
    if (p.photoAvif) add(`team/${p.photoAvif}`);
    if (p.thumbnail) add(`team/${p.thumbnail}`);
    if (p.resume) add(`resumes/${p.resume}`);
    for (const g of p.gallery ?? []) {
      add(`team/gallery/${g.file}`);
      if (g.avif) add(`team/gallery/${g.avif}`);
    }
  }
  return files;
}

function photo(folder, file, avif, attributes) {
  const img = `<img src="${folder}${esc(file)}" ${attributes}>`;
  return avif ? `<picture><source type="image/avif" srcset="${folder}${esc(avif)}">${img}</picture>` : img;
}

// The roster link already names the person, so its portrait is decorative.
function portrait(person, root, { eager = false, roster = false } = {}) {
  const name = `view-transition-name: person-${person.slug}`;
  const label = esc(plainName(person.name));
  if (person.photo) {
    const avif = roster ? person.thumbnail ?? person.photoAvif : person.photoAvif;
    return photo(`${root}assets/team/`, person.photo, avif,
      `class="portrait" width="800" height="1000" ${eager ? 'fetchpriority="high"' : 'loading="lazy"'} alt="${roster ? '' : label}" style="${name}"`);
  }
  const a11y = roster ? 'aria-hidden="true"' : `role="img" aria-label="${label}"`;
  return `<div class="portrait portrait-empty" ${a11y} style="${name}"><span aria-hidden="true">${esc(initials(person.name))}</span></div>`;
}

const teamOrg = { '@type': 'Organization', name: 'Terrapin Works Electric Boat Team', url: SITE };
const personData = person => ({
  '@type': 'Person',
  name: plainName(person.name),
  url: `${SITE}team/${person.slug}/`,
  ...(isLead(person) ? { jobTitle: person.role } : {}),
  ...(person.photo ? { image: `${SITE}assets/team/${person.photo}` } : {}),
  affiliation: { '@type': 'CollegeOrUniversity', name: 'University of Maryland' },
  ...(person.links?.length ? { sameAs: person.links.map(link => link.url) } : {})
});
// Escape "<" so bio data can never close the script element.
const jsonLd = data => `<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', ...data }).replace(/</g, '\\u003c')}</script>`;

// JSON-LD that tells search engines who a profile page is about.
export const personSchema = person => jsonLd({ ...personData(person), memberOf: teamOrg });

// JSON-LD for the roster: the team, with everyone on it as a member.
export const teamSchema = people => jsonLd({ ...teamOrg, member: people.map(personData) });

// current: 'team' on the roster, 'person' on a profile, 'sponsors' or 'contact' on those pages.
function head({ title, description, root, current, type = 'website', image = teamPhoto, canonical, extra = '' }) {
  const team = { team: 'page', person: 'true' }[current] ?? 'false';
  const sponsors = current === 'sponsors' ? 'page' : 'false';
  const contact = current === 'contact' ? 'page' : 'false';
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="theme-color" content="#f5f7f6">
  <title>${esc(title)}</title>
  <meta name="description" content="${esc(description)}">${canonical ? `
  <link rel="canonical" href="${esc(canonical)}">` : ''}${extra ? `
  ${extra}` : ''}
  <meta property="og:type" content="${type}">
  <meta property="og:title" content="${esc(title)}">
  <meta property="og:description" content="${esc(description)}">
  <meta property="og:image" content="${esc(image.url)}">
${image.width ? `  <meta property="og:image:width" content="${image.width}">
  <meta property="og:image:height" content="${image.height}">
` : ''}  <meta property="og:image:alt" content="${esc(image.alt)}">
  <meta name="twitter:card" content="${image === teamPhoto ? 'summary_large_image' : 'summary'}">
  <meta name="twitter:title" content="${esc(title)}">
  <meta name="twitter:description" content="${esc(description)}">
  <meta name="twitter:image" content="${esc(image.url)}">
  <link rel="icon" href="${root}assets/logo-small.png" type="image/png">
  <link rel="preload" href="${root}assets/fonts/manrope.woff2" as="font" type="font/woff2" crossorigin>
  <link rel="preload" href="${root}assets/fonts/barlow-condensed-600.woff2" as="font" type="font/woff2" crossorigin>
  <link rel="stylesheet" href="${root}styles.css">
  <link rel="stylesheet" href="${root}team.css">
</head>
<body class="team-page">
  <a class="skip-link" href="#main">Skip to content</a>
  <header class="site-header">
    <a class="brand" href="${root}" aria-label="Electric Boat Team home"><img src="${root}assets/logo-small.png" width="176" height="176" alt="Electric Boat Team logo"><span>Electric Boat Team<small>University of Maryland</small></span></a>
    <nav class="header-nav" aria-label="Main"><a class="header-contact" href="${root}team/" aria-current="${team}">Team</a><a class="header-contact" href="${root}sponsors/" aria-current="${sponsors}">Sponsors</a><a class="header-contact" href="${root}contact/" aria-current="${contact}">Contact</a><a class="header-contact header-join" href="${JOIN_FORM}">Join</a></nav>
  </header>`;
}

// Same footer as standalone/index.html.
const foot = (root, current) => `
  <footer class="site-footer">
    <ul class="social-links">
      <li><a href="https://github.com/Electric-Boat-Team" aria-label="GitHub" target="_blank" rel="noopener"><svg aria-hidden="true" viewBox="0 0 24 24"><path d="M9 19c-5 1.5-5-2.5-7-3m14 6v-3.87a3.37 3.37 0 0 0-.94-2.61c3.14-.35 6.44-1.54 6.44-7A5.44 5.44 0 0 0 20 4.77 5.07 5.07 0 0 0 19.91 1S18.73.65 16 2.48a13.38 13.38 0 0 0-7 0C6.27.65 5.09 1 5.09 1A5.07 5.07 0 0 0 5 4.77a5.44 5.44 0 0 0-1.5 3.78c0 5.42 3.3 6.61 6.44 7A3.37 3.37 0 0 0 9 18.13V22"/></svg></a></li>
      <li><a href="https://www.instagram.com/twelectricboat/" aria-label="Instagram" target="_blank" rel="noopener"><svg aria-hidden="true" viewBox="0 0 24 24"><rect x="2" y="2" width="20" height="20" rx="5"/><path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37zM17.5 6.5h.01"/></svg></a></li>
      <li><a href="https://www.linkedin.com/company/tw-electric-boat/" aria-label="LinkedIn" target="_blank" rel="noopener"><svg aria-hidden="true" viewBox="0 0 24 24"><path d="M16 8a6 6 0 0 1 6 6v7h-4v-7a2 2 0 0 0-4 0v7h-4v-7a6 6 0 0 1 6-6zM2 9h4v12H2z"/><circle cx="4" cy="4" r="2"/></svg></a></li>
      <li><a href="${root}contact/" aria-label="Contact"${current === 'contact' ? ' aria-current="page"' : ''}><svg aria-hidden="true" viewBox="0 0 24 24"><path d="M4 4h16a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z"/><path d="m22 6-10 7L2 6"/></svg></a></li>
    </ul>
    <p>Terrapin Works, University of Maryland</p>
  </footer>
</body>
</html>
`;

// "Member" is the default role: it gets no tag and sorts after the leads.
export const isLead = person => person.role !== 'Member';

export function renderTeamIndex(people) {
  const root = '../';
  const first = people.find(isLead) ?? people[0];
  const card = person => `
        <li class="person-card" id="${person.slug}">
          <a href="${person.slug}/">
            <span class="portrait-frame">${portrait(person, root, { roster: true, eager: person === first })}</span>
            <span class="person-meta">${isLead(person) ? `<span class="person-role">${esc(person.role)}</span>` : ''}<span class="person-name">${esc(person.name)}</span>${person.study ? `<span class="person-study">${esc(person.study)}</span>` : ''}</span>
          </a>
        </li>`;
  const tier = (label, kind, group) => group.length ? `
    <section class="section-shell team-roster team-roster-${kind}" aria-labelledby="${kind}-heading">
      <h2 class="visually-hidden" id="${kind}-heading">${label}</h2>
      <ul class="person-grid">${group.map(card).join('')}
      </ul>
    </section>` : '';
  return `${head({ title: 'Team | Electric Boat Team', description: 'Meet the students and advisor behind the University of Maryland Terrapin Works Electric Boat Team.', root, current: 'team', canonical: `${SITE}team/`, extra: teamSchema(people) })}
  <main id="main" tabindex="-1">
    <h1 class="visually-hidden">Team</h1>${tier('Leadership', 'leads', people.filter(isLead))}${tier('Members', 'members', people.filter(p => !isLead(p)))}
  </main>${foot(root)}`;
}

export function renderPerson(person) {
  const root = '../../';
  const plain = plainName(person.name);
  const resumeUrl = person.resume ? `${root}assets/resumes/${esc(person.resume)}` : '';
  // Phones hide the resume section and use this button beside the other links instead.
  const links = (person.links ?? []).map(link => `<a class="button button-secondary" href="${esc(link.url)}" target="_blank" rel="noopener">${esc(link.label)} ${arrow}</a>`).join('')
    + (person.resume ? `<a class="button button-secondary resume-link" href="${resumeUrl}" target="_blank" rel="noopener">Resume ${arrow}</a>` : '');
  const resume = person.resume ? `
    <section class="resume section-shell" aria-labelledby="resume-heading">
      <div class="resume-head">
        <h2 id="resume-heading">Resume</h2>
        <div class="resume-actions">
          <a class="button button-secondary" href="${resumeUrl}" target="_blank" rel="noopener">Open ${arrow}</a>
          <a class="button" href="${resumeUrl}" download="${esc(plain.replace(/\s+/g, '-'))}-Resume.pdf">Download PDF <svg aria-hidden="true" viewBox="0 0 16 16"><path d="M8 2v9M4 7l4 4 4-4M3 14h10"/></svg></a>
        </div>
      </div>
      <iframe class="resume-frame" src="${resumeUrl}#view=FitH&amp;navpanes=0" title="${esc(plain)} resume" loading="lazy"></iframe>
    </section>` : '';
  const player = person.video && `<iframe src="https://www.youtube-nocookie.com/embed/${esc(person.video.youtubeId)}" title="${esc(person.video.title)}" loading="lazy" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" referrerpolicy="strict-origin-when-cross-origin" allowfullscreen></iframe>`;
  const video = player ? `
    <section class="person-video section-shell" aria-label="Video">
      <div class="video-frame">
        <template>${player}</template>
        <noscript>${player}</noscript>
      </div>
      <script>
        // Native lazy loading can fetch the entire player several screens ahead.
        const video = document.querySelector('.video-frame template');
        const showPlayer = () => video.replaceWith(video.content);
        if ('IntersectionObserver' in window) {
          new IntersectionObserver(([entry], observer) => {
            if (!entry.isIntersecting) return;
            observer.disconnect();
            showPlayer();
          }, { rootMargin: '600px 0px' }).observe(video.parentElement);
        } else showPlayer();
      </script>
    </section>` : '';
  const gallery = person.gallery?.length ? `
    <section class="person-gallery section-shell" aria-label="Photos">
      ${person.gallery.map(g => `<figure>${photo(`${root}assets/team/gallery/`, g.file, g.avif,
        `width="${esc(g.width)}" height="${esc(g.height)}" loading="lazy" alt="${esc(g.alt)}"`)}</figure>`).join('\n      ')}
    </section>` : '';
  return `${head({ title: `${plain} | Electric Boat Team`, description: `${plain}${isLead(person) ? `, ${person.role}` : ''}, Terrapin Works Electric Boat Team at the University of Maryland.`, root, current: 'person', type: 'profile', canonical: `${SITE}team/${person.slug}/`, extra: personSchema(person),
    image: person.photo ? { url: `${SITE}assets/team/${person.photo}`, alt: `Headshot of ${plain}` } : undefined })}
  <main id="main" tabindex="-1">
    <article class="person section-shell" aria-labelledby="person-name">
      <a class="back-link" href="../#${person.slug}">&larr; All team members</a>
      <div class="person-layout">
        <div class="person-photo">${portrait(person, root, { eager: true })}</div>
        <div class="person-body">
          ${isLead(person) ? `<p class="person-role">${esc(person.role)}</p>` : ''}
          <h1 id="person-name">${esc(person.name)}</h1>
          ${person.study ? `<p class="person-study">${esc(person.study)}</p>` : ''}
          <div class="person-bio">${person.bio.map(p => `<p>${p}</p>`).join('')}</div>
          ${links ? `<div class="person-links">${links}</div>` : ''}
        </div>
      </div>
    </article>${resume}${video}${gallery}
  </main>${foot(root)}`;
}

export function renderContact() {
  const root = '../';
  return `${head({ title: 'Contact | Electric Boat Team', description: 'Email the University of Maryland Terrapin Works Electric Boat Team about sponsorship, joining, or the UFO conversion.', root, current: 'contact', canonical: `${SITE}contact/` })}
  <main id="main" tabindex="-1">
    <section class="contact section-shell">
      <p>The best way to reach us is email.</p>
      <h1><a class="contact-email" href="mailto:${EMAIL}">${EMAIL.replace('@', '<wbr>@')}</a></h1>
      <dl class="contact-topics">
        <div><dt>Join</dt><dd><a href="${JOIN_FORM}">Fill in the interest form</a>.</dd></div>
        <div><dt>Sponsor</dt><dd>Email us with “Sponsorship” in the subject.</dd></div>
        <div><dt>Press</dt><dd>Email us with “Press” in the subject.</dd></div>
      </dl>
    </section>
  </main>${foot(root, 'contact')}`;
}

export function renderSponsors(sponsors) {
  const root = '../';
  const logo = (sponsor, alt) => `<img src="${root}assets/sponsors/${esc(sponsor.logo)}" alt="${alt}"${sponsor.square ? ' class="square"' : ''}>`;
  // The strip repeats its logos in a second list, hidden from screen readers, so the scroll loops without a gap.
  const stripItem = (sponsor, repeat) => `<li>${logo(sponsor, repeat ? '' : esc(sponsor.name))}</li>`;
  const card = sponsor => `
        <li><a class="sponsor-card" href="${esc(sponsor.url)}" target="_blank" rel="noopener">
          <span class="sponsor-card-logo">${logo(sponsor, '')}</span>
          <span class="sponsor-card-name">${esc(sponsor.name)}<span class="visually-hidden"> (opens in a new tab)</span>${arrow}</span>
          <span class="sponsor-card-about">${esc(sponsor.about)}</span>
        </a></li>`;
  return `${head({ title: 'Sponsors | Electric Boat Team', description: 'The organizations that fund and equip the University of Maryland Terrapin Works Electric Boat Team.', root, current: 'sponsors', canonical: `${SITE}sponsors/` })}
  <main id="main" tabindex="-1">
    <section class="sponsors section-shell" aria-labelledby="sponsors-heading">
      <h1 id="sponsors-heading">Our sponsors.</h1>
      <div class="logo-strip">
        <div class="logo-track">
          <ul>${sponsors.map(sponsor => stripItem(sponsor, false)).join('')}</ul>
          <ul aria-hidden="true">${sponsors.map(sponsor => stripItem(sponsor, true)).join('')}</ul>
        </div>
      </div>
      <ul class="sponsor-cards">${sponsors.filter(sponsor => sponsor.about).map(card).join('')}
      </ul>
    </section>
  </main>${foot(root)}`;
}

// Served for any missing URL, at any depth, so every path is absolute.
export function renderNotFound() {
  const root = '/';
  return `${head({ title: 'Page not found | Electric Boat Team', description: 'This page does not exist on the Electric Boat Team website.', root })}
  <main id="main" tabindex="-1">
    <section class="contact section-shell">
      <h1>Page not found.</h1>
      <p class="not-found-text">That page doesn&rsquo;t exist or has moved.</p>
    </section>
  </main>${foot(root)}`;
}

// Lists every page for search engines. paths are index.html files relative to dist/.
export function renderSitemap(paths) {
  const urls = paths.map(file => SITE + file.replace(/index\.html$/, '')).sort();
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map(url => `  <url><loc>${esc(url)}</loc></url>`).join('\n')}
</urlset>
`;
}
