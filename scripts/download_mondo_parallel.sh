#!/bin/bash
set -e
DIR="/Users/tashin/.gemini/antigravity/brain/e51328f3-9d9f-49c7-948d-85fbcc069ea6/scratch/mondo_parts"
mkdir -p "$DIR"

# Get direct Azure URL with signed token
DIRECT_URL=$(curl -sI -L "https://github.com/monarch-initiative/mondo/releases/latest/download/mondo.obo" | grep -i "^location: https://release-assets" | head -n 1 | tr -d '\r\n' | sed 's/^[Ll]ocation: //')

if [ -z "$DIRECT_URL" ]; then
  echo "Failed to get direct URL"
  exit 1
fi

echo "Got direct URL: ${DIRECT_URL:0:60}..."
TOTAL=53442278
CHUNKS=8
CHUNK_SIZE=$(( (TOTAL + CHUNKS - 1) / CHUNKS ))

echo "Downloading $CHUNKS chunks in parallel..."
for i in $(seq 0 $((CHUNKS - 1))); do
  START=$(( i * CHUNK_SIZE ))
  END=$(( (i + 1) * CHUNK_SIZE - 1 ))
  if [ $END -ge $TOTAL ]; then
    END=$(( TOTAL - 1 ))
  fi
  (
    curl -s -r "${START}-${END}" \
      --resolve "release-assets.githubusercontent.com:443:185.199.108.133" \
      -o "$DIR/part_$i.bin" \
      "$DIRECT_URL"
    echo "Part $i ($START-$END) downloaded"
  ) &
done

wait
echo "All parts downloaded. Assembling mondo_fast.obo..."
cat $(for i in $(seq 0 $((CHUNKS - 1))); do echo "$DIR/part_$i.bin"; done) > "/Users/tashin/.gemini/antigravity/brain/e51328f3-9d9f-49c7-948d-85fbcc069ea6/scratch/mondo_fast.obo"
rm -rf "$DIR"
echo "Done assembling! Size:"
ls -lh "/Users/tashin/.gemini/antigravity/brain/e51328f3-9d9f-49c7-948d-85fbcc069ea6/scratch/mondo_fast.obo"
