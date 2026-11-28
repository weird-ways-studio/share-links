// Card C2: the inert Worker (plan ac2d3da0 v4, 2.9 step 2). The first deployment of both the gate and the dashboard
// runs this: every method and path gets the same fixed 404. It reads nothing from the request and has no bindings,
// so an inert deploy can reach no data. Leaving inert is a change to the workflow Ben commits (DESIGN-deploy-boundary.md).
export const INERT_BODY = 'Not found.\n';
export const INERT_HEADERS = Object.freeze({
  'content-type': 'text/plain; charset=utf-8',
  'cache-control': 'no-store',
  'x-robots-tag': 'noindex',
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'no-referrer',
});

export default {
  fetch() {
    return new Response(INERT_BODY, { status: 404, headers: INERT_HEADERS });
  },
};
