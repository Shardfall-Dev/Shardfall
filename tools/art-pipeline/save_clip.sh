#!/bin/bash
# save_clip.sh creature name glb_hash mp4_hash "Ludo clip name" motion fit_rmse job_id
# downloads one chosen Ludo clip (+ its preview) into assets/art/ludo/<creature>/v1.0.0/clips and records it in clips/chosen.tsv
d="$(dirname "$0")/../../assets/art/ludo/$1/v1.0.0/clips"; mkdir -p "$d"
curl -sS -o "$d/$2.glb" "https://storage.googleapis.com/ludo-assets/api/$3.glb"
curl -sS -o "$d/$2.mp4" "https://storage.googleapis.com/ludo-assets/api/6b0a8738de0d693d184d7e17-$4.mp4"
printf '%s\t%s\t%s\t%s\t%s\t%s\n' "$2" "$5" "$6" "$7" "$8" "$(sha256sum "$d/$2.glb" | cut -c1-16)" >> "$d/chosen.tsv"
