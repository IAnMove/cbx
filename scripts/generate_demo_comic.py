#!/usr/bin/env python3
"""
Deterministic offline generator for the official CBX v1.0 demo comic:
"Lluvia de Neón / Neon Rain" (qa/fixtures/neon-rain/ + qa/fixtures/neon-rain-fr-pack/).
Uses only Python 3 stdlib + ffmpeg (for .webm videos and .ogg audio).
"""
import json
import math
import pathlib
import random
import struct
import subprocess
import tempfile
import wave

ROOT = pathlib.Path(__file__).resolve().parent.parent
DEMO_DIR = ROOT / "qa/fixtures/neon-rain"
FR_PACK_DIR = ROOT / "qa/fixtures/neon-rain-fr-pack"


def ensure_dirs():
    for sub in [
        "locales",
        "assets/images",
        "assets/video",
        "assets/audio",
        "assets/widgets/keypad",
    ]:
        (DEMO_DIR / sub).mkdir(parents=True, exist_ok=True)
    FR_PACK_DIR.mkdir(parents=True, exist_ok=True)


def write_text(path: pathlib.Path, content: str):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(content.strip() + "\n", encoding="utf-8")


def generate_svgs():
    # Cover
    write_text(
        DEMO_DIR / "assets/images/cover.svg",
        """<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 1200">
  <defs>
    <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#050816"/>
      <stop offset="55%" stop-color="#0f172a"/>
      <stop offset="100%" stop-color="#1e1b4b"/>
    </linearGradient>
    <filter id="glow"><feGaussianBlur stdDeviation="8" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
  </defs>
  <rect width="800" height="1200" fill="url(#sky)"/>
  <g fill="#020617">
    <rect x="0" y="420" width="170" height="780"/>
    <rect x="190" y="340" width="160" height="860"/>
    <rect x="460" y="300" width="170" height="900"/>
    <rect x="650" y="390" width="150" height="810"/>
  </g>
  <rect x="220" y="480" width="360" height="110" rx="14" fill="#090d16" stroke="#38bdf8" stroke-width="5" filter="url(#glow)"/>
  <text x="400" y="550" text-anchor="middle" fill="#38bdf8" font-family="sans-serif" font-weight="900" font-size="48" letter-spacing="6" filter="url(#glow)">BAR AZUL</text>
  <g stroke="#38bdf8" stroke-opacity="0.28" stroke-width="2">
    <line x1="80" y1="0" x2="40" y2="380"/><line x1="260" y1="50" x2="210" y2="490"/>
    <line x1="510" y1="0" x2="460" y2="420"/><line x1="710" y1="80" x2="660" y2="540"/>
  </g>
  <ellipse cx="400" cy="1080" rx="280" ry="42" fill="#38bdf8" opacity="0.22"/>
  <path d="M355 1040 L372 780 L428 780 L445 1040 Z" fill="#020617"/>
  <circle cx="400" cy="740" r="32" fill="#020617"/>
  <text x="400" y="170" text-anchor="middle" fill="#f8fafc" font-family="sans-serif" font-weight="900" font-size="68" letter-spacing="4">LLUVIA DE NEÓN</text>
  <text x="400" y="230" text-anchor="middle" fill="#f472b6" font-family="sans-serif" font-weight="700" font-size="24" letter-spacing="8">CBX v1.0 DEMO INTERACTIVO</text>
</svg>""",
    )

    # Scene 1 Panel 1: Rainy alley + glowing witness silhouette (Color + Sketch)
    write_text(
        DEMO_DIR / "assets/images/s01_p01_bg.svg",
        """<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1280 720">
  <defs>
    <linearGradient id="night" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#050814"/>
      <stop offset="65%" stop-color="#0f1d38"/>
      <stop offset="100%" stop-color="#070b14"/>
    </linearGradient>
    <radialGradient id="lamp" cx="28%" cy="32%" r="36%">
      <stop offset="0%" stop-color="#38bdf8" stop-opacity="0.5"/>
      <stop offset="100%" stop-color="#38bdf8" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="1280" height="720" fill="url(#night)"/>
  <rect width="1280" height="720" fill="url(#lamp)"/>
  <!-- Buildings -->
  <polygon points="0,0 440,120 440,560 0,720" fill="#0b1222" stroke="#1e293b" stroke-width="3"/>
  <polygon points="1280,0 820,120 820,560 1280,720" fill="#0b1222" stroke="#1e293b" stroke-width="3"/>
  <rect x="440" y="120" width="380" height="440" fill="#070d19"/>
  <!-- Wet street reflection -->
  <polygon points="440,560 820,560 1280,720 0,720" fill="#0a1628"/>
  <ellipse cx="960" cy="650" rx="180" ry="26" fill="#ec4899" opacity="0.28"/>
  <ellipse cx="360" cy="645" rx="140" ry="22" fill="#38bdf8" opacity="0.32"/>
  <!-- Streetlamp -->
  <rect x="330" y="160" width="10" height="420" fill="#334155"/>
  <ellipse cx="345" cy="165" rx="34" ry="12" fill="#7dd3fc"/>
  <!-- Armoured door at end of alley -->
  <rect x="570" y="340" width="120" height="220" fill="#1e293b" stroke="#38bdf8" stroke-width="3"/>
  <circle cx="672" cy="450" r="8" fill="#f43f5e"/>
</svg>""",
    )

    write_text(
        DEMO_DIR / "assets/images/s01_p01_witness.svg",
        """<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 450">
  <!-- Witness in trenchcoat & hat -->
  <path d="M90 120 Q150 92 210 120 L235 135 Q150 148 65 135 Z" fill="#1e293b" stroke="#7dd3fc" stroke-width="3"/>
  <ellipse cx="150" cy="108" rx="46" ry="28" fill="#0f172a" stroke="#7dd3fc" stroke-width="2.5"/>
  <circle cx="150" cy="158" r="30" fill="#334155"/>
  <circle cx="139" cy="154" r="4" fill="#38bdf8"/>
  <circle cx="161" cy="154" r="4" fill="#38bdf8"/>
  <path d="M95 195 L205 195 L235 435 L65 435 Z" fill="#0f172a" stroke="#38bdf8" stroke-width="3"/>
  <path d="M120 195 L150 260 L180 195" fill="none" stroke="#94a3b8" stroke-width="4"/>
</svg>""",
    )

    write_text(
        DEMO_DIR / "assets/images/s01_p01_sketch.svg",
        """<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1280 720">
  <rect width="1280" height="720" fill="#f8fafc"/>
  <g fill="none" stroke="#60a5fa" stroke-width="2" stroke-dasharray="8 6">
    <line x1="0" y1="0" x2="640" y2="360"/><line x1="1280" y1="0" x2="640" y2="360"/>
    <line x1="0" y1="720" x2="640" y2="360"/><line x1="1280" y1="720" x2="640" y2="360"/>
    <circle cx="640" cy="360" r="14"/>
  </g>
  <g fill="none" stroke="#1e293b" stroke-width="3" stroke-linecap="round">
    <polygon points="0,0 440,120 440,560 0,720"/>
    <polygon points="1280,0 820,120 820,560 1280,720"/>
    <rect x="440" y="120" width="380" height="440"/>
    <rect x="570" y="340" width="120" height="220"/>
    <rect x="330" y="160" width="10" height="420"/>
  </g>
  <text x="40" y="685" fill="#2563eb" font-family="monospace" font-size="24">DIRECTOR'S CUT — BLUE PENCIL LAYOUT / PERSPECTIVE GRID</text>
</svg>""",
    )

    # Video Poster: Neon sign
    write_text(
        DEMO_DIR / "assets/images/neon_flicker_poster.svg",
        """<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 480 270">
  <rect width="480" height="270" rx="18" fill="#090d16" stroke="#ec4899" stroke-width="6"/>
  <text x="240" y="128" text-anchor="middle" fill="#38bdf8" font-family="sans-serif" font-weight="900" font-size="56" letter-spacing="4">BAR AZUL</text>
  <text x="240" y="195" text-anchor="middle" fill="#f472b6" font-family="monospace" font-weight="700" font-size="26">OPEN 24H</text>
</svg>""",
    )

    # Scene 1 Panel 2: Inspector Vega + Thunder close-up (Color + Sketch)
    write_text(
        DEMO_DIR / "assets/images/s01_p02.svg",
        """<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1280 720">
  <defs>
    <linearGradient id="storm" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#0f172a"/><stop offset="50%" stop-color="#1e1b4b"/><stop offset="100%" stop-color="#020617"/>
    </linearGradient>
  </defs>
  <rect width="1280" height="720" fill="url(#storm)"/>
  <polyline points="820,0 760,180 830,185 730,390" fill="none" stroke="#e0f2fe" stroke-width="8" opacity="0.85"/>
  <!-- Inspector Vega left -->
  <path d="M160 720 L210 420 L430 420 L480 720 Z" fill="#1e293b" stroke="#38bdf8" stroke-width="3"/>
  <circle cx="320" cy="310" r="88" fill="#334155" stroke="#7dd3fc" stroke-width="3"/>
  <path d="M240 280 Q320 200 410 275 L395 230 Q315 170 235 245 Z" fill="#0f172a"/>
  <rect x="278" y="302" width="30" height="10" rx="4" fill="#38bdf8"/>
  <rect x="332" y="302" width="30" height="10" rx="4" fill="#38bdf8"/>
  <!-- Partner right -->
  <path d="M840 720 L885 450 L1080 450 L1130 720 Z" fill="#0f172a" stroke="#f472b6" stroke-width="3"/>
  <circle cx="985" cy="345" r="76" fill="#1e293b" stroke="#f472b6" stroke-width="3"/>
  <circle cx="960" cy="340" r="6" fill="#f8fafc"/><circle cx="1010" cy="340" r="6" fill="#f8fafc"/>
</svg>""",
    )

    write_text(
        DEMO_DIR / "assets/images/s01_p02_sketch.svg",
        """<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1280 720">
  <rect width="1280" height="720" fill="#fefce8"/>
  <g fill="none" stroke="#3b82f6" stroke-width="2.5" stroke-dasharray="6 5">
    <circle cx="320" cy="310" r="88"/><line x1="320" y1="220" x2="320" y2="400"/><line x1="232" y1="310" x2="408" y2="310"/>
    <circle cx="985" cy="345" r="76"/><line x1="985" y1="265" x2="985" y2="425"/>
  </g>
  <g fill="none" stroke="#0f172a" stroke-width="3">
    <path d="M160 720 L210 420 L430 420 L480 720"/>
    <path d="M840 720 L885 450 L1080 450 L1130 720"/>
    <polyline points="820,0 760,180 830,185 730,390"/>
  </g>
  <text x="40" y="685" fill="#1d4ed8" font-family="monospace" font-size="24">DIRECTOR'S CUT — CHARACTER CONSTRUCTION SKETCH</text>
</svg>""",
    )

    # Scene 1 Panel 3A: Drone scan scrubbable poster
    write_text(
        DEMO_DIR / "assets/images/drone_scan_poster.svg",
        """<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 360">
  <rect width="640" height="360" fill="#070d1c"/>
  <polygon points="320,120 210,360 430,360" fill="#38bdf8" opacity="0.22"/>
  <ellipse cx="320" cy="110" rx="54" ry="18" fill="#1e293b" stroke="#38bdf8" stroke-width="3"/>
  <circle cx="320" cy="114" r="9" fill="#f43f5e"/>
  <text x="320" y="330" text-anchor="middle" fill="#94a3b8" font-family="monospace" font-size="16">POLICE DRONE SCANNER — SCRUBBABLE TIMELINE</text>
</svg>""",
    )

    # Scene 1 Panel 3B: Flashlight mechanic (Dark brick wall + Hidden UV code 2049)
    write_text(
        DEMO_DIR / "assets/images/wall_dark.svg",
        """<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1280 720">
  <rect width="1280" height="720" fill="#02050c"/>
  <g stroke="#0f172a" stroke-width="3">
    <line x1="0" y1="180" x2="1280" y2="180"/><line x1="0" y1="360" x2="1280" y2="360"/><line x1="0" y1="540" x2="1280" y2="540"/>
  </g>
  <text x="640" y="660" text-anchor="middle" fill="#334155" font-family="monospace" font-size="26">MUEVE LA LINTERNA SOBRE LA PARED OSCURA</text>
</svg>""",
    )

    write_text(
        DEMO_DIR / "assets/images/wall_reveal.svg",
        """<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1280 720">
  <rect width="1280" height="720" fill="#1e293b"/>
  <g stroke="#334155" stroke-width="4">
    <line x1="0" y1="180" x2="1280" y2="180"/><line x1="0" y1="360" x2="1280" y2="360"/><line x1="0" y1="540" x2="1280" y2="540"/>
    <line x1="320" y1="0" x2="320" y2="180"/><line x1="920" y1="180" x2="920" y2="360"/><line x1="480" y1="360" x2="480" y2="540"/>
  </g>
  <rect x="430" y="250" width="420" height="190" rx="16" fill="#090d16" stroke="#22d3ee" stroke-width="5"/>
  <text x="640" y="325" text-anchor="middle" fill="#f472b6" font-family="monospace" font-size="30" font-weight="700">UV CLUE / PISTA UV</text>
  <text x="640" y="405" text-anchor="middle" fill="#22d3ee" font-family="monospace" font-size="82" font-weight="900" letter-spacing="10">2049</text>
</svg>""",
    )

    # Scene 1 Panel 4: Metal hatch slider + Keypad sandbox widget
    write_text(
        DEMO_DIR / "assets/images/keypad_bg.svg",
        """<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1280 720">
  <rect width="1280" height="720" fill="#0c1322"/>
  <rect x="60" y="40" width="1160" height="640" rx="22" fill="#111827" stroke="#334155" stroke-width="6"/>
  <circle cx="110" cy="90" r="14" fill="#475569"/><circle cx="1170" cy="90" r="14" fill="#475569"/>
  <circle cx="110" cy="630" r="14" fill="#475569"/><circle cx="1170" cy="630" r="14" fill="#475569"/>
  <text x="260" y="340" text-anchor="middle" fill="#38bdf8" font-family="monospace" font-size="24">SECTOR 7 ACCESS</text>
  <text x="260" y="385" text-anchor="middle" fill="#94a3b8" font-family="monospace" font-size="18">LOCK SYSTEM v4</text>
</svg>""",
    )

    write_text(
        DEMO_DIR / "assets/images/hatch_cover.svg",
        """<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 500 500">
  <rect x="10" y="10" width="480" height="480" rx="18" fill="#334155" stroke="#94a3b8" stroke-width="8"/>
  <line x1="40" y1="60" x2="460" y2="60" stroke="#475569" stroke-width="10"/>
  <line x1="40" y1="440" x2="460" y2="440" stroke="#475569" stroke-width="10"/>
  <rect x="56" y="190" width="38" height="120" rx="10" fill="#f59e0b"/>
  <text x="275" y="245" text-anchor="middle" fill="#f8fafc" font-family="monospace" font-size="30" font-weight="800">← DESLIZA</text>
  <text x="275" y="290" text-anchor="middle" fill="#fbbf24" font-family="monospace" font-size="20">SLIDE LEFT</text>
</svg>""",
    )

    write_text(
        DEMO_DIR / "assets/images/keypad_poster.svg",
        """<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 420 520">
  <rect width="420" height="520" rx="20" fill="#090d16" stroke="#38bdf8" stroke-width="5"/>
  <rect x="40" y="40" width="340" height="80" rx="10" fill="#020617" stroke="#22d3ee" stroke-width="3"/>
  <text x="210" y="92" text-anchor="middle" fill="#22d3ee" font-family="monospace" font-size="36">_ _ _ _</text>
  <text x="210" y="300" text-anchor="middle" fill="#94a3b8" font-family="monospace" font-size="24">KEYPAD WIDGET</text>
</svg>""",
    )

    # Page 2 (manga-4-diagonal): Inside Bar Azul + Confidential Envelope flap + Conditional Witness
    write_text(
        DEMO_DIR / "assets/images/s02_bar_01.svg",
        """<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 480">
  <rect width="1200" height="480" fill="#170f24"/>
  <rect x="0" y="310" width="1200" height="170" fill="#2b1b3d"/>
  <circle cx="240" cy="150" r="70" fill="#f59e0b" opacity="0.25"/>
  <circle cx="960" cy="150" r="70" fill="#ec4899" opacity="0.25"/>
  <rect x="460" y="70" width="280" height="170" fill="#0b132b" stroke="#38bdf8" stroke-width="4"/>
  <line x1="480" y1="85" x2="540" y2="230" stroke="#38bdf8" stroke-opacity="0.4" stroke-width="3"/>
  <line x1="600" y1="85" x2="660" y2="230" stroke="#38bdf8" stroke-opacity="0.4" stroke-width="3"/>
</svg>""",
    )

    write_text(
        DEMO_DIR / "assets/images/s02_bar_02.svg",
        """<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 520">
  <rect width="1200" height="520" fill="#1a1326"/>
  <rect x="0" y="360" width="1200" height="160" fill="#451a03"/>
  <circle cx="600" cy="210" r="80" fill="#475569"/>
  <path d="M470 360 Q600 260 730 360 Z" fill="#1e293b"/>
  <rect x="330" y="310" width="46" height="50" fill="#38bdf8" opacity="0.7"/>
</svg>""",
    )

    write_text(
        DEMO_DIR / "assets/images/s02_bar_witness_bonus.svg",
        """<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 360">
  <rect x="20" y="20" width="320" height="320" rx="18" fill="#0f172a" fill-opacity="0.88" stroke="#38bdf8" stroke-width="4"/>
  <circle cx="180" cy="135" r="52" fill="#334155" stroke="#38bdf8" stroke-width="3"/>
  <path d="M95 280 Q180 205 265 280 Z" fill="#1e293b"/>
  <text x="180" y="318" text-anchor="middle" fill="#38bdf8" font-family="monospace" font-size="22">WITNESS HELPED ✓</text>
</svg>""",
    )

    write_text(
        DEMO_DIR / "assets/images/envelope_closed.svg",
        """<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 450">
  <rect width="600" height="450" fill="#1e1b4b"/>
  <rect x="70" y="90" width="460" height="270" rx="12" fill="#d97706" stroke="#fef3c7" stroke-width="5"/>
  <polygon points="70,90 300,245 530,90" fill="#b45309" stroke="#fef3c7" stroke-width="4"/>
  <circle cx="300" cy="245" r="28" fill="#dc2626"/>
  <text x="300" y="410" text-anchor="middle" fill="#fde68a" font-family="monospace" font-size="24">TOCA PARA ABRIR EL SOBRE</text>
</svg>""",
    )

    write_text(
        DEMO_DIR / "assets/images/envelope_open.svg",
        """<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 450">
  <rect width="600" height="450" fill="#1e1b4b"/>
  <rect x="95" y="45" width="410" height="290" rx="8" fill="#f8fafc" stroke="#38bdf8" stroke-width="4"/>
  <text x="300" y="120" text-anchor="middle" fill="#0f172a" font-family="monospace" font-weight="900" font-size="30">EXPEDIENTE #09</text>
  <text x="300" y="170" text-anchor="middle" fill="#dc2626" font-family="monospace" font-weight="700" font-size="24">DESTINO: AZOTEA NORTE</text>
  <rect x="70" y="255" width="460" height="135" rx="10" fill="#d97706" opacity="0.92"/>
</svg>""",
    )

    write_text(
        DEMO_DIR / "assets/images/envelope_witness_note.svg",
        """<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 450">
  <rect x="115" y="190" width="370" height="62" rx="8" fill="#0f172a" stroke="#38bdf8" stroke-width="3"/>
  <text x="300" y="218" text-anchor="middle" fill="#38bdf8" font-family="monospace" font-weight="800" font-size="16">NOTA DEL TESTIGO ✓</text>
  <text x="300" y="240" text-anchor="middle" fill="#e0f2fe" font-family="monospace" font-size="14">CÁMARA NORTE APAGADA 12s</text>
</svg>""",
    )

    write_text(
        DEMO_DIR / "assets/images/s02_rooftop.svg",
        """<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 450">
  <defs>
    <linearGradient id="dawn" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#090d16"/><stop offset="100%" stop-color="#312e81"/>
    </linearGradient>
  </defs>
  <rect width="600" height="450" fill="url(#dawn)"/>
  <circle cx="480" cy="110" r="55" fill="#e0f2fe" opacity="0.8"/>
  <rect x="0" y="320" width="600" height="130" fill="#020617"/>
  <path d="M180 320 L200 205 L245 205 L265 320 Z" fill="#0f172a" stroke="#38bdf8" stroke-width="3"/>
  <circle cx="222" cy="182" r="22" fill="#0f172a" stroke="#38bdf8" stroke-width="3"/>
</svg>""",
    )


def write_wav(path: pathlib.Path, samples_lr, sample_rate=22050):
    with wave.open(str(path), "wb") as wf:
        wf.setnchannels(2)
        wf.setsampwidth(2)
        wf.setframerate(sample_rate)
        raw = bytearray()
        for l_val, r_val in samples_lr:
            li = max(-32767, min(32767, int(l_val * 32767)))
            ri = max(-32767, min(32767, int(r_val * 32767)))
            raw.extend(struct.pack("<hh", li, ri))
        wf.writeframes(bytes(raw))


def wav_to_ogg(wav_path: pathlib.Path, ogg_path: pathlib.Path):
    subprocess.run(
        [
            "ffmpeg",
            "-y",
            "-loglevel",
            "error",
            "-i",
            str(wav_path),
            "-c:a",
            "libvorbis",
            "-q:a",
            "3",
            str(ogg_path),
        ],
        check=True,
    )


def generate_audio():
    sr = 22050
    rng = random.Random(42)
    with tempfile.TemporaryDirectory() as td:
        tmp = pathlib.Path(td)

        # 1. Exterior rain loop (5s stereo filtered noise + soft droplets)
        n = sr * 5
        lp_l, lp_r = 0.0, 0.0
        rain_samples = []
        for i in range(n):
            wl = rng.uniform(-1.0, 1.0)
            wr = rng.uniform(-1.0, 1.0)
            lp_l = 0.78 * lp_l + 0.22 * wl
            lp_r = 0.78 * lp_r + 0.22 * wr
            # Smooth loop fade at edges
            env = 1.0
            if i < 2000:
                env = i / 2000.0
            elif i > n - 2000:
                env = (n - i) / 2000.0
            rain_samples.append((lp_l * 0.42 * env, lp_r * 0.42 * env))
        w1 = tmp / "rain.wav"
        write_wav(w1, rain_samples, sr)
        wav_to_ogg(w1, DEMO_DIR / "assets/audio/rain_exterior.ogg")

        # 2. Muffled bar rain + warm synth pad (5s loop)
        lp_l, lp_r = 0.0, 0.0
        bar_samples = []
        for i in range(n):
            t = i / sr
            wl = rng.uniform(-1.0, 1.0)
            wr = rng.uniform(-1.0, 1.0)
            lp_l = 0.94 * lp_l + 0.06 * wl
            lp_r = 0.94 * lp_r + 0.06 * wr
            pad = 0.14 * math.sin(2 * math.pi * 110.0 * t) + 0.08 * math.sin(
                2 * math.pi * 164.81 * t
            )
            env = 1.0
            if i < 2000:
                env = i / 2000.0
            elif i > n - 2000:
                env = (n - i) / 2000.0
            bar_samples.append(((lp_l * 0.3 + pad) * env, (lp_r * 0.3 + pad) * env))
        w2 = tmp / "bar.wav"
        write_wav(w2, bar_samples, sr)
        wav_to_ogg(w2, DEMO_DIR / "assets/audio/bar_muffled_rain.ogg")

        # 3. Thunder crack SFX (1.8s)
        n_th = int(sr * 1.8)
        lp = 0.0
        th_samples = []
        for i in range(n_th):
            t = i / sr
            env = math.exp(-t * 2.2) * (1.0 if t > 0.03 else t / 0.03)
            lp = 0.88 * lp + 0.12 * rng.uniform(-1.0, 1.0)
            rumble = lp * 0.85 + 0.25 * math.sin(2 * math.pi * 52.0 * t)
            th_samples.append((rumble * env, rumble * env * 0.95))
        w3 = tmp / "thunder.wav"
        write_wav(w3, th_samples, sr)
        wav_to_ogg(w3, DEMO_DIR / "assets/audio/thunder_crack.ogg")

        # 4. Keypad beep SFX (0.14s)
        n_bp = int(sr * 0.14)
        bp_samples = []
        for i in range(n_bp):
            t = i / sr
            env = math.exp(-t * 24.0)
            v = 0.45 * math.sin(2 * math.pi * 880.0 * t) * env
            bp_samples.append((v, v))
        w4 = tmp / "beep.wav"
        write_wav(w4, bp_samples, sr)
        wav_to_ogg(w4, DEMO_DIR / "assets/audio/keypad_beep.ogg")

        # 5. Metal slide SFX (0.45s)
        n_ms = int(sr * 0.45)
        ms_samples = []
        for i in range(n_ms):
            t = i / sr
            env = math.sin(math.pi * (i / n_ms))
            v = (0.28 * rng.uniform(-1.0, 1.0) + 0.2 * math.sin(2 * math.pi * (240 + 420 * t) * t)) * env
            ms_samples.append((v, v))
        w5 = tmp / "slide.wav"
        write_wav(w5, ms_samples, sr)
        wav_to_ogg(w5, DEMO_DIR / "assets/audio/metal_slide.ogg")

        # 6. Paper flap SFX (0.22s)
        n_pf = int(sr * 0.22)
        pf_samples = []
        for i in range(n_pf):
            env = math.sin(math.pi * (i / n_pf))
            v = 0.35 * rng.uniform(-1.0, 1.0) * env
            pf_samples.append((v, v))
        w6 = tmp / "flap.wav"
        write_wav(w6, pf_samples, sr)
        wav_to_ogg(w6, DEMO_DIR / "assets/audio/paper_flap.ogg")


def encode_rgb_frames_to_webm(width, height, fps, frames_iter, out_path: pathlib.Path):
    cmd = [
        "ffmpeg",
        "-y",
        "-loglevel",
        "error",
        "-f",
        "rawvideo",
        "-pixel_format",
        "rgb24",
        "-video_size",
        f"{width}x{height}",
        "-framerate",
        str(fps),
        "-i",
        "pipe:0",
        "-c:v",
        "libvpx",
        "-b:v",
        "450k",
        "-pix_fmt",
        "yuv420p",
        str(out_path),
    ]
    proc = subprocess.Popen(cmd, stdin=subprocess.PIPE)
    assert proc.stdin is not None
    for frame_bytes in frames_iter:
        proc.stdin.write(frame_bytes)
    proc.stdin.close()
    ret = proc.wait()
    if ret != 0:
        raise RuntimeError(f"ffmpeg exited with code {ret} generating {out_path}")


def generate_videos():
    # 1. neon_flicker.webm (240x135 upscaled cleanly in SVG/video, 24fps, 2.0s)
    w, h, fps, n_frames = 240, 135, 24, 48

    def neon_frames():
        flicker_pattern = [1.0, 1.0, 0.3, 1.0, 0.9, 1.0, 0.15, 0.95]
        for f in range(n_frames):
            bright = flicker_pattern[(f // 3) % len(flicker_pattern)]
            buf = bytearray(w * h * 3)
            for y in range(h):
                for x in range(w):
                    idx = (y * w + x) * 3
                    r, g, b = 9, 13, 24
                    # Border neon magenta
                    if x < 6 or x >= w - 6 or y < 6 or y >= h - 6:
                        r = int(236 * bright)
                        g = int(72 * bright)
                        b = int(153 * bright)
                    # Horizontal glowing cyan neon bars ("BAR AZUL" abstract sign)
                    elif 38 <= y <= 54 and 28 <= x <= w - 28:
                        r = int(56 * bright)
                        g = int(189 * bright)
                        b = int(248 * bright)
                    elif 76 <= y <= 88 and 56 <= x <= w - 56:
                        r = int(244 * bright)
                        g = int(114 * bright)
                        b = int(182 * bright)
                    # Moving raindrop streaks
                    if ((x + y // 3 + f * 5) % 41 == 0) and (y % 9 < 5):
                        r = min(255, r + 70)
                        g = min(255, g + 120)
                        b = min(255, b + 160)
                    buf[idx] = r
                    buf[idx + 1] = g
                    buf[idx + 2] = b
            yield bytes(buf)

    encode_rgb_frames_to_webm(w, h, fps, neon_frames(), DEMO_DIR / "assets/video/neon_flicker.webm")

    # 2. drone_scan.webm (320x180, 24fps, 2.5s = 60 frames) — scrubbable drone passing left to right!
    w2, h2, fps2, n2 = 320, 180, 24, 60

    def drone_frames():
        for f in range(n2):
            t = f / (n2 - 1)
            drone_x = int(35 + t * (w2 - 70))
            drone_y = int(42 + 8 * math.sin(t * math.pi * 2))
            buf = bytearray(w2 * h2 * 3)
            for y in range(h2):
                for x in range(w2):
                    idx = (y * w2 + x) * 3
                    # Night sky & skyline
                    r, g, b = 7, 13, 28
                    if y > 135:
                        r, g, b = 12, 20, 38
                    # Volumetric scan cone under drone
                    if y > drone_y + 8:
                        half_w = (y - drone_y) * 0.52
                        if abs(x - drone_x) < half_w:
                            fade = max(0.0, 1.0 - (y - drone_y) / 150.0)
                            r = min(255, r + int(30 * fade))
                            g = min(255, g + int(175 * fade))
                            b = min(255, b + int(230 * fade))
                    # Drone chassis
                    if abs(y - drone_y) <= 7 and abs(x - drone_x) <= 22:
                        r, g, b = 45, 58, 82
                    if abs(y - drone_y) <= 3 and abs(x - drone_x) <= 4:
                        r, g, b = 244, 63, 94
                    # Progress markers at bottom so scrubbing feedback is super obvious
                    if h2 - 8 <= y <= h2 - 4 and x <= int(t * w2):
                        r, g, b = 56, 189, 248
                    buf[idx] = r
                    buf[idx + 1] = g
                    buf[idx + 2] = b
            yield bytes(buf)

    encode_rgb_frames_to_webm(w2, h2, fps2, drone_frames(), DEMO_DIR / "assets/video/drone_scan.webm")


def generate_keypad_widget():
    write_text(
        DEMO_DIR / "assets/widgets/keypad/index.html",
        """<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Sector 7</title>
<style>
  * { box-sizing: border-box }
  html, body { margin: 0; width: 100%; height: 100% }
  body {
    display: grid; justify-items: center;
    font: 600 clamp(11px, 4vmin, 15px)/1.2 ui-monospace, monospace;
    color: #e0f2fe; background: #070d1a;
  }
  .pad {
    width: min(100%, 360px); height: 100%; min-height: 158px;
    background: linear-gradient(140deg, #162740, #081222);
    border: 1px solid #38bdf8; border-radius: 4vmin;
    display: grid; grid-template-rows: auto auto minmax(0, 1fr) auto;
    gap: clamp(2px, 1.6vmin, 8px); padding: clamp(3px, 2vmin, 10px);
  }
  .label { text-align: center; color: #7dd3fc; letter-spacing: .12em }
  .screen {
    display: block; border-radius: .35em; color: #67e8f9;
    background: #020617; border: 1px solid #366089;
    font-size: clamp(15px, 8vmin, 30px); text-align: center;
    letter-spacing: .38em; padding-left: .38em; line-height: 1.45;
  }
  .screen.ok { color: #86efac; border-color: #4ade80 }
  .screen.err { color: #fda4af; border-color: #fb7185 }
  .grid {
    display: grid; grid-template-columns: repeat(3, 1fr);
    grid-template-rows: repeat(4, 1fr); gap: clamp(2px, 1.4vmin, 6px);
  }
  button {
    border: 1px solid #476382; background: #1e324d; border-radius: 1.6vmin;
    color: #fff; padding: 0; min-height: 0; cursor: pointer; touch-action: manipulation;
    font: inherit; font-size: clamp(12px, 6vmin, 21px);
  }
  button:hover:enabled { background: #365579; border-color: #7dd3fc }
  button:focus-visible { outline: 2px solid #fef08a; outline-offset: -3px }
  button:active:enabled { background: #0369a1 }
  button:disabled { opacity: .48; cursor: default }
  .ok-btn { background: #075985; border-color: #38bdf8 }
  .clr-btn { background: #672538; border-color: #fb7185 }
  .footer { display: flex; align-items: center; gap: .45em; min-height: 2.4em }
  .status { flex: 1; overflow-wrap: anywhere }
  .help-btn { font-size: inherit; padding: .5em; color: #bae6fd }
  @media (max-height: 230px), (max-width: 190px) {
    .pad { grid-template-rows: auto minmax(0, 1fr) auto }
    .label { display: none }
    .footer { min-height: 2em }
    .help-btn { padding: .3em }
  }
  @media (max-height: 158px) {
    .pad { min-height: 124px }
    .screen { line-height: 1.1 }
  }
</style>
</head>
<body>
<main class="pad">
  <div id="lbl" class="label"></div>
  <output id="scr" class="screen" aria-atomic="true"></output>
  <div id="grid" class="grid" role="group"></div>
  <div class="footer">
    <div id="st" class="status" role="status" aria-atomic="true"></div>
    <button id="helpBtn" class="help-btn" type="button" aria-controls="st"></button>
  </div>
</main>
<script>
  const defaults = {
    prompt: "CÓDIGO DE ACCESO", unlocked: "Puerta abierta", denied: "Código incorrecto",
    incomplete: "Faltan cifras", clear: "Borrar todo", confirm: "Confirmar código",
    hint_idle: "Cuatro cifras y OK", hint_step1: "Usa la luz UV en la pared",
    hint_step2: "Clave 2049", help_btn: "? Ayuda"
  };
  const hints = ["hint_idle", "hint_step1", "hint_step2"];
  const scr = document.getElementById("scr");
  const lbl = document.getElementById("lbl");
  const st = document.getElementById("st");
  const grid = document.getElementById("grid");
  const helpBtn = document.getElementById("helpBtn");
  const buttons = new Map();
  let strings = { ...defaults };
  let targetCode = "2049";
  let input = "";
  let unlocked = false;
  let typed = false;
  let helpLevel = 0;
  let error = "";

  function send(type, payload) {
    window.parent.postMessage({ cbxBridge: "1.0", type, payload }, "*");
  }

  function render() {
    document.title = lbl.textContent = strings.prompt;
    grid.setAttribute("aria-label", strings.prompt);
    buttons.get("CLR").setAttribute("aria-label", strings.clear);
    buttons.get("OK").setAttribute("aria-label", strings.confirm);
    for (const b of buttons.values()) b.disabled = unlocked;
    helpBtn.hidden = unlocked;
    helpBtn.textContent = strings.help_btn;
    scr.className = "screen" + (unlocked ? " ok" : error ? " err" : "");
    const digits = input.padEnd(targetCode.length, "·");
    scr.textContent = unlocked ? "✓" : digits;
    scr.setAttribute("aria-label", unlocked ? strings.unlocked : digits.split("").join(" "));
    st.textContent = unlocked ? strings.unlocked : strings[error || hints[helpLevel]];
  }

  helpBtn.addEventListener("click", () => {
    typed = false;
    helpLevel = (helpLevel + 1) % hints.length;
    error = "";
    render();
  });

  function press(key) {
    if (unlocked) return;
    if (/^[0-9]$/.test(key) && input.length === targetCode.length) return;
    send("cbx:play_sfx", { src: "assets/audio/keypad_beep.ogg", volume: 0.62 });
    send("cbx:haptic", { pattern: "light_tap" });
    error = "";
    if (key === "CLR") {
      input = "";
    } else if (key === "Backspace") {
      input = input.slice(0, -1);
    } else if (key === "OK") {
      if (input.length < targetCode.length) {
        error = "incomplete";
      } else if (input !== targetCode) {
        error = "denied";
        input = "";
      } else {
        unlocked = true;
        send("cbx:set_state", { key: "door_unlocked", value: true });
        send("cbx:haptic", { pattern: "heavy_impact" });
        send("cbx:complete", { advance: false });
      }
    } else {
      input += key;
    }
    render();
  }

  for (const key of ["1","2","3","4","5","6","7","8","9","CLR","0","OK"]) {
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = key === "CLR" ? "C" : key;
    if (key === "OK") b.className = "ok-btn";
    if (key === "CLR") b.className = "clr-btn";
    b.addEventListener("click", () => { typed = false; press(key); });
    grid.appendChild(b);
    buttons.set(key, b);
  }

  window.addEventListener("keydown", (ev) => {
    if (ev.altKey || ev.metaKey || ev.ctrlKey || ev.isComposing || unlocked) return;
    if (ev.key === "Tab") typed = false;
    let key = ev.key;
    if (key === "Enter") {
      if (!typed && document.activeElement?.tagName === "BUTTON") return;
      key = "OK";
    } else if (key === "Delete") {
      key = "CLR";
    } else if (key !== "Backspace" && !/^[0-9]$/.test(key)) {
      return;
    }
    ev.preventDefault();
    if (ev.repeat) return;
    typed = true;
    press(key);
  });

  window.addEventListener("message", (ev) => {
    const msg = ev.data;
    if (ev.source !== window.parent || msg?.cbxBridge !== "1.0" || msg.type !== "cbx:init") return;
    const p = msg.payload || {};
    const code = String(p.params?.targetCode ?? "");
    if (/^[0-9]{4}$/.test(code)) targetCode = code;
    unlocked = p.state?.door_unlocked === true;
    if (typeof p.locale === "string") document.documentElement.lang = p.locale;
    for (const key of Object.keys(defaults)) {
      const value = p.strings?.["widget.keypad." + key];
      strings[key] = typeof value === "string" && value ? value : defaults[key];
    }
    render();
  });

  render();
</script>
</body>
</html>""",
    )


def generate_manifest_and_locales():
    write_text(
        DEMO_DIR / "comic.yaml",
        """$schema: "../../../schemas/cbx.schema.json"
cbxVersion: "1.0"
id: "org.cbx.demo.neon-rain"
metadata:
  title: "Lluvia de Neón"
  subtitle: "Episodio 1: La Puerta Azul"
  series: "Archivos CBX"
  issueNumber: 1
  creators:
    - name: "Proyecto Abierto CBX"
      role: creator
  releaseDate: "2026-12-19"
  genres: ["sci-fi", "noir", "interactive"]
  summary: "La inspectora Vega recibe una llamada de su propio número. Interroga al testigo, busca la clave del Bar Azul o sube directamente a la azotea."
  coverAsset: "assets/images/cover.svg"
  license: "CC-BY-4.0"

reading:
  direction: ltr
  defaultView: stage
  defaultLocale: es
  locales: ["es", "en"]
  pageAspectRatio: "2:3"

initialState:
  talked_to_witness: false
  hatch_opened: false
  door_unlocked: false
  envelope_opened: false
  via_roof: false

audioTracks:
  - id: "rain_exterior"
    src: "assets/audio/rain_exterior.ogg"
    kind: ambient
    loop: true
    volume: 0.62
    fadeInMs: 1400
    fadeOutMs: 1600
    range:
      from: "s01_p01"
      to: "s01_p04"
  - id: "bar_muffled_rain"
    src: "assets/audio/bar_muffled_rain.ogg"
    kind: ambient
    loop: true
    volume: 0.68
    fadeInMs: 1600
    fadeOutMs: 1400
    condition: { var: via_roof, op: neq, value: true }
    range:
      from: "p02_v01"
      to: "p02_v03"
  - id: "stairs_rain"
    src: "assets/audio/rain_exterior.ogg"
    kind: ambient
    loop: true
    volume: 0.62
    fadeInMs: 850
    fadeOutMs: 850
    condition: { var: via_roof, op: eq, value: true }
    range: { from: "p02_v01", to: "p02_v03" }
  - id: "rooftop_rain"
    src: "assets/audio/rain_exterior.ogg"
    kind: ambient
    loop: true
    volume: 0.62
    fadeInMs: 1200
    fadeOutMs: 1200
    range:
      from: "p02_v04"
      to: "p02_v04"

scenes:
  - id: "s01_alley"
    titleKey: "scene.01.title"
    background: "#060b16"
    atmosphere:
      ambilight: "#0f2942"
      particles: rain
    panels:
      - id: "s01_p01"
        aspectRatio: "16:9"
        layers:
          - id: "alley_bg"
            type: image
            src: "assets/images/s01_p01_bg.svg"
            altSrc:
              sketch: "assets/images/s01_p01_sketch.svg"
            parallaxDepth: -0.25
          - id: "witness_cutout"
            type: image
            src: "assets/images/s01_p01_witness.svg"
            rect: { x: 16, y: 28, w: 22, h: 66 }
            fit: contain
            parallaxDepth: 0.18
          - id: "neon_video"
            type: video
            src: "assets/video/neon_flicker.webm"
            poster: "assets/images/neon_flicker_poster.svg"
            rect: { x: 64, y: 12, w: 28, h: 24 }
            playback: loop
            muted: true
        hotspots:
          - id: "hs_witness"
            shape: layer
            layerId: "witness_cutout"
            rect: { x: 16, y: 28, w: 22, h: 66 }
            visual: glow
            glowColor: "#38bdf8"
            cursor: talk
            labelKey: "hotspot.witness"
            condition: { var: talked_to_witness, op: eq, value: false }
            sfx: "assets/audio/keypad_beep.ogg"
            actions:
              - type: set
                var: "talked_to_witness"
                value: true
        balloons:
          - id: "b_s01_p01_cap"
            textKey: "s01.p01.caption"
            kind: caption
            rect: { x: 4, y: 5, w: 53, h: 17 }
            style: { bgColor: "#caefff", maxFontSize: 28 }
            trigger: immediate
          - id: "b_s01_p01_witness"
            textKey: "s01.p01.witness_line"
            speaker: "Testigo"
            kind: whisper
            rect: { x: 35, y: 37, w: 53, h: 28 }
            tailTip: [30, 48]
            style: { bgColor: "#fce7f3", maxFontSize: 25 }
            trigger: hotspot
            hotspotId: "hs_witness"
            effect: pulse

      - id: "s01_p02"
        aspectRatio: "16:9"
        reveal: cut
        atmosphere:
          ambilight: "#1e1b4b"
          particles: rain
          haptics: heavy_impact
        layers:
          - id: "p02_art"
            type: image
            src: "assets/images/s01_p02.svg"
            altSrc:
              sketch: "assets/images/s01_p02_sketch.svg"
            parallaxDepth: -0.15
        sfx:
          - id: "sfx_thunder"
            src: "assets/audio/thunder_crack.ogg"
            trigger: enter
            volume: 0.85
        balloons:
          - id: "b_s01_p02_sfx"
            textKey: "s01.p02.thunder_sfx"
            kind: sfx
            rect: { x: 56, y: 4, w: 36, h: 18 }
            trigger: immediate
            effect: slam
            style:
              textColor: "#fef08a"
              borderColor: "#0f172a"
              rotation: -6
          - id: "b_s01_p02_vega"
            textKey: "s01.p02.vega_1"
            speaker: "Inspectora Vega"
            kind: speech
            rect: { x: 4, y: 3, w: 48, h: 24 }
            tailTip: [28, 30]
            style: { maxFontSize: 25 }
            trigger: step
            stepIndex: 1
          - id: "b_s01_p02_partner"
            textKey: "s01.p02.partner_2"
            speaker: "Kael"
            kind: shout
            rect: { x: 50, y: 61, w: 47, h: 34 }
            tailTip: [75, 57]
            style: { maxFontSize: 25 }
            trigger: step
            stepIndex: 2
            effect: tremble

      - id: "s01_p03_a"
        beatId: "beat_clue_investigation"
        beatLayout: row
        aspectRatio: "16:9"
        layers:
          - id: "drone_scrub"
            type: video
            src: "assets/video/drone_scan.webm"
            poster: "assets/images/drone_scan_poster.svg"
            playback: scrub
            scrubAxis: x
            muted: true
        balloons:
          - id: "b_s01_p03_scrub"
            textKey: "s01.p03.scrub_hint"
            kind: caption
            rect: { x: 6, y: 6, w: 88, h: 18 }
            style: { bgColor: "#caefff", maxFontSize: 22, align: center }
            trigger: immediate

      - id: "s01_p03_b"
        beatId: "beat_clue_investigation"
        beatLayout: row
        aspectRatio: "16:9"
        layers:
          - id: "uv_flashlight"
            type: interactive_popup
            mechanic: flashlight
            src: "assets/images/wall_dark.svg"
            revealSrc: "assets/images/wall_reveal.svg"
            radius: 22
        balloons:
          - id: "b_s01_p03_flash"
            textKey: "s01.p03.flashlight_hint"
            kind: caption
            rect: { x: 6, y: 6, w: 88, h: 18 }
            style: { bgColor: "#fce7f3", maxFontSize: 22, align: center }
            trigger: immediate

      - id: "s01_p04"
        aspectRatio: "16:9"
        layers:
          - id: "keypad_wall"
            type: image
            src: "assets/images/keypad_bg.svg"
          - id: "keypad_widget"
            type: widget
            entry: "assets/widgets/keypad/index.html"
            poster: "assets/images/keypad_poster.svg"
            rect: { x: 46, y: 12, w: 42, h: 76 }
            allowedStateKeys: ["door_unlocked"]
            params:
              targetCode: "2049"
            condition:
              var: "hatch_opened"
              op: eq
              value: true
          - id: "rusty_hatch"
            type: interactive_popup
            condition: { var: hatch_opened, op: eq, value: false }
            mechanic: slider
            src: "assets/images/hatch_cover.svg"
            rect: { x: 44, y: 10, w: 46, h: 80 }
            axis: x
            fromTransform: { x: 0, y: 0, rotate: 0, scale: 1, opacity: 1 }
            toTransform: { x: -85, y: 0, rotate: -6, scale: 0.96, opacity: 0.25 }
            completeThreshold: 0.8
            sfx: "assets/audio/metal_slide.ogg"
            onCompleteActions:
              - type: set
                var: "hatch_opened"
                value: true
        balloons:
          - id: "b_s01_p04_cap_closed"
            textKey: "s01.p04.caption_closed"
            kind: caption
            rect: { x: 4, y: 8, w: 38, h: 25 }
            style: { bgColor: "#caefff", maxFontSize: 25 }
            trigger: immediate
            condition:
              var: "hatch_opened"
              op: eq
              value: false
          - id: "b_s01_p04_cap_open"
            textKey: "s01.p04.caption_open"
            kind: caption
            rect: { x: 4, y: 8, w: 38, h: 25 }
            style: { bgColor: "#fce7f3", maxFontSize: 25 }
            trigger: immediate
            condition:
              all:
                - { var: "hatch_opened", op: eq, value: true }
                - { var: "door_unlocked", op: eq, value: false }
          - id: "b_s01_p04_cap_unlocked"
            textKey: "s01.p04.caption_unlocked"
            kind: caption
            rect: { x: 4, y: 8, w: 38, h: 25 }
            style: { bgColor: "#a7f3d0", maxFontSize: 25 }
            trigger: immediate
            condition:
              all:
                - { var: "hatch_opened", op: eq, value: true }
                - { var: "door_unlocked", op: eq, value: true }
        choices:
          promptKey: "s01.p04.choice_prompt"
          options:
            - id: "opt_enter_bar"
              labelKey: "choice.enter_bar"
              actions: [{ type: set, var: via_roof, value: false }]
              condition:
                var: "door_unlocked"
                op: eq
                value: true
              goto: "page_02_bar"
            - id: "opt_climb_roof"
              labelKey: "choice.climb_roof"
              actions: [{ type: set, var: via_roof, value: true }]
              goto: "p02_v04"

pages:
  - id: "page_02_bar"
    titleKey: "page.02.title"
    template: manga-4-diagonal
    margin: 2.5
    gutter: 2.0
    background: "#090d16"
    atmosphere:
      ambilight: "#2e1065"
      particles: fog
    panels:
      # Al subir por fuera se ven las escaleras en la página completa. Ni el
      # sobre ni el camarero se pueden descubrir al cambiar la vista.
      - id: "p02_v01"
        slot: 0
        layers:
          - id: "bar_windows"
            type: image
            src: "assets/images/s02_bar_01.svg"
            condition: { var: via_roof, op: neq, value: true }
          - id: "stairs_sign"
            type: video
            src: "assets/video/neon_flicker.webm"
            poster: "assets/images/neon_flicker_poster.svg"
            playback: loop
            muted: true
            condition: { var: via_roof, op: eq, value: true }
        balloons:
          - id: "b_p02_v01"
            textKey: "p02.v01.caption"
            kind: caption
            rect: { x: 4, y: 9, w: 51, h: 26 }
            style: { bgColor: "#caefff", maxFontSize: 24 }
            condition: { var: via_roof, op: neq, value: true }
          - id: "b_stairs"
            textKey: "p02.v01.stairs"
            kind: caption
            rect: { x: 4, y: 8, w: 52, h: 25 }
            style: { bgColor: "#caefff", maxFontSize: 24 }
            condition: { var: via_roof, op: eq, value: true }

      - id: "p02_v02"
        slot: 1
        layers:
          - id: "bar_counter"
            type: image
            src: "assets/images/s02_bar_02.svg"
            condition: { var: via_roof, op: neq, value: true }
          - id: "witness_bonus_layer"
            type: image
            src: "assets/images/s02_bar_witness_bonus.svg"
            rect: { x: 66, y: 16, w: 28, h: 66 }
            fit: contain
            condition:
              all:
                - { var: via_roof, op: neq, value: true }
                - { var: talked_to_witness, op: eq, value: true }
          - id: "stairs_patrol"
            type: video
            src: "assets/video/drone_scan.webm"
            poster: "assets/images/drone_scan_poster.svg"
            playback: once
            muted: true
            condition: { var: via_roof, op: eq, value: true }
        balloons:
          - id: "b_p02_v02_base"
            textKey: "p02.v02.bartender_base"
            speaker: "Camarero"
            kind: speech
            rect: { x: 4, y: 20, w: 38, h: 30 }
            tailTip: [46, 48]
            style: { maxFontSize: 23 }
            condition: { var: via_roof, op: neq, value: true }
          - id: "b_p02_v02_secret"
            textKey: "p02.v02.bartender_secret"
            speaker: "Camarero"
            kind: speech
            rect: { x: 12, y: 54, w: 50, h: 29 }
            tailTip: [51, 53]
            style: { bgColor: "#fce7f3", maxFontSize: 23 }
            trigger: step
            stepIndex: 1
            condition:
              all:
                - { var: via_roof, op: neq, value: true }
                - { var: talked_to_witness, op: eq, value: true }
          - id: "b_patrol"
            textKey: "p02.v02.patrol"
            kind: caption
            rect: { x: 50, y: 14, w: 45, h: 23 }
            style: { bgColor: "#fce7f3", maxFontSize: 24 }
            condition: { var: via_roof, op: eq, value: true }

      - id: "p02_v03"
        slot: 2
        layers:
          - id: "secret_envelope"
            type: interactive_popup
            mechanic: flap
            src: "assets/images/envelope_closed.svg"
            openSrc: "assets/images/envelope_open.svg"
            sfx: "assets/audio/paper_flap.ogg"
            condition: { var: via_roof, op: neq, value: true }
            onCompleteActions:
              - type: set
                var: "envelope_opened"
                value: true
          - id: "witness_envelope_bonus"
            type: image
            src: "assets/images/envelope_witness_note.svg"
            fit: cover
            condition:
              all:
                - { var: via_roof, op: neq, value: true }
                - { var: envelope_opened, op: eq, value: true }
                - { var: talked_to_witness, op: eq, value: true }
          - id: "stairs_below"
            type: image
            src: "assets/images/s01_p01_bg.svg"
            condition: { var: via_roof, op: eq, value: true }
        balloons:
          - id: "b_p02_v03"
            textKey: "p02.v03.flap_hint"
            kind: caption
            rect: { x: 6, y: 13, w: 78, h: 21 }
            style: { bgColor: "#caefff", maxFontSize: 23 }
            condition:
              all:
                - { var: via_roof, op: neq, value: true }
                - { var: envelope_opened, op: eq, value: false }
          - id: "b_file"
            textKey: "p02.v03.file"
            kind: caption
            rect: { x: 5, y: 55, w: 78, h: 22 }
            style: { bgColor: "#caefff", maxFontSize: 22 }
            condition:
              all:
                - { var: via_roof, op: neq, value: true }
                - { var: envelope_opened, op: eq, value: true }
                - { var: talked_to_witness, op: eq, value: false }
          - id: "b_camera"
            textKey: "p02.v03.camera"
            kind: caption
            rect: { x: 5, y: 55, w: 78, h: 22 }
            style: { bgColor: "#fce7f3", maxFontSize: 22 }
            condition:
              all:
                - { var: via_roof, op: neq, value: true }
                - { var: envelope_opened, op: eq, value: true }
                - { var: talked_to_witness, op: eq, value: true }
          - id: "b_below"
            textKey: "p02.v03.below"
            kind: caption
            rect: { x: 6, y: 13, w: 78, h: 21 }
            style: { bgColor: "#caefff", maxFontSize: 22 }
            condition: { var: via_roof, op: eq, value: true }

      - id: "p02_v04"
        slot: 3
        reveal: cut
        atmosphere: { ambilight: "#303477", particles: rain, haptics: light_tap }
        image: "assets/images/s02_rooftop.svg"
        balloons:
          - id: "b_p02_v04"
            textKey: "p02.v04.ending"
            speaker: "Inspectora Vega"
            kind: thought
            rect: { x: 20, y: 13, w: 48, h: 22 }
            tailTip: [38, 39]
            style: { bgColor: "#caefff", maxFontSize: 25 }
          - id: "b_exposed"
            textKey: "p02.v04.exposed"
            kind: caption
            rect: { x: 10, y: 69, w: 85, h: 27 }
            style: { bgColor: "#fce7f3", maxFontSize: 23 }
            trigger: step
            stepIndex: 1
            condition: { var: via_roof, op: eq, value: true }
          - id: "b_sealed"
            textKey: "p02.v04.sealed"
            kind: caption
            rect: { x: 10, y: 69, w: 85, h: 27 }
            style: { bgColor: "#fce7f3", maxFontSize: 23 }
            trigger: step
            stepIndex: 1
            condition:
              all:
                - { var: via_roof, op: neq, value: true }
                - { var: envelope_opened, op: eq, value: false }
          - id: "b_nine"
            textKey: "p02.v04.nine"
            kind: caption
            rect: { x: 10, y: 69, w: 85, h: 27 }
            style: { bgColor: "#fce7f3", maxFontSize: 23 }
            trigger: step
            stepIndex: 1
            condition:
              all:
                - { var: via_roof, op: neq, value: true }
                - { var: envelope_opened, op: eq, value: true }
                - { var: talked_to_witness, op: eq, value: false }
          - id: "b_loop"
            textKey: "p02.v04.loop"
            kind: caption
            rect: { x: 10, y: 69, w: 85, h: 27 }
            style: { bgColor: "#a7f3d0", maxFontSize: 23 }
            trigger: step
            stepIndex: 1
            condition:
              all:
                - { var: via_roof, op: neq, value: true }
                - { var: envelope_opened, op: eq, value: true }
                - { var: talked_to_witness, op: eq, value: true }
""",
    )

    es = {
        "$schema": "../../../../schemas/cbxl.schema.json",
        "cbxLocaleVersion": "1.0",
        "comicId": "org.cbx.demo.neon-rain",
        "locale": "es",
        "label": "Español",
        "direction": "ltr",
        "translator": "Equipo Demo CBX",
        "metadata": {
            "title": "Lluvia de Neón",
            "subtitle": "Episodio 1: La Puerta Azul",
            "summary": "La inspectora Vega recibe una llamada de su propio número. Interroga al testigo, busca la clave del Bar Azul o sube directamente a la azotea.",
        },
        "strings": {
            "scene.01.title": "Callejón del Sector 7",
            "page.02.title": "La llamada",
            "hotspot.witness": "Hablar",
            "s01.p01.caption": "Mi móvil vibró. Llamaban desde mi propio número.",
            "s01.p01.witness_line": "La otra Vega dejó la clave en la pared. Busque la tinta UV.",
            "s01.p02.thunder_sfx": {"text": "¡BRUUUUM!", "fontSizeScale": 1.2},
            "s01.p02.vega_1": "Era mi voz. Me dijo que entrara en el Bar Azul.",
            "s01.p02.partner_2": "¡Vega! ¡Ese dron nos graba!",
            "s01.p03.scrub_hint": "Rebobina el vuelo del dron.",
            "s01.p03.flashlight_hint": "Busca cuatro cifras con la luz UV.",
            "s01.p04.caption_closed": "Desliza la tapa a la izquierda.",
            "s01.p04.caption_open": "Marca la clave de la pared y pulsa OK.",
            "s01.p04.caption_unlocked": "El cerrojo cedió. Alguien me esperaba.",
            "s01.p04.choice_prompt": "¿A quién hago caso?",
            "choice.enter_bar": "Seguir la voz al Bar Azul",
            "choice.climb_roof": "Subir a la azotea por fuera",
            "p02.v01.caption": "Tras el cristal, la lluvia apenas se oía.",
            "p02.v01.stairs": "Subí por la escalera de incendios.",
            "p02.v02.bartender_base": "¿Otra vez, Vega? Te dejaste esto.",
            "p02.v02.bartender_secret": "El de la farola te dejó una nota dentro.",
            "p02.v02.patrol": "El dron subía conmigo.",
            "p02.v03.flap_hint": "Mi letra. Abre el sobre.",
            "p02.v03.file": "Expediente 09. Azotea norte.",
            "p02.v03.camera": "Azotea norte. Doce segundos sin cámara.",
            "p02.v03.below": "Abajo, ni rastro de Kael.",
            "p02.v04.ending": "20:49. Otra vez.",
            "p02.v04.exposed": "El dron habló con mi voz. «Te dije que entraras».",
            "p02.v04.sealed": "Dentro del sobre cerrado vibró otro móvil.",
            "p02.v04.nine": "La cámara me enfocó. «Vega número nueve, localizada».",
            "p02.v04.loop": "Doce segundos. Marqué mi número. «Vega, entra en el Bar Azul».",
            "widget.keypad.prompt": "CÓDIGO DE ACCESO",
            "widget.keypad.unlocked": "Puerta abierta",
            "widget.keypad.denied": "Código incorrecto",
            "widget.keypad.incomplete": "Faltan cifras",
            "widget.keypad.clear": "Borrar todo",
            "widget.keypad.confirm": "Confirmar código",
            "widget.keypad.hint_idle": "Cuatro cifras y OK",
            "widget.keypad.hint_step1": "Usa la luz UV en la pared",
            "widget.keypad.hint_step2": "Clave 2049",
            "widget.keypad.help_btn": "? Ayuda",
        },
    }

    en = {
        "$schema": "../../../../schemas/cbxl.schema.json",
        "cbxLocaleVersion": "1.0",
        "comicId": "org.cbx.demo.neon-rain",
        "locale": "en",
        "label": "English",
        "direction": "ltr",
        "translator": "CBX Demo Team",
        "metadata": {
            "title": "Neon Rain",
            "subtitle": "Episode 1: The Blue Door",
            "summary": "Inspector Vega gets a call from her own number. Question the witness, find the code for Bar Azul or head straight to the roof.",
        },
        "strings": {
            "scene.01.title": "Sector 7 Alley",
            "page.02.title": "The call",
            "hotspot.witness": "Talk",
            "s01.p01.caption": "My phone buzzed. It was my own number.",
            "s01.p01.witness_line": "The other Vega left the code on the wall. Look for UV ink.",
            "s01.p02.thunder_sfx": {"text": "KRAA-KOOM!", "fontSizeScale": 1.15},
            "s01.p02.vega_1": "It was my voice. It told me to go into Bar Azul.",
            "s01.p02.partner_2": "Vega! That drone’s filming us!",
            "s01.p03.scrub_hint": "Rewind the drone’s flight.",
            "s01.p03.flashlight_hint": "Find four digits with the UV light.",
            "s01.p04.caption_closed": "Slide the cover to the left.",
            "s01.p04.caption_open": "Enter the code from the wall and press OK.",
            "s01.p04.caption_unlocked": "The lock clicked. Someone was waiting for me.",
            "s01.p04.choice_prompt": "Who do I trust?",
            "choice.enter_bar": "Follow the voice into Bar Azul",
            "choice.climb_roof": "Take the fire escape to the roof",
            "p02.v01.caption": "Behind the glass, I could barely hear the rain.",
            "p02.v01.stairs": "I took the fire escape.",
            "p02.v02.bartender_base": "Back again, Vega? You left this.",
            "p02.v02.bartender_secret": "The man under the lamp slipped a note inside.",
            "p02.v02.patrol": "The drone rose with me.",
            "p02.v03.flap_hint": "My handwriting. Open the envelope.",
            "p02.v03.file": "File 09. North roof.",
            "p02.v03.camera": "North roof. Camera off for twelve seconds.",
            "p02.v03.below": "Down below, no sign of Kael.",
            "p02.v04.ending": "20:49. Again.",
            "p02.v04.exposed": "The drone spoke in my voice. “I told you to go inside.”",
            "p02.v04.sealed": "Another phone buzzed inside the sealed envelope.",
            "p02.v04.nine": "The camera locked on to me. “Vega number nine located.”",
            "p02.v04.loop": "Twelve seconds. I dialled my number. “Vega, go into Bar Azul.”",
            "widget.keypad.prompt": "ACCESS CODE",
            "widget.keypad.unlocked": "Door unlocked",
            "widget.keypad.denied": "Wrong code",
            "widget.keypad.incomplete": "More digits needed",
            "widget.keypad.clear": "Clear all",
            "widget.keypad.confirm": "Confirm code",
            "widget.keypad.hint_idle": "Four digits then OK",
            "widget.keypad.hint_step1": "Use UV on the wall",
            "widget.keypad.hint_step2": "Code 2049",
            "widget.keypad.help_btn": "? Help",
        },
    }

    fr = {
        "$schema": "../../../schemas/cbxl.schema.json",
        "cbxLocaleVersion": "1.0",
        "comicId": "org.cbx.demo.neon-rain",
        "locale": "fr",
        "label": "Français (Pack .cbxl)",
        "direction": "ltr",
        "translator": "Traduction Communautaire CBX",
        "metadata": {
            "title": "Pluie de Néon",
            "subtitle": "Épisode 1 : La Porte Bleue",
            "summary": "L’inspectrice Vega reçoit un appel de son propre numéro. Interrogez le témoin, trouvez le code du Bar Azul ou montez directement sur le toit.",
        },
        "strings": {
            "scene.01.title": "Ruelle du secteur 7",
            "page.02.title": "L’appel",
            "hotspot.witness": "Parler",
            "s01.p01.caption": "Mon portable a vibré. C’était mon propre numéro.",
            "s01.p01.witness_line": "L’autre Vega a laissé le code sur le mur. Cherchez l’encre UV.",
            "s01.p02.thunder_sfx": {"text": "BROUUM !", "fontSizeScale": 1.15},
            "s01.p02.vega_1": "C’était ma voix. Elle me disait d’entrer au Bar Azul.",
            "s01.p02.partner_2": "Vega ! Ce drone nous filme !",
            "s01.p03.scrub_hint": "Remontez le vol du drone.",
            "s01.p03.flashlight_hint": "Cherchez quatre chiffres aux UV.",
            "s01.p04.caption_closed": "Faites glisser la plaque vers la gauche.",
            "s01.p04.caption_open": "Tapez le code du mur puis OK.",
            "s01.p04.caption_unlocked": "Un déclic. Quelqu’un m’attendait.",
            "s01.p04.choice_prompt": "À qui me fier ?",
            "choice.enter_bar": "Suivre la voix au Bar Azul",
            "choice.climb_roof": "Grimper sur le toit par l’extérieur",
            "p02.v01.caption": "Derrière la vitre, la pluie se faisait discrète.",
            "p02.v01.stairs": "J’ai pris l’escalier de secours.",
            "p02.v02.bartender_base": "Déjà de retour, Vega ? Tu as oublié ça.",
            "p02.v02.bartender_secret": "L’homme sous le réverbère a glissé un mot dedans.",
            "p02.v02.patrol": "Le drone montait avec moi.",
            "p02.v03.flap_hint": "Mon écriture. Ouvrez l’enveloppe.",
            "p02.v03.file": "Dossier 09. Toit nord.",
            "p02.v03.camera": "Toit nord. Caméra coupée douze secondes.",
            "p02.v03.below": "En bas, plus aucune trace de Kael.",
            "p02.v04.ending": "20 h 49. Encore.",
            "p02.v04.exposed": "Le drone avait ma voix. « Je t’avais dit d’entrer. »",
            "p02.v04.sealed": "Un autre portable a vibré dans l’enveloppe scellée.",
            "p02.v04.nine": "La caméra m’a repérée. « Vega numéro neuf localisée. »",
            "p02.v04.loop": "Douze secondes. J’ai composé mon numéro. « Vega, entre au Bar Azul. »",
            "widget.keypad.prompt": "CODE D’ACCÈS",
            "widget.keypad.unlocked": "Porte ouverte",
            "widget.keypad.denied": "Code incorrect",
            "widget.keypad.incomplete": "Code incomplet",
            "widget.keypad.clear": "Tout effacer",
            "widget.keypad.confirm": "Valider le code",
            "widget.keypad.hint_idle": "Quatre chiffres puis OK",
            "widget.keypad.hint_step1": "Éclairez le mur aux UV",
            "widget.keypad.hint_step2": "Code 2049",
            "widget.keypad.help_btn": "? Aide",
        },
    }

    write_text(DEMO_DIR / "locales/es.json", json.dumps(es, indent=2, ensure_ascii=False))
    write_text(DEMO_DIR / "locales/en.json", json.dumps(en, indent=2, ensure_ascii=False))
    write_text(FR_PACK_DIR / "locale.json", json.dumps(fr, indent=2, ensure_ascii=False))


def main():
    ensure_dirs()
    generate_svgs()
    generate_audio()
    generate_videos()
    generate_keypad_widget()
    generate_manifest_and_locales()
    print(f"Generated CBX v1.0 demo comic at {DEMO_DIR}")
    print(f"Generated French .cbxl source at {FR_PACK_DIR}")


if __name__ == "__main__":
    main()
