import { useEffect, useState } from 'react';

const EXTENSIONS = ['.png', '.avif', '.jpeg', '.svg'];

// Maps database/seed club_id values to the exact filenames in public/logos/
const LOGO_ALIASES = {
  cbsc: 'cb',
  ik: 'ikfc',
};

/**
 * Loads club crests from /logos/{fileId}.{ext}, trying .png, .avif, .jpeg,
 * and .svg in order. Falls back to a clean initials badge only if none exist.
 */
export default function ClubLogo({ clubId, shortCode, primaryColor = '#334155', size = 28 }) {
  const [extIdx, setExtIdx] = useState(0);

  useEffect(() => {
    setExtIdx(0);
  }, [clubId]);

  const fileId = clubId ? (LOGO_ALIASES[clubId] || clubId) : null;

  if (!fileId || extIdx >= EXTENSIONS.length) {
    return (
      <span
        className="club-fallback"
        style={{
          width: size,
          height: size,
          background: `linear-gradient(135deg, ${primaryColor}, #0f172a)`,
          borderColor: `${primaryColor}99`,
          fontSize: Math.max(8, Math.round(size * 0.3)),
        }}
        title={shortCode}
      >
        {(shortCode || clubId || '?').slice(0, 3).toUpperCase()}
      </span>
    );
  }

  return (
    <img
      src={`/logos/${fileId}${EXTENSIONS[extIdx]}`}
      alt={shortCode || clubId}
      width={size}
      height={size}
      className="club-logo-img"
      style={{ width: size, height: size }}
      onError={() => setExtIdx((prev) => prev + 1)}
      loading="lazy"
    />
  );
}
