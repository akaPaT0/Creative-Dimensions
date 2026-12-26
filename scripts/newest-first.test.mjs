import test from "node:test";
import assert from "node:assert/strict";
import { featuredFirst, newestFirst } from "../app/lib/newest-first.ts";

const ids = (list) => newestFirst(list).map((p) => p.id).join("");

test("newest product comes first", () => {
  assert.equal(ids([
    { id: "a", createdAt: "2026-03-19T21:14:25Z" },
    { id: "c", createdAt: "2026-12-26T01:42:20.123456+00:00" },
    { id: "b", createdAt: "2026-11-14T03:04:36Z" },
  ]), "cba");
});

test("no date counts as newest, ties keep their order, input is untouched", () => {
  const list = [{ id: "a", createdAt: "2026-01-01T00:00:00Z" }, { id: "b" }, { id: "c" }];
  assert.equal(ids(list), "bca");
  assert.equal(list[0].id, "a");
});

test("Sort: Featured puts featured products first, each group newest first", () => {
  const list = [
    { id: "a", createdAt: "2026-01-01T00:00:00Z", featured: true },
    { id: "b", createdAt: "2026-04-01T00:00:00Z" },
    { id: "c", createdAt: "2026-03-01T00:00:00Z", featured: true },
    { id: "d", createdAt: "2026-02-01T00:00:00Z", featured: false },
  ];
  assert.equal(featuredFirst(list).map((p) => p.id).join(""), "cabd");
});
