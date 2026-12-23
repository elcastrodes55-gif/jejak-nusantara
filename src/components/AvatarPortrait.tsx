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
        background: `radial-gradient(circle at 30% 22%, rgba(56,189,248,0.42), ${safe.outfit}88 65%, #070D1A 100%)`,
      }}
      className={`relative shrink-0 overflow-hidden rounded-full border border-sky-300/40 shadow-[0_0_12px_rgba(56,189,248,0.22)] flex items-center justify-center ${className}`}
    >
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={src}
          alt={alt}
          width={size}
          height={size}
          className="h-full w-full object-cover scale-115"
          draggable={false}
        />
      ) : (
        <span
          className="h-3/5 w-3/5 rounded-sm"
          style={{ backgroundColor: safe.skin }}
        />
      )}
    </div>
  );
}
