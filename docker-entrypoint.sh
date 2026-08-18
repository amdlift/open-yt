#!/bin/sh
set -e

# Docker creates a missing bind-mount target as root:root, so a first `docker compose up`
# would leave /data unwritable by the unprivileged runtime user. Take ownership here, then
# drop privileges — which means this entrypoint has to start as root.
#
# PUID/PGID exist for NAS setups where the media should be owned by an existing host user.

if [ "$(id -u)" = '0' ]; then
	PUID="${PUID:-1000}"
	PGID="${PGID:-1000}"

	mkdir -p /data/media

	# Only the owner is compared, not the group: write access follows the owner bits, and a
	# host directory may legitimately sit in a different group (uid 1000, gid 100 is common)
	# that we have no business rewriting.
	if [ "$(stat -c %u /data)" != "$PUID" ]; then
		# Either a first run against a root-owned mount (tree is empty, so this is cheap) or
		# PUID changed on an existing library, where the deep repair is the point.
		echo "[open-yt] taking ownership of /data as ${PUID}:${PGID}"
		chown -R "${PUID}:${PGID}" /data
	elif [ "$(stat -c %u /data/media)" != "$PUID" ]; then
		chown "${PUID}:${PGID}" /data/media
	fi

	exec setpriv --reuid "${PUID}" --regid "${PGID}" --clear-groups "$@"
fi

# Already unprivileged (e.g. `docker run --user`): nothing to fix up, just run.
exec "$@"
