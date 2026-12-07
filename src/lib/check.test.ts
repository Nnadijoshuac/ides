import { test } from "node:test";
import assert from "node:assert/strict";
import { daysLeft, judge, within, type Cert } from "./check.ts";

const cert = (role: Cert["role"], curve: string | null, name: string = role): Cert => ({
  role,
  name,
  key: curve ? { kind: "ec", curve, label: `ECDSA ${curve}` } : { kind: "rsa", bits: 2048, label: "RSA 2048" },
  p256: curve === "P-256",
  expires: "2027-01-01T00:00:00.000Z",
});

test("a P-256 intermediate means Chrome will block the site", () => {
  const r = judge([cert("leaf", "P-256"), cert("intermediate", "P-256", "WE1"), cert("root", "P-384")], true);
  assert.equal(r.verdict, "blocked");
  assert.equal(r.culprit?.name, "WE1");
});

test("a P-256 root also counts", () => {
  assert.equal(judge([cert("leaf", null), cert("intermediate", null), cert("root", "P-256")], true).verdict, "blocked");
});

test("a P-256 leaf alone is exposed, not blocked", () => {
  const r = judge([cert("leaf", "P-256"), cert("intermediate", "P-384"), cert("root", "P-384")], true);
  assert.equal(r.verdict, "exposed");
  assert.equal(r.leafP256, true);
  assert.equal(r.culprit, null);
});

test("no post-quantum key exchange is exposed", () => {
  assert.equal(judge([cert("leaf", null), cert("root", null)], false).verdict, "exposed");
});

test("RSA chain with hybrid key exchange is ready", () => {
  assert.equal(judge([cert("leaf", null), cert("intermediate", null), cert("root", null)], true).verdict, "ready");
});

test("the deadline is told as the next round mark", () => {
  assert.equal(within(98), "under 100 days");
  assert.equal(within(59), "under 2 months");
  assert.equal(within(20), "under 3 weeks");
  assert.equal(within(5), "5 days");
  assert.equal(within(1), "1 day");
  assert.equal(within(0), "now");
});

test("the countdown hits zero on 15 March 2027 and stays there", () => {
  assert.equal(daysLeft(Date.UTC(2026, 11, 7)), 98);
  assert.equal(daysLeft(Date.UTC(2027, 2, 14, 12)), 1);
  assert.equal(daysLeft(Date.UTC(2027, 2, 15)), 0);
  assert.equal(daysLeft(Date.UTC(2028, 0, 1)), 0);
});
