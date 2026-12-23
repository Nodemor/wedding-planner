#!/usr/bin/env bash
# Nightly backup (wedding-backup.timer): the database and the uploaded photos, kept 14 days.
#   Now:       sudo systemctl start wedding-backup
#   Restore:   sudo systemctl stop wedding-api
#              sudo -u postgres dropdb wedding && sudo -u postgres createdb --owner wedding wedding
#              gunzip -c db-<date>.sql.gz | sudo -u postgres psql -d wedding
#              sudo tar -xzf files-<date>.tar.gz -C /var/lib/wedding-platform
#              sudo systemctl start wedding-api
# Copy them off the server now and then: a backup on the same disk does not survive the disk.
set -Eeuo pipefail
umask 077
dir=/var/backups/wedding-platform
stamp=$(date +%F-%H%M)
mkdir -p "$dir"
cd /
sudo -u postgres pg_dump wedding | gzip -9 >"$dir/db-$stamp.sql.gz.part"
mv "$dir/db-$stamp.sql.gz.part" "$dir/db-$stamp.sql.gz"
tar -czf "$dir/files-$stamp.tar.gz" -C /var/lib/wedding-platform files
find "$dir" -type f -mtime +14 -delete
echo "backup done, $(du -sh "$dir" | cut -f1) in $dir"
