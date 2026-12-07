import { test } from "node:test";
import assert from "node:assert/strict";
import { isPublicAddress, normalizeHost } from "./host.ts";

test("pasted addresses become bare hostnames", () => {
  assert.equal(normalizeHost("https://GitHub.com/login?x=1"), "github.com");
  assert.equal(normalizeHost("  www.example.com:443/ "), "www.example.com");
  assert.equal(normalizeHost("user@shop.example.co.uk"), "shop.example.co.uk");
  assert.equal(normalizeHost("example.com."), "example.com");
});

test("things that aren't websites are refused", () => {
  for (const bad of ["", "localhost", "127.0.0.1", "[::1]", "-bad-.com", "a..com", "http://", "1.2.3.4"]) {
    assert.equal(normalizeHost(bad), null, bad);
  }
});

test("only public addresses are allowed", () => {
  for (const ip of ["10.0.0.1", "127.0.0.1", "169.254.169.254", "172.20.1.1", "192.168.1.1", "100.64.0.1", "0.0.0.0", "::1", "fd00::1", "fe80::1", "::ffff:10.0.0.1", "192.0.2.1"]) {
    assert.equal(isPublicAddress(ip), false, ip);
  }
  for (const ip of ["192.0.66.108", "140.82.112.3", "104.16.132.229", "2606:4700::6810:84e5"]) {
    assert.equal(isPublicAddress(ip), true, ip);
  }
});
