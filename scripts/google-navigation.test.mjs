import assert from "node:assert/strict";
import test from "node:test";
import { googleReturnPath } from "../app/lib/supabase/google-navigation.ts";

test("Google sign-in resumes shop navigation with its query but without the fragment", () => {
  assert.equal(googleReturnPath("/shop?search=desk%20add-ons#details"), "/shop?search=desk%20add-ons");
  assert.equal(googleReturnPath("/checkout"), "/checkout");
  assert.equal(googleReturnPath("/sign-in"), "/user");
  assert.equal(googleReturnPath("/sign-up"), "/user");
});

test("Google return paths reject external targets and auth or API routes", () => {
  for (const path of [
    null,
    "https://other.example",
    "//other.example",
    "/%2Fother.example",
    "/%5Cother.example",
    "/shop/..//other.example",
    "/%2e%2e//other.example",
    "/api/profile",
    "/%61uth/callback?code=example",
    "/%malformed",
  ]) {
    assert.equal(googleReturnPath(path), "/", String(path));
  }
});
