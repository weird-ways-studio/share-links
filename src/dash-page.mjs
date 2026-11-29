// Card C4e: the dashboard's page, stylesheet and browser script, served by src/dashboard.mjs behind Access. The
// stylesheet is the approved mockup v2's (decision 5713a8d9), less its mockup-only screen switcher. CSP allows only
// this origin's script and style, so nothing here uses inline script or style attributes.
import { client, attrOk, ATTRS } from './dash-client.mjs';

export const PAGE_HTML = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex"><title>Share links</title><link rel="stylesheet" href="/app.css">
<script src="/app.js" defer></script></head>
<body><div class="phone"><div id="menu" hidden></div><main id="main"></main></div></body></html>
`;

// The Worker bundler keeps function names by wrapping them in a __name(fn, name) helper that lives in the Worker
// bundle, not in this served text; this identity shim makes the served script run either way (test: bundled build).
// Card C5a: attrOk is passed into the client as an argument (its own source text) and the allow-list as data, so no
// free identifier links the two (a renaming bundler cannot break it).
export const PAGE_JS = `var __name = (f) => f;\n(${client.toString()})(${JSON.stringify(ATTRS)}, ${attrOk.toString()});\n`;

export const PAGE_CSS = `:root{--bg:#fff;--soft:#f5f4f1;--ink:#17181a;--mute:#6c7076;--line:#ecebe7;--acc:#0f6e66;--on:#fff;--dark:#17181a}
@media(prefers-color-scheme:dark){:root:not([data-theme="light"]){--bg:#121314;--soft:#1c1d1f;--ink:#f1f1f2;--mute:#9a9ea5;--line:#2a2b2e;--acc:#5fcfc3;--on:#0c1514;--dark:#f1f1f2}}
:root[data-theme="dark"]{--bg:#121314;--soft:#1c1d1f;--ink:#f1f1f2;--mute:#9a9ea5;--line:#2a2b2e;--acc:#5fcfc3;--on:#0c1514;--dark:#f1f1f2}
*{box-sizing:border-box}
body{margin:0;background:var(--bg);color:var(--ink);font:17px/1.4 -apple-system,system-ui,"Segoe UI",Roboto,sans-serif}
.phone{max-width:390px;margin:0 auto;min-height:100vh;padding:0 22px 48px}
section{display:none}section.on{display:block}
.top{display:flex;justify-content:space-between;align-items:center;min-height:48px;margin-top:4px}
.top a,.link{color:var(--acc);font-weight:600;cursor:pointer;text-decoration:none;font-size:16px;padding:10px 0;min-height:44px;display:inline-flex;align-items:center}
h1{overflow-wrap:anywhere;font-size:30px;line-height:1.1;margin:10px 0 6px;letter-spacing:-.02em;font-weight:700}
.sub{overflow-wrap:anywhere;color:var(--mute);font-size:15px;margin:0 0 14px}
.app{display:flex;align-items:center;gap:12px;min-height:76px;border-top:1px solid var(--line)}
.app:first-of-type{border-top:0}
.app .nm{flex:1;min-width:0;overflow-wrap:anywhere;cursor:pointer}.app b{display:block;font-size:19px}
.app small,.row small{color:var(--mute);font-size:14px}
.btn{border:0;border-radius:14px;background:var(--acc);color:var(--on);font-weight:600;font-size:17px;font-family:inherit;min-height:52px;padding:0 18px;cursor:pointer}
.btn.full{width:100%;margin-top:16px}
.btn.pill{min-height:44px;border-radius:22px;font-size:15px;padding:0 16px}
.btn.quiet{background:var(--soft);color:var(--ink)}
.btn.dark{background:var(--dark);color:var(--bg)}
.row{display:flex;align-items:center;gap:10px;min-height:68px;border-top:1px solid var(--line);padding:8px 0}
.row .tx{flex:1;min-width:0;overflow-wrap:anywhere}.row b{display:block;font-weight:600}
.x{background:none;border:0;color:var(--mute);font-size:15px;font-family:inherit;min-height:44px;padding:0 4px;cursor:pointer}
.tag{font-size:11px;color:var(--mute);border:1px solid var(--line);border-radius:6px;padding:1px 6px;margin-left:6px;white-space:nowrap;vertical-align:1px}
.more{display:flex;justify-content:space-between;align-items:center;min-height:60px;border-top:1px solid var(--line);cursor:pointer;font-size:17px}
.more:first-of-type{border-top:0}.more i{color:var(--mute);font-style:normal}
label{display:block;font-size:14px;color:var(--mute);margin:20px 0 8px}
input{width:100%;font-size:17px;font-family:inherit;min-height:52px;padding:0 14px;border:1px solid var(--line);border-radius:14px;background:var(--soft);color:var(--ink)}
.chips{display:flex;gap:8px;flex-wrap:wrap}
.chip{min-height:48px;padding:0 18px;border-radius:24px;background:var(--soft);display:inline-flex;align-items:center;cursor:pointer;font-size:16px}
.chip.on{background:var(--acc);color:var(--on);font-weight:600}
.note{font-size:14px;color:var(--mute);margin:14px 0 0}
.code{font:600 16px/1.5 ui-monospace,Menlo,monospace;background:var(--soft);border-radius:14px;padding:16px;word-break:break-all;margin:16px 0 0}
.center{text-align:center;padding-top:56px}
.ico{width:76px;height:76px;border-radius:24px;background:var(--soft);display:grid;place-items:center;margin:0 auto 18px;font-size:34px}
.big{overflow-wrap:anywhere;font-size:22px;font-weight:700;margin:0 0 8px}
details{border-top:1px solid var(--line);margin-top:8px}
summary{min-height:52px;display:flex;align-items:center;color:var(--mute);font-size:15px;cursor:pointer}
dt{font-weight:600;margin-top:14px}dd{margin:2px 0 0;color:var(--mute);font-size:15px}
.steps{display:flex;gap:6px;margin:6px 0 4px}.steps i{flex:1;height:4px;border-radius:2px;background:var(--line)}.steps i.d{background:var(--acc)}
.st{display:none}.st.on{display:block}
.foot{text-align:center;margin-top:24px}
#menu{position:fixed;top:0;left:50%;transform:translateX(-50%);width:100%;max-width:390px;z-index:9;background:var(--bg);padding:8px 22px 18px;border-radius:0 0 22px 22px;box-shadow:0 12px 40px rgba(0,0,0,.18);border-bottom:1px solid var(--line)}
#menu[hidden]{display:none}.mi{display:flex;justify-content:space-between;align-items:center;min-height:48px}.mt{font-size:13px;color:var(--mute)}
.more.lost{color:var(--acc);font-weight:700;font-size:18px;border-top:0}
.banner{background:var(--soft);border-radius:14px;padding:14px 16px;margin:8px 0 14px;font-size:15px}
.banner .btn{margin-top:10px}
.err{color:var(--mute);font-size:15px;margin:14px 0 0}
.flush{margin-top:0}.mt{font-size:13px;color:var(--mute)}
`;
