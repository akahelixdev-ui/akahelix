#!/usr/bin/env bash
set -e

DIR="/Users/tashin/.gemini/antigravity/brain/e51328f3-9d9f-49c7-948d-85fbcc069ea6/scratch"
PARTS_DIR="$DIR/hpoa_parts"
mkdir -p "$PARTS_DIR"
rm -f "$PARTS_DIR"/*

DIRECT_URL="https://release-assets.githubusercontent.com/github-production-release-asset/41063438/30a413da-5d1f-4476-b219-03dc6507f153?sp=r&sv=2018-11-09&sr=b&spr=https&se=2026-11-29T18%3A55%3A26Z&rscd=attachment%3B+filename%3Dphenotype.hpoa&rsct=application%2Foctet-stream&skoid=96c2d410-5711-43a1-aedd-ab1947aa7ab0&sktid=398a6654-997b-47e9-b12b-9515b896b4de&skt=2026-11-29T17%3A55%3A11Z&ske=2026-11-29T18%3A55%3A26Z&sks=b&skv=2018-11-09&sig=utPSV83fw4GPEqVoWErVnNlorPvCYP9oQIWUKQy31pM%3D&jwt=eyJ0eXAiOiJKV1QiLCJhbGciOiJIUzI1NiJ9.eyJpc3MiOiJnaXRodWIuY29tIiwiYXVkIjoicmVsZWFzZS1hc3NldHMuZ2l0aHVidXNlcmNvbnRlbnQuY29tIiwia2V5Ijoia2V5MSIsImV4cCI6MTc5NTk3Nzk2MiwibmJmIjoxNzk1OTc2MTYyLCJwYXRoIjoicmVsZWFzZWFzc2V0cHJvZHVjdGlvbi5ibG9iLmNvcmUud2luZG93cy5uZXQifQ.yjTI2HnE9lQvEg-KgIJN2yGfdwbr2yAvTK7TYBI4UqI&response-content-disposition=attachment%3B%20filename%3Dphenotype.hpoa&response-content-type=application%2Foctet-stream"

TOTAL_SIZE=35816037
NUM_CHUNKS=6
CHUNK_SIZE=$(( (TOTAL_SIZE + NUM_CHUNKS - 1) / NUM_CHUNKS ))

echo "Downloading $NUM_CHUNKS chunks in parallel..."

pids=()
for i in $(seq 0 $((NUM_CHUNKS - 1))); do
  START=$(( i * CHUNK_SIZE ))
  END=$(( (i + 1) * CHUNK_SIZE - 1 ))
  if [ $END -ge $TOTAL_SIZE ]; then
    END=$(( TOTAL_SIZE - 1 ))
  fi

  (
    curl -s --resolve "release-assets.githubusercontent.com:443:185.199.108.133" \
      -r "$START-$END" \
      -A "Mozilla/5.0" \
      "$DIRECT_URL" \
      -o "$PARTS_DIR/part_$i"
    echo "Part $i ($START-$END) downloaded"
  ) &
  pids+=($!)
done

for pid in "${pids[@]}"; do
  wait "$pid"
done

echo "All parts downloaded. Assembling phenotype.hpoa..."
cat $(for i in $(seq 0 $((NUM_CHUNKS - 1))); do echo "$PARTS_DIR/part_$i"; done) > "$DIR/phenotype.hpoa"
echo "Done assembling! Size:"
ls -lh "$DIR/phenotype.hpoa"
