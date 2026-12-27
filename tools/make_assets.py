"""Draws the pictures in this README.

    python3 tools/make_assets.py

Reads data/commit-days.json and data/wordmark.json and writes assets/*.svg, each in a light
and a dark version. Nothing here talks to the network or to the private repo.
"""
import json, datetime as dt, html
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA, OUT = ROOT / "data", ROOT / "assets"
OUT.mkdir(exist_ok=True)

ORANGE = "#FF6A1F"
THEMES = {
    "light": dict(bg="#FAFAF7", card="#FFFFFF", line="#E6E3DC", ink="#19191F", muted="#62626C",
                  faint="#8A8A92", tint="#FFF1E8", empty="#EEECE6",
                  ramp=["#FFD9C2", "#FFB085", "#FF8A4C", ORANGE]),
    "dark": dict(bg="#10100F", card="#181816", line="#2C2B28", ink="#F2F2EF", muted="#B5B4B1",
                 faint="#8C8B88", tint="#2A1A10", empty="#1F1E1C",
                 ramp=["#5A2E16", "#8F4519", "#C9561C", ORANGE]),
}
SANS = "ui-sans-serif, -apple-system, 'Segoe UI', Helvetica, Arial, sans-serif"
MONO = "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace"
STILL = "@media (prefers-reduced-motion: reduce) { * { animation: none !important; opacity: 1 !important; transform: none !important; stroke-dashoffset: 0 !important; } }"


def esc(s):
    return html.escape(s, quote=True)


def write(name, svg):
    (OUT / name).write_text(svg.strip() + "\n", encoding="utf-8")


# ---------- hero ----------
def hero(t, mark):
    w, h = 1200, 440
    s = 0.30  # wordmark is 2010 x 320
    as_path, w1, w2, dot = mark["as"], mark["w1"], mark["w2"], mark["dot"]
    sw = mark["stroke"]
    m = mark["mark"]
    return f"""
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w} {h}" width="{w}" height="{h}" role="img" aria-label="asweare. I built a social app from the first screen to the server. The app's code is private.">
<style>
  .as {{ opacity: 0; animation: up .7s ease-out .1s forwards; }}
  .w {{ stroke-dasharray: 1; stroke-dashoffset: 1; animation: draw 1.1s ease-in-out .5s forwards; }}
  .w2 {{ animation-delay: .8s; }}
  .dot {{ transform: translateY(-260px); animation: drop 1.2s cubic-bezier(.3,.0,.4,1) 1.5s forwards; }}
  .fade {{ opacity: 0; animation: up .8s ease-out forwards; }}
  .head {{ transform-box: fill-box; transform-origin: center; animation: bob 2.6s ease-in-out 3s infinite; }}
  .head2 {{ animation-delay: 3.3s; }}
  @keyframes up {{ from {{ opacity: 0; transform: translateY(12px); }} to {{ opacity: 1; transform: none; }} }}
  @keyframes draw {{ to {{ stroke-dashoffset: 0; }} }}
  @keyframes drop {{ 0% {{ transform: translateY(-260px); }} 60% {{ transform: translateY(0); }} 72% {{ transform: translateY(-40px); }} 84% {{ transform: translateY(0); }} 92% {{ transform: translateY(-10px); }} 100% {{ transform: translateY(0); }} }}
  @keyframes bob {{ 0%, 100% {{ transform: translateY(0); }} 20% {{ transform: translateY(-6px) rotate(-8deg); }} 40% {{ transform: translateY(0); }} }}
  {STILL}
</style>
<rect x="1" y="1" width="{w-2}" height="{h-2}" rx="28" fill="{t['bg']}" stroke="{t['line']}" stroke-width="2"/>
<g transform="translate(72 74) scale({s})">
  <path class="as" d="{as_path}" fill="{t['ink']}"/>
  <path class="w" pathLength="1" d="{w1}" fill="none" stroke="{t['ink']}" stroke-width="{sw}" stroke-linecap="round" stroke-linejoin="round"/>
  <path class="w w2" pathLength="1" d="{w2}" fill="none" stroke="{t['ink']}" stroke-width="{sw}" stroke-linecap="round" stroke-linejoin="round"/>
  <circle class="dot" cx="{dot[0]}" cy="{dot[1]}" r="{dot[2]}" fill="{ORANGE}"/>
</g>
<g class="fade" style="animation-delay:2.3s" font-family="{SANS}">
  <text x="72" y="236" font-size="34" font-weight="700" fill="{t['ink']}">I built a social app from the first screen</text>
  <text x="72" y="278" font-size="34" font-weight="700" fill="{t['ink']}">to the server.</text>
  <text x="72" y="320" font-size="19" fill="{t['muted']}">Flutter · TypeScript · PostgreSQL · AWS · and an AI planner called V</text>
</g>
<g class="fade" style="animation-delay:2.7s">
  <rect x="72" y="348" width="560" height="46" rx="23" fill="{t['tint']}" stroke="{ORANGE}" stroke-opacity=".45"/>
  <g transform="translate(94 359)" fill="none" stroke="{ORANGE}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">
    <rect x="1" y="10" width="20" height="15" rx="3"/><path d="M5 10V7a6 6 0 0 1 12 0v3"/>
  </g>
  <text x="128" y="378" font-family="{MONO}" font-size="16" fill="{t['ink']}">the app's code is private. the work isn't.</text>
</g>
<g transform="translate(860 120) scale(2.4)">
  <path d="{m['w1']}" fill="none" stroke="{t['ink']}" stroke-width="{m['stroke']}" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="{m['w2']}" fill="none" stroke="{t['ink']}" stroke-width="{m['stroke']}" stroke-linecap="round" stroke-linejoin="round"/>
  <circle class="head" cx="{m['h1'][0]}" cy="{m['h1'][1]}" r="{m['h1'][2]}" fill="{ORANGE}"/>
  <circle class="head head2" cx="{m['h2'][0]}" cy="{m['h2'][1]}" r="{m['h2'][2]}" fill="{ORANGE}"/>
</g>
<text x="997" y="400" text-anchor="middle" font-family="{MONO}" font-size="13" fill="{t['faint']}">two people, one W</text>
</svg>"""


# ---------- commit squares ----------
def squares(t, data):
    days = {dt.date.fromisoformat(k): v for k, v in data["days"].items()}
    first, last = min(days), dt.date.fromisoformat(data["until"])
    start = first - dt.timedelta(days=first.weekday())          # Monday
    end = last + dt.timedelta(days=6 - last.weekday())          # Sunday
    weeks = (end - start).days // 7 + 1
    cell, gap = 30, 6
    left, top = 96, 150
    w = left + weeks * (cell + gap) + 360
    h = top + 7 * (cell + gap) + 86

    def level(n):
        return 0 if n == 0 else 1 if n <= 3 else 2 if n <= 8 else 3 if n <= 16 else 4

    cells, months = [], []
    seen_month = None
    for i in range(weeks * 7):
        d = start + dt.timedelta(days=i)
        col, row = i // 7, i % 7
        x, y = left + col * (cell + gap), top + row * (cell + gap)
        if d.day <= 7 and row == 0 and d.month != seen_month:
            months.append((x, d.strftime("%b")))
            seen_month = d.month
        n = days.get(d, 0)
        lv = level(n)
        fill = t["empty"] if lv == 0 else t["ramp"][lv - 1]
        delay = col * 0.09 + row * 0.03
        label = f"{d.strftime('%b')} {d.day}: {n} commit{'s' if n != 1 else ''}"
        cls = "c" if lv else "c e"
        cells.append(f'<rect class="{cls}" style="animation-delay:{delay:.2f}s" x="{x}" y="{y}" width="{cell}" height="{cell}" rx="7" fill="{fill}"><title>{esc(label)}</title></rect>')
    if seen_month is None or months[0][0] != left:
        months.insert(0, (left, start.strftime("%b")))

    busiest = max(days.items(), key=lambda kv: kv[1])
    total, active = data["total"], len(days)
    gx = left + weeks * (cell + gap) + 36
    legend = "".join(
        f'<rect x="{gx + 54 + i * 26}" y="{top + 7 * (cell + gap) - 26}" width="20" height="20" rx="5" fill="{c}"/>'
        for i, c in enumerate([t["empty"]] + t["ramp"]))
    month_text = "".join(f'<text x="{x}" y="{top - 14}" font-size="15" fill="{t["muted"]}">{m}</text>' for x, m in months)
    day_text = "".join(
        f'<text x="{left - 14}" y="{top + r * (cell + gap) + 21}" text-anchor="end" font-size="14" fill="{t["faint"]}">{n}</text>'
        for r, n in [(0, "Mon"), (2, "Wed"), (4, "Fri"), (6, "Sun")])
    return f"""
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w} {h}" width="{w}" height="{h}" role="img" aria-label="{total} commits to Asweare's main branch on {active} days between {first:%b %d} and {last:%b %d, %Y}.">
<style>
  .c {{ opacity: 0; transform-box: fill-box; transform-origin: center; animation: pop .45s ease-out forwards; }}
  .e {{ animation-name: fade; }}
  @keyframes pop {{ 0% {{ opacity: 0; transform: scale(.3); }} 70% {{ opacity: 1; transform: scale(1.12); }} 100% {{ opacity: 1; transform: scale(1); }} }}
  @keyframes fade {{ to {{ opacity: 1; }} }}
  {STILL}
</style>
<rect x="1" y="1" width="{w-2}" height="{h-2}" rx="24" fill="{t['bg']}" stroke="{t['line']}" stroke-width="2"/>
<g font-family="{SANS}">
  <text x="{left}" y="64" font-size="30" font-weight="700" fill="{t['ink']}">{total} commits, {first:%b} {first.day} to {last:%b} {last.day}</text>
  <text x="{left}" y="98" font-size="17" fill="{t['muted']}">Asweare's main branch, from the private repo. Every square is a real day.</text>
  {month_text}{day_text}
  {''.join(cells)}
  <text x="{gx}" y="{top + 18}" font-size="15" fill="{t['faint']}">days with commits</text>
  <text x="{gx}" y="{top + 58}" font-size="38" font-weight="700" fill="{t['ink']}">{active}</text>
  <text x="{gx}" y="{top + 104}" font-size="15" fill="{t['faint']}">busiest day</text>
  <text x="{gx}" y="{top + 140}" font-size="24" font-weight="700" fill="{t['ink']}">{busiest[1]} on {busiest[0]:%b} {busiest[0].day}</text>
  <text x="{gx}" y="{top + 7 * (cell + gap) - 10}" font-size="13" fill="{t['faint']}">less</text>
  {legend}
  <text x="{gx + 54 + 5 * 26 + 4}" y="{top + 7 * (cell + gap) - 10}" font-size="13" fill="{t['faint']}">more</text>
  <text x="{left}" y="{h - 30}" font-family="{MONO}" font-size="13" fill="{t['faint']}">drawn by tools/make_assets.py from data/commit-days.json. not GitHub's own graph.</text>
</g>
</svg>"""


# ---------- ask V ----------
CHAT = [
    ("what's your favourite colour", "Orange. Isn’t it obvious?"),
    ("what does V stand for", "Nothing, it’s just V. Make something up and I’ll go with it."),
    ("do you ever sleep", "The second you look away. Tap me and I’m up."),
    ("tell me a joke", "I told your to-do list a joke. It’s still working on it."),
    ("can you post for me", "No, that part’s yours. I only touch your plans."),
]


def ask_v(t):
    w, top, step = 900, 112, 84
    h = top + len(CHAT) * step + 64
    loop = 16.0
    rows = []
    for i, (q, a) in enumerate(CHAT):
        y = top + i * step
        qd, ad = 0.4 + i * 1.6, 1.1 + i * 1.6
        qw = 26 + len(q) * 9.2
        aw = 30 + len(a) * 9.4
        rows.append(f"""
  <g class="b" style="animation-delay:{qd:.1f}s">
    <rect x="{w - 40 - qw:.0f}" y="{y}" width="{qw:.0f}" height="34" rx="17" fill="{t['card']}" stroke="{t['line']}"/>
    <text x="{w - 40 - qw / 2:.0f}" y="{y + 22}" text-anchor="middle" font-size="16" fill="{t['ink']}">{esc(q)}</text>
  </g>
  <g class="b" style="animation-delay:{ad:.1f}s">
    <circle cx="58" cy="{y + 55}" r="16" fill="{ORANGE}"/>
    <text x="58" y="{y + 61}" text-anchor="middle" font-size="16" font-weight="800" fill="#19191F">V</text>
    <rect x="84" y="{y + 38}" width="{aw:.0f}" height="34" rx="17" fill="{t['tint']}"/>
    <text x="{84 + 15}" y="{y + 60}" font-size="16" fill="{t['ink']}">{esc(a)}</text>
  </g>""")
    return f"""
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w} {h}" width="{w}" height="{h}" role="img" aria-label="Five silly questions to V and its real answers, which come from fixed lines in the code with no AI model called.">
<style>
  .b {{ opacity: 0; animation: chat {loop}s ease-out infinite; }}
  @keyframes chat {{ 0% {{ opacity: 0; transform: translateY(10px); }} 3% {{ opacity: 1; transform: none; }} 92% {{ opacity: 1; }} 97%, 100% {{ opacity: 0; }} }}
  {STILL}
</style>
<rect x="1" y="1" width="{w-2}" height="{h-2}" rx="24" fill="{t['bg']}" stroke="{t['line']}" stroke-width="2"/>
<g font-family="{SANS}">
  <text x="40" y="54" font-size="24" font-weight="700" fill="{t['ink']}">Ask V a silly question</text>
  <text x="40" y="82" font-size="15" fill="{t['muted']}">These answers are fixed lines in my code. No AI model gets called, so they cost nothing.</text>
  {''.join(rows)}
</g>
</svg>"""


def main():
    data = json.loads((DATA / "commit-days.json").read_text())
    mark = json.loads((DATA / "wordmark.json").read_text())
    for name, t in THEMES.items():
        write(f"hero-{name}.svg", hero(t, mark))
        write(f"squares-{name}.svg", squares(t, data))
        write(f"ask-v-{name}.svg", ask_v(t))
    print("wrote", sorted(p.name for p in OUT.glob("*.svg")))


if __name__ == "__main__":
    main()
