// Gate Worker entry. Bindings (names only; ids come from deploy-time configuration, card C2):
//   REGISTRY            D1 database, the link registry (read only by this code)
//   REGISTRY_GENERATION the generation this deploy accepts (plan 2.6)
// One gate per isolate, so the 30 s cache is per isolate and a deploy starts empty.
import { createGate } from './gate-auth.mjs';
import { d1Registry } from './d1-registry.mjs';

let gate;
export default {
  fetch(request, env) {
    gate ??= createGate({ registry: d1Registry(env.REGISTRY), generation: env.REGISTRY_GENERATION });
    return gate.handle(request); // serving (C1b) not yet attached: authorized requests get a fixed 404
  },
};
