import test from "node:test";
import assert from "node:assert/strict";
import { ADDRESS_LOCALITIES, ADDRESS_LOCALITY_SOURCE, getLocalityOptions, searchAddressLocalities } from "../src/lib/address-localities.ts";

test("loads the current provisional Ichinoseki address-town index", () => {
  assert.equal(ADDRESS_LOCALITIES.length, 148);
  assert.equal(ADDRESS_LOCALITY_SOURCE.municipalityCode, "032093");
  assert.equal(ADDRESS_LOCALITY_SOURCE.status, "provisional_mirror");
  assert.equal(ADDRESS_LOCALITY_SOURCE.sourceDataUpdatedAt, "2026-06-23");
});

test("every address locality has a name and kana reading", () => {
  assert.ok(ADDRESS_LOCALITIES.every((item) => item.name.length > 0 && item.reading.length > 0));
  assert.equal(new Set(ADDRESS_LOCALITIES.map((item) => item.name)).size, ADDRESS_LOCALITIES.length);
});

test("resolves locality region only from known former-town or community prefixes", () => {
  assert.equal(ADDRESS_LOCALITIES.find((item) => item.name === "花泉町涌津")?.regionId, "hanaizumi");
  assert.equal(ADDRESS_LOCALITIES.find((item) => item.name === "大東町摺沢")?.regionId, "daito");
  assert.equal(ADDRESS_LOCALITIES.find((item) => item.name === "千厩町小梨")?.regionId, "senmaya");
  assert.equal(ADDRESS_LOCALITIES.find((item) => item.name === "字相去")?.regionId, null);
  assert.equal(ADDRESS_LOCALITIES.find((item) => item.name === "狐禅寺")?.regionId, null);
  assert.equal(ADDRESS_LOCALITIES.find((item) => item.name === "金沢")?.regionId, null);
  assert.equal(ADDRESS_LOCALITIES.find((item) => item.name === "平泉")?.regionId, null);
});

test("searches by Japanese name and kana", () => {
  assert.equal(searchAddressLocalities("花泉町涌津").length, 1);
  assert.equal(searchAddressLocalities(" 花泉町　涌津 ").length, 1);
  assert.equal(searchAddressLocalities("岩手県一関市花泉町涌津").length, 1);
  assert.equal(searchAddressLocalities("山目地区")[0]?.name, "山目");
  assert.equal(searchAddressLocalities("ハナイズミチョウユシマ")[0]?.name, "花泉町油島");
  assert.ok(searchAddressLocalities("字").length > 0);
});

test("region filtering includes only explicitly resolved records", () => {
  const results = searchAddressLocalities("", "hanaizumi");
  assert.ok(results.length > 0);
  assert.ok(results.every((item) => item.regionId === "hanaizumi"));
});

test("scopes address and community suggestions to the selected region", () => {
  const hanaizumi = getLocalityOptions("hanaizumi");
  assert.ok(hanaizumi.includes("花泉町涌津"));
  assert.ok(hanaizumi.includes("永井"));
  assert.ok(!hanaizumi.includes("大東町摺沢"));
  assert.ok(!hanaizumi.includes("字相去"));
  assert.ok(getLocalityOptions().includes("字相去"));
});
