// Gate Worker entry. Bindings (names only; ids come from deploy-time configuration, card C2):
//   REGISTRY            D1 database, the link registry (read only by this code)
//   REGISTRY_GENERATION the generation this deploy accepts (plan 2.6)
//   RELEASES            KV namespace, releases (read only by this code; written by the c-box publisher, C6)
//   STATS               D1 database, gate stats (counts only, schema/stats.sql)
//   OPEN_RULE           'fetch-site' (default when unset) or 'plan'; any other value counts no opens (Ben, item 466b348e)
// One worker per isolate, so the 30 s authorization cache is per isolate and a deploy starts empty.
import { createWorker } from './gate.mjs';
import { d1Registry } from './d1-registry.mjs';
import { d1Stats } from './stats.mjs';

let worker;
export default {
  fetch(request, env, ctx) {
    worker ??= createWorker({ registry: d1Registry(env.REGISTRY), releases: env.RELEASES, stats: d1Stats(env.STATS),
      generation: env.REGISTRY_GENERATION, openRule: env.OPEN_RULE });
    return worker(request, ctx);
  },
};
