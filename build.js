// Gera FootballSurvivors.html (abre com duplo clique) a partir dos módulos.
import { readFileSync, writeFileSync, mkdirSync, copyFileSync, existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Script } from 'node:vm';

const root = dirname(fileURLToPath(import.meta.url)), done = new Set(), parts = [];
// O bundle é concatenado em um único escopo; imports JSON repetidos precisam ser deduplicados.
const jsonBindings = new Map();
function add(file) {
  if (done.has(file)) return;
  done.add(file);
  const code = readFileSync(file, 'utf8')
    .replace(/^import (\w+) from '(.+?\.json)' with \{ type: 'json' \};\r?\n/gm, (_, name, dep) => {
      const jsonPath = resolve(dirname(file), dep);
      const existingName = jsonBindings.get(jsonPath);
      if (existingName) return name === existingName ? '' : `const ${name} = ${existingName};\n`;
      const value = JSON.parse(readFileSync(jsonPath, 'utf8'));
      jsonBindings.set(jsonPath, name);
      return `const ${name} = ${JSON.stringify(value)};\n`;
    })
    .replace(/^import .*?from '(.+?)';\r?\n/gm, (_, dep) => {
      add(resolve(dirname(file), dep)); return '';
    });
  parts.push(code.replace(/^export /gm, ''));
}
add(resolve(root, 'src/main.js'));
// Falha o build imediatamente se a concatenação produzir JavaScript inválido.
new Script(`(() => {\n${parts.join('\n')}})();`);
const html = readFileSync(resolve(root, 'index.html'), 'utf8')
  .replace('<script type="module" src="src/main.js"></script>', () => `<script>(() => {\n${parts.join('\n')}})();</script>`);
// O HTML standalone recebe as artes embutidas para funcionar até ao abrir por duplo clique.
const backgroundData = readFileSync(resolve(root, 'assets/lobby/stadium-lobby-bg.png')).toString('base64');
const characterFiles = (await import('node:fs')).readdirSync(resolve(root, 'assets/characters')).filter(file => file.endsWith('.png'));
const characterAssets = Object.fromEntries(characterFiles.map(file => [
  file, `data:image/png;base64,${readFileSync(resolve(root, 'assets/characters', file)).toString('base64')}`
]));
const standalone = html
  .replace("url('./assets/lobby/stadium-lobby-bg.png')", `url("data:image/png;base64,${backgroundData}")`)
  .replace('<script>(() => {', `<script>window.__CHARACTER_ASSETS=${JSON.stringify(characterAssets)};</script><script>(() => {`);
writeFileSync(resolve(root, 'FootballSurvivors.html'), standalone);

mkdirSync(resolve(root, 'dist'), { recursive: true });
writeFileSync(resolve(root, 'dist/index.html'), html); // versão para publicar
for (const folder of ['lobby', 'characters']) {
  const source = resolve(root, 'assets', folder);
  const target = resolve(root, 'dist/assets', folder);
  mkdirSync(target, { recursive: true });
  for (const file of (await import('node:fs')).readdirSync(source)) {
    copyFileSync(resolve(source, file), resolve(target, file));
  }
}
console.log('FootballSurvivors.html standalone e dist/index.html gerados com assets');
