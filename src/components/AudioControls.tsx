"use client";

import React, { useState, useEffect } from "react";
import { Volume2, VolumeX } from "lucide-react";
import { audioEngine, AudioSettings } from "@/lib/audio";

/**
 * Compact one-click mute toggle for the gameplay HUD.
 * Full BGM/SFX sliders live inside the Settings & Pause drawers so the HUD stays razor-clean.
 */
export default function AudioControls() {
  const [settings, setSettings] = useState<AudioSettings>({
    bgmEnabled: true,
    sfxEnabled: true,
    bgmVolume: 0.45,
    sfxVolume: 0.65,
  });

  useEffect(() => {
    setSettings(audioEngine.getSettings());
  }, []);

  const anyOn = settings.bgmEnabled || settings.sfxEnabled;

  const toggleAll = () => {
    audioEngine.unlock();
    const next = audioEngine.updateSettings({
      bgmEnabled: !anyOn,
      sfxEnabled: !anyOn,
    });
    setSettings(next);
    if (!anyOn) audioEngine.playClick();
  };

  return (
    <button
      type="button"
      onClick={toggleAll}
      title={anyOn ? "Senyapkan suara" : "Aktifkan suara"}
      aria-label={anyOn ? "Senyapkan suara" : "Aktifkan suara"}
      className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#0F1115]/82 text-white/90 shadow-[0_4px_14px_rgba(0,0,0,0.4)] hover:bg-[#1B1F29] hover:text-white active:scale-95 transition-colors cursor-pointer"
    >
      {anyOn ? (
        <Volume2 className="h-4 w-4 text-white" />
      ) : (
        <VolumeX className="h-4 w-4 text-[#7D8596]" />
      )}
    </button>
  );
}
