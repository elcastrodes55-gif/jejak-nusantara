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
      className="flex h-9 w-9 items-center justify-center rounded-xl border border-sky-400/25 bg-[#071124]/85 text-slate-100 backdrop-blur-md shadow-lg hover:border-sky-400/70 hover:bg-sky-500/20 active:scale-95 transition-all cursor-pointer"
    >
      {anyOn ? (
        <Volume2 className="h-4 w-4 text-sky-300" strokeWidth={2.3} />
      ) : (
        <VolumeX className="h-4 w-4 text-slate-500" strokeWidth={2.3} />
      )}
    </button>
  );
}
