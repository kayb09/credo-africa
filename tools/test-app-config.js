const assert = require('node:assert/strict');
const fs = require('node:fs');
const html = fs.readFileSync('index.html', 'utf8');
const js = fs.readFileSync('app.js', 'utf8');
assert.match(html, /<script src="\.\/app\.js" defer><\/script>/);
assert.doesNotMatch(html, /babel-standalone/);
assert.match(html, /Loading Credo Africa/);
assert.match(js, /hqxgpmopjtgggldolimz\.supabase\.co/);
assert.match(js, /mfvhurvsgnzltkwvmoki\.supabase\.co/);
assert.match(js, /CREDO_IS_VERCEL_PREVIEW_HOST/);
assert.match(js, /Unrecognized Credo deployment host/);
for (const file of ['index.html', 'app.js', 'identity-auth.js']) {
  assert.ok(fs.existsSync(`public/${file}`), `Missing Vercel static output: ${file}`);
}
assert.match(fs.readFileSync('public/index.html', 'utf8'), /\.\/app\.js/);
console.log('PASS: precompiled app, loading fallback, staging/production routing, unknown-host guard and Vercel public output verified.');
