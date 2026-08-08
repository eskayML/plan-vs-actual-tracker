#!/bin/sh
set -e

# Ensure the SQLite data dir is writable by the app user.
# This covers host-mounted volumes (Coolify persistent storage), which arrive
# owned by root regardless of the image's USER directive.
chown -R nextjs:nodejs /app/data 2>/dev/null || true

exec su nextjs -s /bin/sh -c "node server.js"
