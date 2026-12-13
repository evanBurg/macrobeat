import { describe, it, expect } from "vitest";
import { daysLeft, expiryWarning, isLocalAddress, httpsUrl } from "./https.js";

const NOW = Date.UTC(2026, 11, 12);
const inDays = days => new Date(NOW + days * 24 * 3600 * 1000);

describe(`daysLeft`, () => {
  it(`counts whole days until expiry`, () => {
    expect(daysLeft(inDays(30), NOW)).toBe(30);
    expect(daysLeft(inDays(0.5), NOW)).toBe(0);
    expect(daysLeft(inDays(-2), NOW)).toBe(-2);
  });
});

describe(`expiryWarning`, () => {
  it(`stays quiet with plenty of time left`, () => {
    expect(expiryWarning(inDays(60), NOW)).toBeNull();
    expect(expiryWarning(inDays(15), NOW)).toBeNull();
  });

  it(`warns in the last two weeks`, () => {
    expect(expiryWarning(inDays(14), NOW)).toContain(`14 days`);
    expect(expiryWarning(inDays(1), NOW)).toContain(`1 day.`);
  });

  it(`says when it has expired`, () => {
    expect(expiryWarning(inDays(-1), NOW)).toContain(`expired`);
  });
});

describe(`isLocalAddress`, () => {
  it(`allows home network and loopback addresses`, () => {
    for (const address of [`10.88.111.12`, `192.168.1.5`, `172.20.0.3`, `127.0.0.1`, `::1`, `::ffff:192.168.1.5`, `fe80::1`, `fd12::3`]) {
      expect(isLocalAddress(address)).toBe(true);
    }
  });

  it(`refuses public and junk addresses`, () => {
    for (const address of [`8.8.8.8`, `172.32.0.1`, `2606:4700::1111`, `::ffff:1.1.1.1`, ``, undefined, `nope`]) {
      expect(isLocalAddress(address)).toBe(false);
    }
  });
});

describe(`httpsUrl`, () => {
  it(`leaves out the default port`, () => {
    expect(httpsUrl(`party.example.com`, 443)).toBe(`https://party.example.com/`);
    expect(httpsUrl(`party.example.com`, 8443)).toBe(`https://party.example.com:8443/`);
  });
});
