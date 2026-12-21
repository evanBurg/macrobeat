import { describe, it, expect } from "vitest";
import { pickLanAddress, buildJoinUrl } from "./lan-address.js";

const nic = (address, internal = false) => ({ family: `IPv4`, address, internal });

describe(`pickLanAddress`, () => {
  it(`prefers 192.168 over 10 over 172.16-31`, () => {
    const all = { a: [nic(`172.20.0.5`)], b: [nic(`10.0.0.7`)], c: [nic(`192.168.1.9`)] };
    expect(pickLanAddress(all)).toBe(`192.168.1.9`);
    delete all.c;
    expect(pickLanAddress(all)).toBe(`10.0.0.7`);
    delete all.b;
    expect(pickLanAddress(all)).toBe(`172.20.0.5`);
  });

  it(`skips internal, link-local, IPv6 and 172 outside the private range`, () => {
    expect(pickLanAddress({ lo: [nic(`127.0.0.1`, true)], x: [nic(`169.254.3.4`), { family: `IPv6`, address: `fe80::1`, internal: false }] })).toBe(null);
    expect(pickLanAddress({ a: [nic(`172.32.0.1`), nic(`172.16.0.1`)] })).toBe(`172.16.0.1`);
  });

  it(`skips virtual adapters unless nothing else is available`, () => {
    const virtual = { "vEthernet (WSL)": [nic(`192.168.50.1`)], "Docker NAT": [nic(`192.168.60.1`)] };
    expect(pickLanAddress({ ...virtual, "Wi-Fi": [nic(`10.1.1.20`)] })).toBe(`10.1.1.20`);
    expect(pickLanAddress(virtual)).toBe(`192.168.50.1`);
    expect(pickLanAddress({ Tailscale: [nic(`100.64.0.2`)], "Wi-Fi": [nic(`172.18.1.1`)] })).toBe(`172.18.1.1`);
  });
});

describe(`pickLanAddress with a preferred address`, () => {
  const wifi = { wlan0: [nic(`192.168.4.20`), nic(`192.168.4.165`)] };
  it(`uses it while the machine has it, and ignores it otherwise`, () => {
    expect(pickLanAddress(wifi, `192.168.4.165`)).toBe(`192.168.4.165`);
    expect(pickLanAddress(wifi, `10.0.0.1`)).toBe(`192.168.4.20`);
    expect(pickLanAddress(wifi, ``)).toBe(`192.168.4.20`);
  });
});

describe(`buildJoinUrl`, () => {
  it(`lets PUBLIC_URL win`, () => {
    expect(buildJoinUrl({ publicUrl: `http://party.lan/`, address: `10.0.0.1`, port: 5000 })).toBe(`http://party.lan/`);
  });

  it(`builds from the address and port`, () => {
    expect(buildJoinUrl({ address: `192.168.1.9`, port: 5173 })).toBe(`http://192.168.1.9:5173/`);
    expect(buildJoinUrl({ address: null, port: 5000 })).toBe(`http://localhost:5000/`);
    expect(buildJoinUrl({ address: `192.168.1.9`, port: 80 })).toBe(`http://192.168.1.9/`);
  });
});
