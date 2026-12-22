"use client";

import React, { useState, useRef, useEffect } from "react";
import { Volume2, VolumeX, Music2, SlidersHorizontal } from "lucide-react";
import { audioEngine, AudioSettings } from "@/lib/audio";

export default function AudioControls() {
  const [settings, setSettings] = useState<AudioSettings>({
    bgmEnabled: true,
    sfxEnabled: true,
    bgmVolume: 0.42,
    sfxVolume: 0.65,
  });
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setSettings(audioEngine.getSettings());
  }, []);

  useEffect(() => {
    if (!open) return;
    const onDocClick = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, [open]);

  const update = (partial: Partial<AudioSettings>) => {
    const next = audioEngine.updateSettings(partial);
    setSettings(next);
  };

  const toggleAll = () => {
    const anyOn = settings.bgmEnabled || settings.sfxEnabled;
    audioEngine.unlock();
    update({ bgmEnabled: !anyOn, sfxEnabled: !anyOn });
    if (!anyOn) audioEngine.playClick();
  };

  const anyOn = settings.bgmEnabled || settings.sfxEnabled;

  return (
    <div ref={wrapRef} className="relative flex items-center gap-1.5">
      <button
        type="button"
        onClick={toggleAll}
        title={anyOn ? "Senyapkan audio" : "Aktifkan audio"}
        aria-label={anyOn ? "Senyapkan audio" : "Aktifkan audio"}
        className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#0E1512]/90 text-[#F5F2EB] shadow-[0_6px_20px_rgba(0,0,0,0.42)] hover:bg-[#1B2721] active:scale-95 transition-colors cursor-pointer"
      >
        {anyOn ? (
          <Volume2 className="h-4 w-4 text-[#E5A93B]" />
        ) : (
          <VolumeX className="h-4 w-4 text-[#809388]" />
        )}
      </button>

      <button
        type="button"
        onClick={() => {
          audioEngine.unlock();
          audioEngine.playClick();
          setOpen((v) => !v);
        }}
        title="Pengaturan BGM & SFX"
        aria-label="Pengaturan BGM dan SFX"
        className={`flex h-10 w-10 items-center justify-center rounded-xl shadow-[0_6px_20px_rgba(0,0,0,0.42)] active:scale-95 transition-colors cursor-pointer ${
          open
            ? "bg-[#E5A93B] text-[#0E1512]"
            : "bg-[#0E1512]/90 text-[#C8D3CC] hover:bg-[#1B2721] hover:text-[#F5F2EB]"
        }`}
      >
        <SlidersHorizontal className="h-4 w-4" />
      </button>

      {open && (
        <div className="absolute right-0 top-12 z-50 w-64 rounded-2xl bg-[#111916] p-4 shadow-[0_14px_40px_rgba(0,0,0,0.65)] border-2 border-[#23342B]">
          <div className="mb-3 flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-[#9FB0A6]">
              Tata Suara Nusantara
            </span>
          </div>

          {/* BGM Control */}
          <div className="mb-3.5 space-y-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#F5F2EB]">
                <Music2 className="h-3.5 w-3.5 text-[#E5A93B]" />
                <span>Musik Latar (BGM)</span>
              </div>
              <button
                type="button"
                onClick={() => {
                  audioEngine.unlock();
                  update({ bgmEnabled: !settings.bgmEnabled });
                  audioEngine.playClick();
                }}
                className={`rounded-lg px-2 py-0.5 text-[11px] font-bold transition-colors cursor-pointer ${
                  settings.bgmEnabled
                    ? "bg-[#2F9E66] text-[#F5F2EB]"
                    : "bg-[#1E2B24] text-[#83968B]"
                }`}
              >
                {settings.bgmEnabled ? "AKTIF" : "MATI"}
              </button>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              value={Math.round(settings.bgmVolume * 100)}
              disabled={!settings.bgmEnabled}
              onChange={(e) => update({ bgmVolume: Number(e.target.value) / 100 })}
              className="jn-slider w-full"
              aria-label="Volume BGM"
            />
          </div>

          {/* SFX Control */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#F5F2EB]">
                <Volume2 className="h-3.5 w-3.5 text-[#E5A93B]" />
                <span>Efek Suara (SFX)</span>
              </div>
              <button
                type="button"
                onClick={() => {
                  audioEngine.unlock();
                  update({ sfxEnabled: !settings.sfxEnabled });
                }}
                className={`rounded-lg px-2 py-0.5 text-[11px] font-bold transition-colors cursor-pointer ${
                  settings.sfxEnabled
                    ? "bg-[#2F9E66] text-[#F5F2EB]"
                    : "bg-[#1E2B24] text-[#83968B]"
                }`}
              >
                {settings.sfxEnabled ? "AKTIF" : "MATI"}
              </button>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              value={Math.round(settings.sfxVolume * 100)}
              disabled={!settings.sfxEnabled}
              onChange={(e) => {
                update({ sfxVolume: Number(e.target.value) / 100 });
              }}
              onMouseUp={() => audioEngine.playPinDrop()}
              onTouchEnd={() => audioEngine.playPinDrop()}
              className="jn-slider w-full"
              aria-label="Volume SFX"
            />
          </div>
        </div>
      )}
    </div>
  );
}
