import test from "node:test";
import assert from "node:assert/strict";
import { NextRequest } from "next/server";
import { GET as getSightings } from "../src/app/api/sightings/route.ts";
import { GET as getLocalities } from "../src/app/api/localities/route.ts";

const noStore = "no-store, max-age=0";

test("sightings API marks successful and invalid responses as non-cacheable", async () => {
  const originalUrl = process.env.SUPABASE_URL;
  const originalKey = process.env.SUPABASE_ANON_KEY;
  delete process.env.SUPABASE_URL;
  delete process.env.SUPABASE_ANON_KEY;
  try {
    const success = await getSightings(new NextRequest("https://example.test/api/sightings"));
    const invalid = await getSightings(new NextRequest("https://example.test/api/sightings?period=365"));
    assert.equal(success.status, 200);
    assert.equal(success.headers.get("cache-control"), noStore);
    assert.equal(invalid.status, 400);
    assert.equal(invalid.headers.get("cache-control"), noStore);
  } finally {
    if (originalUrl === undefined) delete process.env.SUPABASE_URL;
    else process.env.SUPABASE_URL = originalUrl;
    if (originalKey === undefined) delete process.env.SUPABASE_ANON_KEY;
    else process.env.SUPABASE_ANON_KEY = originalKey;
  }
});

test("locality API marks successful and invalid responses as non-cacheable", async () => {
  const success = getLocalities(new NextRequest("https://example.test/api/localities?q=山目"));
  const invalid = getLocalities(new NextRequest("https://example.test/api/localities?q=山目&q=大東"));
  assert.equal(success.status, 200);
  assert.equal(success.headers.get("cache-control"), noStore);
  assert.equal(invalid.status, 400);
  assert.equal(invalid.headers.get("cache-control"), noStore);
});
