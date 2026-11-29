// The share-links "hello" test app (card C6b): shows its committed version and a tap counter kept on this device
// only. Everything it loads is a relative path inside /a/hello/v/<version>/; it sends nothing anywhere.
const count = document.getElementById('count');
const read = () => { try { return Number(localStorage.getItem('hello.taps')) || 0; } catch { return 0; } };
count.textContent = String(read());
document.getElementById('tap').addEventListener('click', () => {
  const n = read() + 1;
  try { localStorage.setItem('hello.taps', String(n)); } catch { /* storage blocked: show the tap anyway */ }
  count.textContent = String(n);
});
fetch('version.txt').then((r) => (r.ok ? r.text() : '?')).then((v) => { document.getElementById('version').textContent = v.trim(); });
