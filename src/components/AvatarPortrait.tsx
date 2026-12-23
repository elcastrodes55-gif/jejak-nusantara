"use client";

import React, { useEffect, useState } from "react";
import { AvatarConfig, DEFAULT_AVATAR, sanitizeAvatar } from "@/lib/avatar";
import { renderAvatarPortraitDataUrl } from "@/lib/avatar3dBuilder";

interface AvatarPortraitProps {
  config?: AvatarConfig | null;
  size?: number;
  className?: string;
  alt?: string;
}

export default function AvatarPortrait({
  config,
  size = 44,
  className = "",
  alt = "Avatar 3D",
}: AvatarPortraitProps) {
  const safe = sanitizeAvatar(config || DEFAULT_AVATAR);
  const key = JSON.stringify(safe);
  const [src, setSrc] = useState<string | null>(null);

  useEffect(() => {
    const url = renderAvatarPortraitDataUrl(safe);
    if (url) setSrc(url);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  return (
    <div
      style={{
        width: size,
        height: size,
        background: `radial-gradient(circle at 30% 25%, ${safe.accent}45, ${safe.outfit}30 60%, #0E2A3B 100%)`,
      }}
      className={`relative shrink-0 overflow-hidden rounded-full border-2 border-white/80 shadow-sm flex items-center justify-center ${className}`}
    >
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={src}
          alt={alt}
          width={size}
          height={size}
          className="h-full w-full object-cover scale-110"
          draggable={false}
        />
      ) : (
        <span
          className="h-3/5 w-3/5 rounded-full"
          style={{ backgroundColor: safe.skin }}
        />
      )}
    </div>
  );
}
