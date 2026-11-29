import fs from 'node:fs';

const url = 'http://purl.obolibrary.org/obo/mondo.obo';
const totalSize = 53442278;
const numChunks = 16;
const chunkSize = Math.ceil(totalSize / numChunks);
const outputPath = '/Users/tashin/.gemini/antigravity/brain/e51328f3-9d9f-49c7-948d-85fbcc069ea6/scratch/mondo.obo';

async function getRedirectUrl() {
  const res = await fetch(url, { redirect: 'follow', headers: { Range: 'bytes=0-0' } });
  return res.url;
}

async function downloadChunk(index, directUrl, start, end) {
  const res = await fetch(directUrl, { headers: { Range: `bytes=${start}-${end}` } });
  if (!res.ok && res.status !== 206) {
    throw new Error(`Chunk ${index} failed: ${res.status}`);
  }
  const buf = Buffer.from(await res.arrayBuffer());
  console.log(`Chunk ${index + 1}/${numChunks} downloaded (${(buf.length / 1024 / 1024).toFixed(1)} MB)`);
  return { index, buf };
}

async function main() {
  console.log('Resolving MONDO direct URL...');
  const directUrl = await getRedirectUrl();
  console.log(`Downloading ${totalSize} bytes using ${numChunks} parallel workers...`);
  const startAll = Date.now();
  const promises = [];
  for (let i = 0; i < numChunks; i++) {
    const start = i * chunkSize;
    const end = Math.min(totalSize - 1, (i + 1) * chunkSize - 1);
    promises.push(downloadChunk(i, directUrl, start, end));
  }
  const results = await Promise.all(promises);
  results.sort((a, b) => a.index - b.index);
  const out = fs.createWriteStream(outputPath);
  for (const r of results) {
    out.write(r.buf);
  }
  out.end();
  console.log(`Completed in ${((Date.now() - startAll) / 1000).toFixed(1)}s!`);
}

main().catch(console.error);
