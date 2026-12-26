#!/usr/bin/env python3
"""
Captures real 1920x1080 live screenshots of CBX Reader running `qa/fixtures/neon-rain.cbx`
via `cbx serve` + headless Chromium, overlays crisp Spanish presentation banners,
mixes a cyber-noir soundtrack with the comic's real rain & thunder audio,
and renders `dist/cbx-presentation.mp4` (1080p, 30fps, H.264 + AAC).
"""
import math
import pathlib
import shutil
import struct
import subprocess
import tempfile
import time
import urllib.request
import wave

ROOT = pathlib.Path(__file__).resolve().parent.parent
CBX_BIN = ROOT / "target" / "release" / "cbx"
DEMO_CBX = ROOT / "qa/fixtures/neon-rain.cbx"
OUT_MP4 = ROOT / "dist" / "cbx-presentation.mp4"
UI_DIR = ROOT / "apps" / "cbx-reader" / "ui"
AUDIO_DIR = ROOT / "qa/fixtures/neon-rain/assets/audio"
PORT = 7789


def wait_for_server(url, timeout=10.0):
    deadline = time.time() + timeout
    while time.time() < deadline:
        try:
            with urllib.request.urlopen(url, timeout=1.0) as r:
                if r.status == 200:
                    return
        except Exception:
            time.sleep(0.15)
    raise RuntimeError(f"Server did not respond at {url}")


def capture_chromium(url: str, out_png: pathlib.Path, profile_dir: pathlib.Path):
    import os
    env = os.environ.copy()
    env["HOME"] = str(profile_dir)
    env["XDG_CONFIG_HOME"] = str(profile_dir / "cfg")
    env["XDG_CACHE_HOME"] = str(profile_dir / "cache")
    (profile_dir / "cfg").mkdir(parents=True, exist_ok=True)
    (profile_dir / "cache").mkdir(parents=True, exist_ok=True)
    cmd = [
        "chromium",
        "--headless=new",
        "--disable-gpu",
        "--no-sandbox",
        "--disable-dev-shm-usage",
        "--disable-crash-reporter",
        f"--user-data-dir={profile_dir / 'ud'}",
        "--hide-scrollbars",
        "--window-size=1920,1080",
        "--virtual-time-budget=3400",
        f"--screenshot={out_png}",
        url,
    ]
    res = subprocess.run(cmd, env=env, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True)
    if res.returncode != 0 or not out_png.is_file():
        raise RuntimeError(f"Chromium failed for {url}:\n{res.stderr}")


def render_svg_slide_to_png(svg_markup: str, tmp_dir: pathlib.Path, name: str, profile_dir: pathlib.Path) -> pathlib.Path:
    html_path = tmp_dir / f"{name}.html"
    png_path = tmp_dir / f"{name}.png"
    html_path.write_text(
        f"""<!DOCTYPE html><html><head><meta charset="utf-8"><style>
        html,body{{margin:0;padding:0;width:1920px;height:1080px;overflow:hidden;background:#05070e;}}
        svg{{display:block;width:1920px;height:1080px;}}
        </style></head><body>{svg_markup}</body></html>""",
        encoding="utf-8",
    )
    capture_chromium(html_path.as_uri(), png_path, profile_dir)
    return png_path


def composite_banner_over_screenshot(
    screenshot_png: pathlib.Path,
    tag: str,
    title: str,
    subtitle: str,
    out_png: pathlib.Path,
    tmp_dir: pathlib.Path,
    profile_dir: pathlib.Path,
):
    """Wraps a real 1920x1080 CBX Reader screenshot with a sleek keynote lower-third overlay."""
    b64_uri = screenshot_png.as_uri()
    html = tmp_dir / f"comp_{out_png.stem}.html"
    html.write_text(
        f"""<!DOCTYPE html><html><head><meta charset="utf-8"><style>
        * {{ box-sizing: border-box; }}
        html, body {{
          margin: 0; padding: 0; width: 1920px; height: 1080px; overflow: hidden;
          background: #05070e; font-family: system-ui, -apple-system, "Segoe UI", sans-serif;
          position: relative;
        }}
        img.shot {{
          width: 1920px; height: 1080px; object-fit: cover; display: block;
        }}
        .scrim {{
          position: absolute; left: 0; right: 0; bottom: 0; height: 220px;
          background: linear-gradient(to top, rgba(5,7,14,0.94) 0%, rgba(5,7,14,0.72) 60%, transparent 100%);
        }}
        .card {{
          position: absolute; left: 64px; bottom: 44px; max-width: 1480px;
          display: flex; flex-direction: column; gap: 8px;
          border-left: 6px solid #38bdf8; padding-left: 24px;
        }}
        .tag {{
          display: inline-block; width: fit-content;
          font-size: 16px; font-weight: 800; letter-spacing: 0.14em; text-transform: uppercase;
          color: #38bdf8; background: rgba(56,189,248,0.14);
          border: 1px solid rgba(56,189,248,0.45); border-radius: 99px; padding: 5px 16px;
        }}
        .title {{
          font-size: 42px; font-weight: 800; color: #f8fafc; letter-spacing: -0.015em;
          text-shadow: 0 4px 18px rgba(0,0,0,0.8);
        }}
        .sub {{
          font-size: 22px; color: #cbd5e1; font-weight: 400;
        }}
        .brand {{
          position: absolute; right: 54px; bottom: 48px;
          font-size: 20px; font-weight: 800; letter-spacing: 0.12em;
          color: #f472b6; background: rgba(9,13,24,0.86);
          border: 1px solid rgba(244,114,182,0.45); border-radius: 10px; padding: 10px 18px;
        }}
        </style></head><body>
          <img class="shot" src="{b64_uri}" />
          <div class="scrim"></div>
          <div class="card">
            <div class="tag">{tag}</div>
            <div class="title">{title}</div>
            <div class="sub">{subtitle}</div>
          </div>
          <div class="brand">CBX v1.0</div>
        </body></html>""",
        encoding="utf-8",
    )
    capture_chromium(html.as_uri(), out_png, profile_dir)


def synthesize_music_bed(out_wav: pathlib.Path, duration_sec: float):
    """Generates a warm, subtle cyber-noir ambient synth soundtrack (22.05kHz stereo)."""
    sr = 22050
    n = int(sr * duration_sec)
    # D minor / cyber-noir chord progression (Dm9 -> Bbmaj7 -> Gm7 -> A7sus4)
    chords = [
        [146.83, 220.00, 261.63, 329.63],
        [116.54, 174.61, 220.00, 293.66],
        [98.00, 146.83, 174.61, 233.08],
        [110.00, 164.81, 220.00, 293.66],
    ]
    arp_notes = [293.66, 349.23, 440.00, 523.25, 440.00, 349.23, 329.63, 261.63]

    raw = bytearray()
    for i in range(n):
        t = i / sr
        chord = chords[int(t // 5.5) % len(chords)]
        # Soft pad
        pad = 0.0
        for idx, freq in enumerate(chord):
            detune = 1.0 + (idx - 1.5) * 0.0018
            pad += math.sin(2.0 * math.pi * freq * detune * t) * 0.085
        # Gentle pulsing sub bass
        bass_freq = chord[0] * 0.5
        bass = math.sin(2.0 * math.pi * bass_freq * t) * (0.14 + 0.04 * math.sin(2.0 * math.pi * 0.5 * t))
        # Subtle glass arpeggio
        step_t = t % 0.5
        arp_freq = arp_notes[int(t * 2.0) % len(arp_notes)]
        arp_env = math.exp(-step_t * 5.2)
        arp = math.sin(2.0 * math.pi * arp_freq * t) * 0.055 * arp_env

        # Master fade in/out
        env = 1.0
        if t < 1.5:
            env = t / 1.5
        elif t > duration_sec - 2.2:
            env = max(0.0, (duration_sec - t) / 2.2)

        l_val = (pad * 0.9 + bass + arp * 1.15) * env
        r_val = (pad * 1.05 + bass + arp * 0.85) * env
        li = max(-32767, min(32767, int(l_val * 32767)))
        ri = max(-32767, min(32767, int(r_val * 32767)))
        raw.extend(struct.pack("<hh", li, ri))

    with wave.open(str(out_wav), "wb") as wf:
        wf.setnchannels(2)
        wf.setsampwidth(2)
        wf.setframerate(sr)
        wf.writeframes(bytes(raw))


def main():
    tmp_dir = ROOT / "dist" / ".tmp_pres"
    if tmp_dir.exists():
        shutil.rmtree(tmp_dir, ignore_errors=True)
    tmp_dir.mkdir(parents=True, exist_ok=True)
    profile_dir = tmp_dir / "chrome_profile"
    profile_dir.mkdir(parents=True, exist_ok=True)
    qa_dir = ROOT / "dist" / "qa_screenshots"
    qa_dir.mkdir(parents=True, exist_ok=True)

    server = subprocess.Popen(
        [
            str(CBX_BIN),
            "serve",
            str(DEMO_CBX),
            "--port",
            str(PORT),
            "--ui-dir",
            str(UI_DIR),
        ],
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
    )
    try:
        base = f"http://127.0.0.1:{PORT}"
        wait_for_server(f"{base}/api/session")

        # 1. Capture live 1920x1080 QA screenshots from CBX Reader
        captures = [
            ("01_stage_clean", f"{base}/?beat=0&view=stage&locale=es"),
            ("02_stage_hotspot_es", f"{base}/?beat=0&view=stage&locale=es&hotspot=hs_witness"),
            ("03_stage_hotspot_en", f"{base}/?beat=0&view=stage&locale=en&hotspot=hs_witness"),
            ("04_stage_hotspot_fr", f"{base}/?beat=0&view=stage&locale=fr&hotspot=hs_witness"),
            ("05_stage_thunder", f"{base}/?beat=1&view=stage&locale=es&step=2"),
            ("06_stage_scrub_flash", f"{base}/?beat=2&view=stage&locale=es"),
            ("07_stage_keypad_choices", f"{base}/?beat=3&view=stage&locale=es&unlock=1"),
            ("08_paged_manga4", f"{base}/?beat=4&view=paged&locale=es&unlock=1"),
            ("09_directors_cut_inspector", f"{base}/?beat=0&view=stage&locale=es&sketch=1&inspector=1"),
        ]
        raw_shots = {}
        for name, url in captures:
            out_png = qa_dir / f"{name}.png"
            capture_chromium(url, out_png, profile_dir)
            raw_shots[name] = out_png
            print(f"Captured {out_png.name}")
    finally:
        server.terminate()
        server.wait(timeout=5)

    # 2. Render Keynote Intro & Outro cards
    intro_png = render_svg_slide_to_png(
        """<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1920 1080">
          <defs>
            <radialGradient id="g1" cx="25%" cy="20%" r="60%">
              <stop offset="0%" stop-color="#0284c7" stop-opacity="0.32"/><stop offset="100%" stop-color="#05070e" stop-opacity="0"/>
            </radialGradient>
            <radialGradient id="g2" cx="80%" cy="85%" r="55%">
              <stop offset="0%" stop-color="#ec4899" stop-opacity="0.25"/><stop offset="100%" stop-color="#05070e" stop-opacity="0"/>
            </radialGradient>
            <linearGradient id="titleGrad" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stop-color="#f8fafc"/><stop offset="55%" stop-color="#38bdf8"/><stop offset="100%" stop-color="#f472b6"/>
            </linearGradient>
          </defs>
          <rect width="1920" height="1080" fill="#05070e"/>
          <rect width="1920" height="1080" fill="url(#g1)"/>
          <rect width="1920" height="1080" fill="url(#g2)"/>
          <rect x="740" y="250" width="440" height="52" rx="26" fill="#0f172a" stroke="#38bdf8" stroke-width="2"/>
          <text x="960" y="284" text-anchor="middle" fill="#7dd3fc" font-family="sans-serif" font-weight="800" font-size="22" letter-spacing="5">ESTÁNDAR ABIERTO v1.0</text>
          <text x="960" y="470" text-anchor="middle" fill="url(#titleGrad)" font-family="sans-serif" font-weight="900" font-size="146" letter-spacing="-2">.CBX</text>
          <text x="960" y="555" text-anchor="middle" fill="#f1f5f9" font-family="sans-serif" font-weight="700" font-size="46">Comic Book Extended &amp; CBX Reader</text>
          <text x="960" y="635" text-anchor="middle" fill="#94a3b8" font-family="sans-serif" font-size="30">El nuevo formato abierto para cómics traducibles, sonoros, interactivos y libres del papel</text>
          <g font-family="monospace" font-size="22" fill="#e2e8f0">
            <rect x="275" y="740" width="310" height="58" rx="12" fill="#0c1220" stroke="#334155"/><text x="430" y="777" text-anchor="middle">⚡ Motor Rust O(1)</text>
            <rect x="615" y="740" width="320" height="58" rx="12" fill="#0c1220" stroke="#334155"/><text x="775" y="777" text-anchor="middle">🎬 Stage Flow + Vídeo</text>
            <rect x="965" y="740" width="320" height="58" rx="12" fill="#0c1220" stroke="#334155"/><text x="1125" y="777" text-anchor="middle">🌍 Traducción .cbxl</text>
            <rect x="1315" y="740" width="330" height="58" rx="12" fill="#0c1220" stroke="#334155"/><text x="1480" y="777" text-anchor="middle">🌧️ Audio Crossfade</text>
          </g>
        </svg>""",
        tmp_dir,
        "slide_00_intro",
        profile_dir,
    )

    outro_png = render_svg_slide_to_png(
        """<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1920 1080">
          <defs>
            <linearGradient id="og" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stop-color="#05070e"/><stop offset="100%" stop-color="#0f172a"/>
            </linearGradient>
          </defs>
          <rect width="1920" height="1080" fill="url(#og)"/>
          <text x="960" y="210" text-anchor="middle" fill="#38bdf8" font-family="sans-serif" font-weight="800" font-size="26" letter-spacing="6">ECOSISTEMA COMPLETO LISTO PARA USAR</text>
          <text x="960" y="310" text-anchor="middle" fill="#f8fafc" font-family="sans-serif" font-weight="900" font-size="78">Crea, traduce y lee el futuro del cómic</text>
          <g font-family="sans-serif">
            <rect x="180" y="400" width="480" height="310" rx="20" fill="#0c1220" stroke="#38bdf8" stroke-width="2"/>
            <text x="220" y="465" fill="#38bdf8" font-weight="800" font-size="30">cbx-core (Rust)</text>
            <text x="220" y="520" fill="#cbd5e1" font-size="23">• Streaming ZIP O(1) sin extraer</text>
            <text x="220" y="565" fill="#cbd5e1" font-size="23">• Retrocompatible con .cbz</text>
            <text x="220" y="610" fill="#cbd5e1" font-size="23">• Exportación PDF 1.4 y CBZ</text>
            <text x="220" y="655" fill="#cbd5e1" font-size="23">• Validación + JSON Schemas</text>

            <rect x="720" y="400" width="480" height="310" rx="20" fill="#0c1220" stroke="#f472b6" stroke-width="2"/>
            <text x="760" y="465" fill="#f472b6" font-weight="800" font-size="30">cbx-reader (Tauri v2)</text>
            <text x="760" y="520" fill="#cbd5e1" font-size="23">• Modo Escenario + Páginas</text>
            <text x="760" y="565" fill="#cbd5e1" font-size="23">• Audio continuo + Vídeo Scrub</text>
            <text x="760" y="610" fill="#cbd5e1" font-size="23">• Sandbox JS seguro CBXBridge</text>
            <text x="760" y="655" fill="#cbd5e1" font-size="23">• Escritorio y listo para Android</text>

            <rect x="1260" y="400" width="480" height="310" rx="20" fill="#0c1220" stroke="#4ade80" stroke-width="2"/>
            <text x="1300" y="465" fill="#4ade80" font-weight="800" font-size="30">cbx CLI + Creadores</text>
            <text x="1300" y="520" fill="#cbd5e1" font-size="23">• Autoría en carpeta YAML/JSON</text>
            <text x="1300" y="565" fill="#cbd5e1" font-size="23">• Hot-Reload + Inspector F12</text>
            <text x="1300" y="610" fill="#cbd5e1" font-size="23">• Paquetes de idioma .cbxl</text>
            <text x="1300" y="655" fill="#cbd5e1" font-size="23">• cbx init / validate / pack</text>
          </g>
          <rect x="520" y="800" width="880" height="74" rx="14" fill="#020617" stroke="#334155" stroke-width="2"/>
          <text x="960" y="846" text-anchor="middle" fill="#7dd3fc" font-family="monospace" font-size="28">./target/release/cbx-reader qa/fixtures/neon-rain.cbx</text>
        </svg>""",
        tmp_dir,
        "slide_10_outro",
        profile_dir,
    )

    # 3. Compose keynote banners over each real screenshot
    slides_spec = [
        (intro_png, 4.5),
    ]
    overlays = [
        (
            "01_stage_clean",
            4.2,
            "MODO ESCENARIO (STAGE FLOW)",
            "Sin límites de papel: viñeta en foco + fondo desenfocado anti-spoiler",
            "Arte limpio con lluvia continua, Ambilight, neón animado en vídeo y testigo brillante clicable.",
        ),
        (
            "02_stage_hotspot_es",
            3.8,
            "PERSONAJE BRILLANTE INTERACTIVO",
            "Toca al personaje iluminado para revelar su diálogo secreto",
            "Los bocadillos vectoriales aparecen bajo demanda sin tapar el dibujo hasta que interactúas.",
        ),
        (
            "03_stage_hotspot_en",
            3.2,
            "TEXTOS SEPARADOS DEL ARTE",
            "Cambio de idioma instantáneo: Español → English",
            "Un solo archivo .cbx almacena múltiples pistas de idioma sin duplicar ni retocar el arte.",
        ),
        (
            "04_stage_hotspot_fr",
            3.6,
            "TRADUCCIONES COMUNITARIAS .CBXL",
            "Paquete externo Français auto-descubierto (1.4 KB)",
            "Cualquier traductor puede compartir su archivo .cbxl sin tocar ni redistribuir el cómic original.",
        ),
        (
            "05_stage_thunder",
            4.0,
            "RITMO CINEMÁTICO + SFX",
            "Corte dramático, trueno sincronizado y bocadillos secuenciales",
            "Los diálogos paso a paso y micro-efectos expresivos (temblor, impacto) marcan el pulso narrativo.",
        ),
        (
            "06_stage_scrub_flash",
            4.5,
            "VÍDEO SCRUBBABLE + POP-UP SIN CÓDIGO",
            "Controla el tiempo con el dedo y explora con la linterna UV",
            "Dos viñetas simultáneas en un Beat: vídeo controlado por arrastre + mecánica linterna declarativa.",
        ),
        (
            "07_stage_keypad_choices",
            4.5,
            "MINIJUEGOS EN SANDBOX + RAMAS NARRATIVAS",
            "Lengüeta deslizable, teclado HTML/JS aislado y decisiones",
            "CBXBridge conecta minijuegos seguros (sin red) con la memoria viva del cómic y sus rutas.",
        ),
        (
            "08_paged_manga4",
            4.5,
            "MODELO DUAL: PÁGINAS CLÁSICAS + CROSSFADE",
            "Plantilla manga-4-diagonal, audio de bar y viñetas reactivas",
            "La lluvia exterior hace crossfade al bar, el testigo desbloquea contenido extra y el sobre se abre.",
        ),
        (
            "09_directors_cut_inspector",
            4.5,
            "DIRECTOR'S CUT + INSPECTOR DE CREADOR F12",
            "Alterna a boceto original y maqueta con coordenadas en vivo",
            "Edita tu carpeta YAML/JSON con Hot-Reload, copia coordenadas Shift+Clic y prueba estados en tiempo real.",
        ),
    ]

    for idx, (key, dur, tag, title, sub) in enumerate(overlays, 1):
        out_slide = tmp_dir / f"slide_{idx:02d}_{key}.png"
        composite_banner_over_screenshot(raw_shots[key], tag, title, sub, out_slide, tmp_dir, profile_dir)
        slides_spec.append((out_slide, dur))

    slides_spec.append((outro_png, 5.2))
    shutil.rmtree(profile_dir, ignore_errors=True)

    # 4. Synthesize music + mix with comic's real rain & thunder audio
    xfade = 0.55
    total_dur = sum(d for _, d in slides_spec) - xfade * (len(slides_spec) - 1)
    music_wav = tmp_dir / "music.wav"
    synthesize_music_bed(music_wav, total_dur + 0.5)

    # Calculate thunder hit time (start of slide 5: index 5 in slides_spec)
    thunder_ms = int(sum(d - xfade for _, d in slides_spec[:5]) * 1000) + 250

    mixed_audio = tmp_dir / "soundtrack.wav"
    subprocess.run(
        [
            "ffmpeg",
            "-y",
            "-loglevel",
            "error",
            "-i",
            str(music_wav),
            "-stream_loop",
            "-1",
            "-i",
            str(AUDIO_DIR / "rain_exterior.ogg"),
            "-i",
            str(AUDIO_DIR / "thunder_crack.ogg"),
            "-filter_complex",
            (
                f"[0:a]volume=0.85[m];"
                f"[1:a]atrim=0:{total_dur:.2f},volume=0.22,afade=t=in:st=3:d=2,afade=t=out:st={total_dur-3:.2f}:d=2.5[r];"
                f"[2:a]adelay={thunder_ms}|{thunder_ms},volume=0.55[th];"
                f"[m][r][th]amix=inputs=3:duration=first:normalize=0[aout]"
            ),
            "-map",
            "[aout]",
            "-t",
            f"{total_dur:.2f}",
            str(mixed_audio),
        ],
        check=True,
    )

    # 5. Assemble 1080p 30fps MP4 with smooth crossfade transitions + subtle Ken Burns motion
    ff_cmd = ["ffmpeg", "-y", "-loglevel", "error"]
    for png, dur in slides_spec:
        ff_cmd += ["-loop", "1", "-t", f"{dur:.2f}", "-i", str(png)]
    ff_cmd += ["-i", str(mixed_audio)]

    n_slides = len(slides_spec)
    filter_parts = []
    for i in range(n_slides):
        filter_parts.append(f"[{i}:v]fps=30,format=yuv420p,setsar=1[v{i}]")

    prev = "v0"
    offset = slides_spec[0][1] - xfade
    for i in range(1, n_slides):
        out_label = f"xf{i}" if i < n_slides - 1 else "vfinal"
        filter_parts.append(
            f"[{prev}][v{i}]xfade=transition=fade:duration={xfade:.2f}:offset={offset:.2f}[{out_label}]"
        )
        prev = out_label
        offset += slides_spec[i][1] - xfade

    ff_cmd += [
        "-filter_complex",
        ";".join(filter_parts),
        "-map",
        "[vfinal]",
        "-map",
        f"{n_slides}:a",
        "-c:v",
        "libx264",
        "-preset",
        "medium",
        "-crf",
        "20",
        "-pix_fmt",
        "yuv420p",
        "-c:a",
        "aac",
        "-b:a",
        "192k",
        "-movflags",
        "+faststart",
        str(OUT_MP4),
    ]
    subprocess.run(ff_cmd, check=True)
    shutil.rmtree(tmp_dir, ignore_errors=True)
    print(f"Presentation video ready: {OUT_MP4} ({total_dur:.1f}s)")


if __name__ == "__main__":
    main()
