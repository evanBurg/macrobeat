import os from "node:os";
import { config } from "../utilities/index.js";

const VIRTUAL = /vethernet|wsl|hyper-v|virtualbox|vmware|docker|tailscale|zerotier/i;

const isLinkLocal = address => address.startsWith(`169.254.`);

// Lower is better: 192.168.x, then 10.x, then 172.16-31.x, then any other address
const rank = address => {
  if (address.startsWith(`192.168.`)) return 0;
  if (address.startsWith(`10.`)) return 1;
  const second = Number(address.split(`.`)[1]);
  if (address.startsWith(`172.`) && second >= 16 && second <= 31) return 2;
  return 3;
};

export const pickLanAddress = (interfaces = os.networkInterfaces(), preferred = config.LAN_ADDRESS) => {
  const candidates = Object.entries(interfaces).flatMap(([name, addrs]) =>
    (addrs ?? [])
      .filter(a => (a.family === `IPv4` || a.family === 4) && !a.internal && !isLinkLocal(a.address))
      .map(a => ({ address: a.address, virtual: VIRTUAL.test(name) }))
  );
  if (preferred && candidates.some(c => c.address === preferred)) return preferred;
  const best = list => list.sort((a, b) => rank(a.address) - rank(b.address))[0];
  return (best(candidates.filter(c => !c.virtual)) ?? best(candidates))?.address ?? null;
};

export const buildJoinUrl = ({ publicUrl, address, port }) => {
  if (publicUrl) return publicUrl;
  return `http://${address ?? `localhost`}${port === 80 ? `` : `:${port}`}/`;
};
