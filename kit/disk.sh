# Is there room to work? Used by start.sh and make.sh: low_disk <folder>... prints what is wrong and returns 0 when a
# folder's disk has under 1200 MB free. The renderer refuses to start with under 1 GB, and says so only at the end.
low_disk() {
  local where free
  for where in "$@"; do
    free=$(df -Pk "$where" 2>/dev/null | awk 'NR == 2 { print int($4 / 1024) }')
    if [ -n "$free" ] && [ "$free" -lt "${DISK_NEEDS:-1200}" ]; then
      echo "Low disk space: $free MB free at $where. A demo's screens take about 100 MB and the render needs 1 GB."
      return 0
    fi
  done
  return 1
}
