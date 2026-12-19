const fs = require('node:fs');
const path = require('node:path');
const Babel = require('@babel/standalone');

const root = path.resolve(__dirname, '..');
const source = fs.readFileSync(path.join(root, 'app.jsx'), 'utf8');
const compiled = Babel.transform(source, { presets: ['react'], filename: 'app.jsx' }).code;
fs.writeFileSync(path.join(root, 'app.js'), `${compiled}\n`, 'utf8');

const output = path.join(root, 'public');
fs.rmSync(output, { recursive: true, force: true });
fs.mkdirSync(output, { recursive: true });
for (const file of ['index.html', 'app.js', 'identity-auth.js']) {
  fs.copyFileSync(path.join(root, file), path.join(output, file));
}
console.log(`Built public/ from source (${Buffer.byteLength(compiled)} bytes of compiled app code).`);
