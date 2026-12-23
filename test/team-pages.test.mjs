import assert from "node:assert/strict";
import { access, readFile } from "node:fs/promises";
import { test } from "node:test";
import { initials, renderContact, renderNotFound, renderPerson, renderSponsors, renderTeamIndex, teamAssets, validatePeople, validateSponsors } from "../scripts/team-pages.mjs";

const { people } = JSON.parse(await readFile(new URL("../standalone/team.json", import.meta.url), "utf8"));
const { sponsors } = JSON.parse(await readFile(new URL("../standalone/sponsors.json", import.meta.url), "utf8"));

test("team.json is valid and every referenced file exists", async () => {
  validatePeople(people);
  for (const [from] of teamAssets(people)) {
    await access(new URL(`../public/independent/${from}`, import.meta.url));
  }
});

test("team index links every person, and person photos share a transition name", () => {
  const index = renderTeamIndex(people);
  for (const person of people) {
    assert.ok(index.includes(`href="${person.slug}/"`), `${person.slug} missing from index`);
    const page = renderPerson(person);
    const name = `view-transition-name: person-${person.slug}`;
    assert.ok(index.includes(name) && page.includes(name), `${person.slug} transition name mismatch`);
    if (person.resume) assert.ok(page.includes(`assets/resumes/${person.resume}`));
  }
});

test("names are escaped and nickname quotes are skipped in initials", () => {
  assert.equal(initials("Emerson “EJ” Mohan"), "EM");
  const page = renderPerson({ slug: "x", name: "<b>X</b>", role: "Member", bio: ["Hi"] });
  assert.ok(!page.includes("<b>X</b>"));
});

test("leads come first with role tags; members are untagged", () => {
  const index = renderTeamIndex(people);
  const leads = index.slice(0, index.indexOf('id="members-heading"'));
  for (const person of people) {
    const lead = person.role !== "Member";
    assert.equal(leads.includes(`href="${person.slug}/"`), lead, `${person.slug} in wrong tier`);
    assert.equal(renderPerson(person).includes('class="person-role"'), lead, `${person.slug} role tag`);
  }
  assert.ok(!index.includes(">Member<"));
});

test("roster portraits are decorative; profile portraits are named", () => {
  const index = renderTeamIndex(people);
  assert.ok(!index.includes('role="img"'));
  assert.doesNotMatch(index, /class="portrait"[^>]*alt="[^"]+"/);
  for (const person of people) {
    assert.match(renderPerson(person), person.photo ? /class="portrait"[^>]*alt="[^"]+"/ : /portrait-empty" role="img" aria-label="[^"]+"/);
  }
});

test("link previews show the person's headshot, or the team photo without one", () => {
  for (const person of people) {
    const image = person.photo ? `assets/team/${person.photo}` : "assets/workshop.jpg";
    assert.ok(renderPerson(person).includes(`<meta property="og:image" content="https://electricboat.umd.edu/${image}">`), person.slug);
  }
  assert.ok(renderTeamIndex(people).includes('content="https://electricboat.umd.edu/assets/workshop.jpg"'));
});

test("the contact page shows the email address and marks Contact as current", () => {
  const page = renderContact();
  assert.ok(page.includes(">electricboatteam<wbr>@gmail.com</a>"));
  assert.ok(page.includes("The best way to reach us is email."));
  assert.match(page, /href="\.\.\/contact\/" aria-current="page">Contact/);
  assert.ok(!renderTeamIndex(people).includes("mailto:"), "nav Contact should link to the contact page");
});

test("the sponsors page shows every sponsor's logo in an unlinked strip, cards the major sponsors and marks Sponsors as current", () => {
  validateSponsors(sponsors);
  const page = renderSponsors(sponsors);
  for (const sponsor of sponsors) {
    assert.ok(page.includes(`<li><img src="../assets/sponsors/${sponsor.logo}" alt="${sponsor.name}"`), `${sponsor.name} logo missing`);
  }
  const strip = page.match(/<div class="logo-track">(.*?)<\/div>/s)[1];
  assert.ok(!strip.includes("<a "), "the strip logos are not links");
  const hidden = strip.match(/<ul aria-hidden="true">(.*?)<\/ul>/)[1];
  assert.equal(hidden.match(/alt=""/g).length, sponsors.length, "the repeated logos have empty alt text");
  const cards = [...page.matchAll(/class="sponsor-card-name">([^<]+)/g)].map(match => match[1]);
  assert.deepEqual(cards, sponsors.filter(sponsor => sponsor.about).map(sponsor => sponsor.name));
  assert.match(page, /href="\.\.\/sponsors\/" aria-current="page">Sponsors/);
  assert.match(renderTeamIndex(people), /href="\.\.\/sponsors\/" aria-current="false">Sponsors/);
  assert.ok(!renderSponsors([{ name: "<b>X</b>", url: "https://x.test/", logo: "x.svg", about: "Y" }]).includes("<b>X</b>"));
});

test("the 404 page uses absolute links, since it can be served at any depth", () => {
  const page = renderNotFound();
  assert.doesNotMatch(page, /(href|src)="\.\.?\//);
  assert.ok(page.includes('href="/team/"'), "header menu links to the team page");
});

test("gallery images carry dimensions", () => {
  for (const person of people.filter(p => p.gallery)) {
    for (const img of renderPerson(person).match(/<img [^>]*gallery[^>]*>/g)) {
      assert.match(img, /width="\d+" height="\d+"/);
    }
  }
  assert.throws(() => validatePeople([{ slug: "a", name: "A", role: "B", bio: ["c"], gallery: [{ file: "x.jpg", alt: "" }] }]));
});

test("invalid slugs are rejected", () => {
  assert.throws(() => validatePeople([{ slug: "../bad", name: "A", role: "B", bio: ["c"] }]));
});

test("sponsors without a name, logo or https URL are rejected by name", () => {
  const sponsor = { name: "Acme", url: "https://acme.test/", logo: "acme.svg" };
  validateSponsors([sponsor]);
  for (const blank of [undefined, "", "  ", 123]) {
    assert.throws(() => validateSponsors([{ ...sponsor, name: blank }]), /acme\.test.*name/);
    assert.throws(() => validateSponsors([{ ...sponsor, logo: blank }]), /Acme.*logo/);
  }
  for (const url of [undefined, "http://acme.test/", "https://", ["https://acme.test/"]]) {
    assert.throws(() => validateSponsors([{ ...sponsor, url }]), /Acme.*url/);
  }
  assert.throws(() => validateSponsors([{ logo: "acme.svg" }]), /acme\.svg.*name/);
  for (const empty of [{}, null]) assert.throws(() => validateSponsors([sponsor, empty]), /number 2/);
});

test("profile pages carry a canonical link and safe Person data", async () => {
  const { personSchema } = await import("../scripts/team-pages.mjs");
  const page = renderPerson({ slug: "x", name: "X", role: "President", bio: ["Hi"], links: [{ label: "L", url: "https://example.com/</script>" }] });
  assert.match(page, /<link rel="canonical" href="https:\/\/electricboat\.umd\.edu\/team\/x\/">/);
  const schema = personSchema({ slug: "x", name: "X", role: "Member", bio: ["Hi"], links: [{ label: "L", url: "https://example.com/</script>" }] });
  assert.equal(schema.match(/<\/script>/g).length, 1);
  const data = JSON.parse(schema.replace(/^<script[^>]*>|<\/script>$/g, ""));
  assert.equal(data.name, "X");
  assert.equal(data.jobTitle, undefined);
});

test("the home and contact pages carry canonical links, and the sitemap lists pages by URL", async () => {
  const { renderSitemap } = await import("../scripts/team-pages.mjs");
  const home = await readFile(new URL("../standalone/index.html", import.meta.url), "utf8");
  assert.match(home, /<link rel="canonical" href="https:\/\/electricboat\.umd\.edu\/">/);
  assert.equal(JSON.parse(home.match(/<script type="application\/ld\+json">(.*)<\/script>/)[1]).url, "https://electricboat.umd.edu/");
  assert.match(renderContact(), /<link rel="canonical" href="https:\/\/electricboat\.umd\.edu\/contact\/">/);
  const locs = [...renderSitemap(["team/x/index.html", "index.html"]).matchAll(/<loc>([^<]*)<\/loc>/g)].map(m => m[1]);
  assert.deepEqual(locs, ["https://electricboat.umd.edu/", "https://electricboat.umd.edu/team/x/"]);
});
