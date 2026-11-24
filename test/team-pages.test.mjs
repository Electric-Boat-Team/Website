import assert from "node:assert/strict";
import { access, readFile } from "node:fs/promises";
import { test } from "node:test";
import { initials, renderPerson, renderTeamIndex, teamAssets, validatePeople } from "../scripts/team-pages.mjs";

const { people } = JSON.parse(await readFile(new URL("../standalone/team.json", import.meta.url), "utf8"));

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

test("invalid slugs are rejected", () => {
  assert.throws(() => validatePeople([{ slug: "../bad", name: "A", role: "B", bio: ["c"] }]));
});
