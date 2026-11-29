#!/usr/bin/env bash
set -e

DIR="/Users/tashin/.gemini/antigravity/brain/e51328f3-9d9f-49c7-948d-85fbcc069ea6/scratch"
PARTS_DIR="$DIR/clinvar_parts"
mkdir -p "$PARTS_DIR"
rm -f "$PARTS_DIR"/*

URL="https://ftp.ncbi.nlm.nih.gov/pub/clinvar/tab_delimited/variant_summary.txt.gz"
TOTAL_SIZE=458570768
NUM_CHUNKS=8
CHUNK_SIZE=$(( (TOTAL_SIZE + NUM_CHUNKS - 1) / NUM_CHUNKS ))

echo "Downloading ClinVar variant_summary in $NUM_CHUNKS parallel chunks..."

pids=()
for i in $(seq 0 $((NUM_CHUNKS - 1))); do
  START=$(( i * CHUNK_SIZE ))
  END=$(( (i + 1) * CHUNK_SIZE - 1 ))
  if [ $END -ge $TOTAL_SIZE ]; then
    END=$(( TOTAL_SIZE - 1 ))
  fi

  (
    curl -s -r "$START-$END" -A "Mozilla/5.0" "$URL" -o "$PARTS_DIR/part_$i"
    echo "Part $i ($START-$END) done"
  ) &
  pids+=($!)
done

for pid in "${pids[@]}"; do
  wait "$pid"
done

echo "All parts downloaded. Assembling variant_summary.txt.gz..."
cat $(for i in $(seq 0 $((NUM_CHUNKS - 1))); do echo "$PARTS_DIR/part_$i"; done) > "$DIR/variant_summary.txt.gz"
echo "Done assembling! Size:"
ls -lh "$DIR/variant_summary.txt.gz"
