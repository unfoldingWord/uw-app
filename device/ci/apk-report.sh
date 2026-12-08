set -euo pipefail

apk="${APK_PATH:-android/app/build/outputs/apk/release/app-release.apk}"
tools="$(ls -d "$ANDROID_HOME"/build-tools/* | sort -V | tail -n 1)"
bytes="$(wc -c < "$apk" | tr -d ' ')"
megabytes="$(awk -v b="$bytes" 'BEGIN { printf "%.1f", b / 1048576 }')"
permissions="$("$tools/aapt2" dump permissions "$apk")"
dump="${APK_PERMISSIONS_DUMP:-device-out/apk-permissions.txt}"
mkdir -p "$(dirname "$dump")"
printf '%s\n' "$permissions" > "$dump"
badging="$("$tools/aapt2" dump badging "$apk" | grep -E "^(package|sdkVersion|targetSdkVersion|native-code)" || true)"
listing="$(unzip -lv "$apk")"

parts="$(printf '%s\n' "$listing" | awk '
  function part(name, pieces) {
    if (name ~ /^lib\/[^\/]+\//) {
      split(name, pieces, "/")
      return "1 lib/" pieces[2]
    }
    if (name ~ /^classes[0-9]*[.]dex$/) return "2 classes*.dex"
    if (name == "assets/index.android.bundle") return "3 assets/index.android.bundle"
    if (name ~ /^assets\//) return "4 assets, other"
    if (name ~ /^res\//) return "5 res"
    if (name == "resources.arsc") return "6 resources.arsc"
    if (name ~ /^META-INF\//) return "7 META-INF"
    return "8 Java resources and the manifest"
  }
  $1 ~ /^[0-9]+$/ && $3 ~ /^[0-9]+$/ && NF >= 8 {
    name = $8
    for (field = 9; field <= NF; field++) name = name " " $field
    if (name ~ /\/$/) next
    key = part(name)
    files[key] += 1
    raw[key] += $1
    stored[key] += $3
  }
  END {
    for (key in files) {
      printf "%s\t%d\t%.2f\t%.2f\n", key, files[key], stored[key] / 1048576, raw[key] / 1048576
    }
  }
' | sort | cut -d ' ' -f 2-)"

state_of() {
  printf '%s\n' "$listing" | awk -v pattern="$1" '
    $1 ~ /^[0-9]+$/ && $3 ~ /^[0-9]+$/ && $8 ~ pattern {
      found += 1
      if ($2 == "Stored") stored += 1
    }
    END {
      if (found == 0) print "none in this APK"
      else if (stored == 0) print "compressed"
      else if (stored == found) print "stored uncompressed"
      else print stored " of " found " stored uncompressed"
    }
  '
}

libraries="$(state_of '^lib/.*[.]so$')"
bundle="$(state_of '^assets/index[.]android[.]bundle$')"
tables="$(printf '%s\n' "$listing" | awk '$8 ~ /^org\/bouncycastle\/pqc\// { found += 1 } END { print found + 0 }')"
if manifest="$("$tools/aapt2" dump xmltree --file AndroidManifest.xml "$apk" 2>/dev/null)"; then
  extraction="$(printf '%s\n' "$manifest" | grep -o 'extractNativeLibs.*' | head -n 1 || true)"
  extraction="${extraction:-extractNativeLibs is not set}"
else
  extraction="the manifest could not be dumped"
fi

echo "APK: $apk"
echo "Size: $bytes bytes ($megabytes MB)"
echo "$badging"
echo "What the APK holds (part, files, MB as stored in the APK, MB unpacked):"
printf '%s\n' "$parts" | awk -F '\t' '{ printf "  %-36s %6d %10s %10s\n", $1, $2, $3, $4 }'
echo "Native libraries: $libraries"
echo "Manifest: $extraction"
echo "JavaScript bundle: $bundle"
echo "Bouncy Castle post-quantum entries (org/bouncycastle/pqc/): $tables"
echo "Merged manifest permissions:"
echo "$permissions"
merger="${MANIFEST_MERGER_REPORT:-android/app/build/outputs/logs/manifest-merger-release-report.txt}"
if [ -f "$merger" ]; then
  echo "Where each permission came from (manifest-merger report):"
  grep -A 2 '^uses-permission' "$merger" || true
fi

{
  echo "## Android release APK"
  echo
  echo "Built for the emulator ABI only (x86_64), so the total is not the size of a release APK; the parts show how each is stored."
  echo
  echo "- Size: $bytes bytes ($megabytes MB)"
  echo "- Native libraries: $libraries"
  echo "- Manifest: $extraction"
  echo "- JavaScript bundle: $bundle"
  echo "- Bouncy Castle post-quantum entries (\`org/bouncycastle/pqc/\`): $tables"
  echo
  echo "| Part | Files | MB as stored in the APK | MB unpacked |"
  echo "|---|---:|---:|---:|"
  printf '%s\n' "$parts" | awk -F '\t' '{ printf "| `%s` | %d | %s | %s |\n", $1, $2, $3, $4 }'
  echo
  echo '```'
  echo "$badging"
  echo '```'
  echo
  echo "### Merged manifest permissions"
  echo
  echo '```'
  echo "$permissions"
  echo '```'
} >> "${GITHUB_STEP_SUMMARY:-/dev/stdout}"
