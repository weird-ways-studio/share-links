// Local CPU cost of the serving-time digest check (REFINE-C1b.md item 3). Node's Web Crypto on this machine, NOT
// Workers Free evidence: card C3b measures that on the platform. Usage: node scripts/bench-digest.mjs
import { performance } from 'node:perf_hooks';
import { sha256Hex } from '../src/token.mjs';

const sizes = { 'Beat-em largest file (1.4 MB)': 1_400_000, '64 KB asset': 65_536, 'KV value cap (25 MiB)': 25 * 2 ** 20 };
for (const [label, n] of Object.entries(sizes)) {
  const bytes = new Uint8Array(n);
  for (let i = 0; i < n; i += 65_536) crypto.getRandomValues(bytes.subarray(i, Math.min(n, i + 65_536)));
  await sha256Hex(bytes); // warm up
  const runs = [];
  for (let i = 0; i < 15; i++) {
    const t = performance.now(); const c = process.cpuUsage();
    await sha256Hex(bytes);
    const u = process.cpuUsage(c);
    runs.push({ wall: performance.now() - t, cpu: (u.user + u.system) / 1000 });
  }
  const med = (k) => runs.map((r) => r[k]).sort((a, b) => a - b)[7].toFixed(2);
  console.log(`${label}: median wall ${med('wall')} ms, median process CPU ${med('cpu')} ms (15 runs)`);
}
