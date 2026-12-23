"use client";

import React, { useState, useEffect } from "react";
import { Volume2, VolumeX } from "lucide-react";
import { audioEngine, AudioSettings } from "@/lib/audio";

export default function AudioControls() {
  const [settings, setSettings] = useState<AudioSettings>({
    bgmEnabled: true,
    sfxEnabled: true,
    bgmVolume: 0.34,
    sfxVolume: 0.72,
  });

  useEffect(() => {
    return audioEngine.subscribe((s) => setSettings(s));
  }, []);

  const anyOn = settings.bgmEnabled || settings.sfxEnabled;

  const toggleAll = () => {
    audioEngine.unlock();
    audioEngine.toggleMuteAll();
    if (!anyOn) audioEngine.playClick();
  };

  return (
    <button
      type="button"
      onClick={toggleAll}
      title={anyOn ? "Senyapkan suara" : "Aktifkan suara"}
      aria-label={anyOn ? "Senyapkan suara" : "Aktifkan suara"}
      className="flex h-9 w-9 items-center justify-center rounded-xl border-2 border-[#0E2A3B] bg-[#FAF6EE]/95 text-[#0E2A3B] shadow-[0_3px_0_#0E2A3B] hover:bg-[#FFB800] active:translate-y-[1px] transition-colors cursor-pointer"
    >
      {anyOn ? (
        <Volume2 className="h-4 w-4 text-[#0E2A3B]" strokeWidth={2.5} />
      ) : (
        <VolumeX className="h-4 w-4 text-[#94A3B8]" strokeWidth={2.5} />
      )}
    </button>
  );
}
