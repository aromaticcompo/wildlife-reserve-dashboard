import assert from "node:assert/strict";
import test from "node:test";
import { SpeciesIcon } from "@/components/species/SpeciesIcon";
import { SPECIES } from "@/lib/types";
import { SPECIES_INFO } from "./species";

test("catalog matches the species in order with unique names and icons", () => {
  assert.deepEqual(Object.keys(SPECIES_INFO), SPECIES);
  const names = new Set<string>();
  const paths = new Set<string>();
  for (const species of SPECIES) {
    const name = SPECIES_INFO[species].name.trim();
    assert.ok(name);
    names.add(name);
    const icon = SpeciesIcon({ species });
    assert.equal(icon.type, "svg");
    const path = icon.props.children.props.d;
    assert.ok(path?.trim());
    paths.add(path);
  }
  assert.equal(names.size, SPECIES.length);
  assert.equal(paths.size, SPECIES.length);
});
