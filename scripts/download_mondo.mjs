import fs from 'node:fs';
import { Readable } from 'node:stream';
import { finished } from 'node:stream/promises';

const url = 'http://purl.obolibrary.org/obo/mondo.obo';
const dest = '/Users/tashin/.gemini/antigravity/brain/e51328f3-9d9f-49c7-948d-85fbcc069ea6/scratch/mondo.obo';

async function main() {
  console.log('Starting MONDO OBO download...');
  const start = Date.now();
  const res = await fetch(url, { redirect: 'follow' });
  if (!res.ok) throw new Error(`HTTP ${res.status}: ${res.statusText}`);
  const total = Number(res.headers.get('content-length') || 0);
  console.log(`Downloading ${(total / (1024 * 1024)).toFixed(1)} MB from ${res.url.split('?')[0]}...`);
  
  const fileStream = fs.createWriteStream(dest);
  let downloaded = 0;
  let lastLog = Date.now();

  const reader = res.body.getReader();
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    fileStream.write(Buffer.from(value));
    downloaded += value.length;
    if (Date.now() - lastLog > 5000) {
      lastLog = Date.now();
      const pct = total ? Math.round((downloaded / total) * 100) : '?';
      console.log(`Downloaded ${(downloaded / (1024 * 1024)).toFixed(1)} MB (${pct}%)...`);
    }
  }
  fileStream.end();
  await new Promise(r => fileStream.on('finish', r));
  console.log(`Download completed in ${((Date.now() - start) / 1000).toFixed(1)}s! File saved to ${dest}`);
}

main().catch(console.error);
