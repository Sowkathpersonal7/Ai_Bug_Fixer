"""
Generates AI_Bug_Fixer_Tool_Presentation.pptx
Style: matches JIRA_AutoTriage_Presentation.pptx  (white bg, #1B3A5C navy headers)
Run: python3 create_ppt.py
"""
from pptx import Presentation
from pptx.util import Inches, Pt
from pptx.dml.color import RGBColor
from pptx.enum.text import PP_ALIGN

# ── Colour palette (from JIRA_AutoTriage_Presentation.pptx) ──────────────────
NAVY       = RGBColor(0x1B, 0x3A, 0x5C)
CARD_BG    = RGBColor(0xF2, 0xF4, 0xF5)
BLUE       = RGBColor(0x2E, 0x86, 0xC1)
GREEN      = RGBColor(0x27, 0xAE, 0x60)
ORANGE     = RGBColor(0xE6, 0x7E, 0x22)
RED        = RGBColor(0xC0, 0x39, 0x2B)
PURPLE     = RGBColor(0x6C, 0x3A, 0x83)
SEPARATOR  = RGBColor(0xD5, 0xD8, 0xDC)
WHITE      = RGBColor(0xFF, 0xFF, 0xFF)
DARK_TEXT  = RGBColor(0x1B, 0x26, 0x31)
MID_TEXT   = RGBColor(0x5D, 0x6D, 0x7E)

SLIDE_W  = Inches(13.33)
SLIDE_H  = Inches(7.50)
HEADER_H = Inches(1.10)

prs = Presentation()
prs.slide_width  = SLIDE_W
prs.slide_height = SLIDE_H
BLANK = prs.slide_layouts[6]
TOTAL = 10


def solid_bg(slide, color=NAVY):
    fill = slide.background.fill
    fill.solid()
    fill.fore_color.rgb = color

def rct(slide, left, top, width, height, fill=None, border_color=None, border_pt=Pt(1), rounded=False):
    sid = 5 if rounded else 1
    shp = slide.shapes.add_shape(sid, left, top, width, height)
    if fill:
        shp.fill.solid(); shp.fill.fore_color.rgb = fill
    else:
        shp.fill.background()
    if border_color:
        shp.line.color.rgb = border_color; shp.line.width = border_pt
    else:
        shp.line.fill.background()
    return shp

def tbx(slide, text, left, top, width, height,
        size=Pt(14), bold=False, color=DARK_TEXT,
        align=PP_ALIGN.LEFT, wrap=True, italic=False):
    txb = slide.shapes.add_textbox(left, top, width, height)
    tf  = txb.text_frame; tf.word_wrap = wrap
    p   = tf.paragraphs[0]; p.alignment = align
    run = p.add_run()
    run.text = text; run.font.size = size; run.font.bold = bold
    run.font.color.rgb = color; run.font.italic = italic
    return txb

def header_bar(slide, title):
    shp = slide.shapes.add_shape(1, 0, 0, SLIDE_W, HEADER_H)
    shp.fill.solid(); shp.fill.fore_color.rgb = NAVY
    shp.line.fill.background()
    tf = shp.text_frame; tf.word_wrap = False
    tf.margin_left = Inches(0.35); tf.margin_top = Inches(0.28)
    p = tf.paragraphs[0]; p.alignment = PP_ALIGN.LEFT
    run = p.add_run()
    run.text = title; run.font.size = Pt(24)
    run.font.bold = True; run.font.color.rgb = WHITE

def sep_line(slide, top):
    rct(slide, Inches(0.8), top, Inches(11.5), Inches(0.01), fill=SEPARATOR)

def slide_num(slide, n):
    tbx(slide, f"{n} / {TOTAL}",
        SLIDE_W - Inches(1.3), SLIDE_H - Inches(0.38),
        Inches(1.1), Inches(0.3), size=Pt(10), color=MID_TEXT, align=PP_ALIGN.RIGHT)

def card(slide, left, top, width, height, col=BLUE):
    return rct(slide, left, top, width, height, fill=CARD_BG,
               border_color=col, border_pt=Pt(1.5), rounded=True)


# ════════════════ Slide 1 — Title ════════════════════════════════════════════
s = prs.slides.add_slide(BLANK)
solid_bg(s, NAVY)
tbx(s, "AI Bug Fixer Tool",
    Inches(1.0), Inches(2.0), Inches(11.3), Inches(1.5),
    size=Pt(44), bold=True, color=WHITE, align=PP_ALIGN.CENTER)
tbx(s, "Automated Classification & AI-Powered Bug Fix Generation for RDK Tickets",
    Inches(1.0), Inches(3.6), Inches(11.3), Inches(0.8),
    size=Pt(20), color=WHITE, align=PP_ALIGN.CENTER)
tbx(s, "Powered by Comcast LLM Gateway  ·  GPT-4o  ·  FastAPI + React",
    Inches(1.0), Inches(4.55), Inches(11.3), Inches(0.5),
    size=Pt(14), color=SEPARATOR, italic=True, align=PP_ALIGN.CENTER)
tbx(s, "CPE DevX  —  May 2026",
    Inches(1.0), Inches(6.7), Inches(11.3), Inches(0.45),
    size=Pt(13), color=SEPARATOR, align=PP_ALIGN.CENTER)
slide_num(s, 1)

# ════════════════ Slide 2 — Problem Statement ═════════════════════════════════
s = prs.slides.add_slide(BLANK)
header_bar(s, "Problem Statement")
tbx(s, "Manual bug triage is slow, inconsistent, and resource-intensive",
    Inches(0.5), Inches(1.25), Inches(12.3), Inches(0.45),
    size=Pt(15), italic=True, color=MID_TEXT)
problems = [
    ("Slow Triage",       "Engineers spend hours manually routing Jira tickets to the right component owner",       ORANGE),
    ("Wrong Assignments", "Tickets land in the wrong squad, causing re-routing delays and missed SLAs",             RED),
    ("No Code Context",   "Bug reporters cannot identify the exact file or line causing the issue",                 BLUE),
    ("Repetitive Work",   "The same categories of bugs are investigated manually every sprint",                     PURPLE),
    ("Missed SLAs",       "Delayed triage keeps customer-impacting issues open longer than necessary",              RED),
]
for i, (title, body, col) in enumerate(problems):
    ci = i % 2; ri = i // 2
    lft = Inches(0.45) + ci * Inches(6.5)
    tp  = Inches(1.9)  + ri * Inches(1.6)
    if i == 4: lft = Inches(3.67)
    card(s, lft, tp, Inches(6.1), Inches(1.42), col)
    tbx(s, title, lft+Inches(0.22), tp+Inches(0.14), Inches(5.7), Inches(0.42),
        size=Pt(14), bold=True, color=col)
    tbx(s, body,  lft+Inches(0.22), tp+Inches(0.62), Inches(5.7), Inches(0.72),
        size=Pt(13), color=MID_TEXT)
slide_num(s, 2)

# ════════════════ Slide 3 — Solution Overview ════════════════════════════════
s = prs.slides.add_slide(BLANK)
header_bar(s, "Solution Overview — How It Works")
tbx(s, "Incoming JIRA Filter  →  AI Classification Engine  →  GitHub Repo  →  Source Analysis  →  Fix Suggestions",
    Inches(1.0), Inches(1.3), Inches(11.3), Inches(0.55),
    size=Pt(15), bold=True, color=NAVY, align=PP_ALIGN.CENTER)
steps_desc = [
    ("1.  Fetch tickets from Jira filter (ID: 443047) — all unresolved bugs",         BLUE),
    ("2.  AI classifies each ticket against 119 RDK component descriptions",           GREEN),
    ("3.  Classified component is mapped to a GitHub repo via Repo_metadata.csv",      ORANGE),
    ("4.  Repository is cloned and source code scanned (C / C++ / Shell)",             BLUE),
    ("5.  GPT-4o analyses the code, identifies root cause with file + line reference", PURPLE),
    ("6.  3 fix suggestions generated with confidence scores and risk levels",         GREEN),
]
for i, (line, col) in enumerate(steps_desc):
    tp = Inches(2.1) + i * Inches(0.82)
    rct(s, Inches(0.5), tp + Inches(0.04), Inches(0.08), Inches(0.55), fill=col)
    tbx(s, line, Inches(0.72), tp, Inches(12.0), Inches(0.68), size=Pt(14), color=DARK_TEXT)
    if i < 5: sep_line(s, tp + Inches(0.78))
slide_num(s, 3)

# ════════════════ Slide 4 — 3-Path Classification ════════════════════════════
s = prs.slides.add_slide(BLANK)
header_bar(s, "Classification Logic — 3 Paths")
paths = [
    ("Path 1 — Component Direct Match",
     "If the ticket's component field directly matches a known RDK component in metadata  →  Assign immediately without LLM call",
     GREEN, Inches(1.50)),
    ("Path 2 — Linked Issues Inheritance",
     "If the ticket has valid linked issues (non-CPESUPPORT)  →  Inherit owner and squad from the linked ticket",
     ORANGE, Inches(3.42)),
    ("Path 3 — AI Classification (GPT-4o)",
     "No direct match from above  →  LLM classifies the ticket against all 119 component descriptions and selects the best match",
     BLUE, Inches(5.34)),
]
for title, body, col, top in paths:
    card(s, Inches(0.5), top, Inches(12.0), Inches(1.62), col)
    tbx(s, title, Inches(0.8), top+Inches(0.12), Inches(11.0), Inches(0.44),
        size=Pt(15), bold=True, color=col)
    tbx(s, body,  Inches(0.8), top+Inches(0.62), Inches(11.0), Inches(0.85),
        size=Pt(13.5), color=MID_TEXT)
slide_num(s, 4)

# ════════════════ Slide 5 — AI Classification Details ═════════════════════════
s = prs.slides.add_slide(BLANK)
header_bar(s, "AI Classification (Path 3) — Details")
bullets = [
    "Uses GPT-4o via Comcast LLM Gateway (JWT Bearer Auth) through LangChain framework",
    "Matches ticket summary & description against 119 known RDK component descriptions",
    "Component metadata includes: Name, Functionality Description, Squad, Owner, Manager",
]
for i, line in enumerate(bullets):
    tp = Inches(1.42) + i * Inches(0.72)
    rct(s, Inches(0.5), tp+Inches(0.18), Inches(0.12), Inches(0.12), fill=BLUE)
    tbx(s, line, Inches(0.78), tp, Inches(12.0), Inches(0.62), size=Pt(14), color=DARK_TEXT)
sep_line(s, Inches(3.65))
tbx(s, "AI Output per ticket:", Inches(0.5), Inches(3.82), Inches(6.0), Inches(0.45),
    size=Pt(15), bold=True, color=NAVY)
ai_out = [
    ("Component Name",   "e.g.  hotspot",                            BLUE),
    ("GitHub Repo",      "e.g.  rdkcentral / hotspot",               GREEN),
    ("GitHub URL",       "https://github.com/rdkcentral/hotspot",    GREEN),
    ("Confidence Score", "e.g.  0.95",                               ORANGE),
    ("Squad / Team",     "Derived from component metadata CSV",      MID_TEXT),
]
for i, (k, v, col) in enumerate(ai_out):
    lft = Inches(0.5) + (i % 2) * Inches(6.4)
    tp  = Inches(4.42) + (i // 2) * Inches(0.82)
    if i == 4: lft = Inches(0.5)
    tbx(s, f"→  {k}", lft, tp, Inches(2.8), Inches(0.6), size=Pt(13.5), bold=True, color=NAVY)
    tbx(s, v, lft+Inches(2.9), tp, Inches(3.4), Inches(0.6), size=Pt(13.5), color=col)
slide_num(s, 5)

# ════════════════ Slide 6 — Key Numbers ══════════════════════════════════════
s = prs.slides.add_slide(BLANK)
header_bar(s, "Key Numbers")
stats = [
    ("119",  "Unique RDK\nComponents\nin metadata CSV",  BLUE),
    ("6",    "GitHub Repos\nCurrently\nMapped",          GREEN),
    ("3",    "Fix Suggestions\nGenerated\nper Ticket",    ORANGE),
    ("53s",  "End-to-End\nAnalysis Time\n(RDKB-63960)",  PURPLE),
]
for i, (val, label, col) in enumerate(stats):
    lft = Inches(0.8) + i * Inches(3.0)
    card(s, lft, Inches(2.0), Inches(2.6), Inches(3.4), col)
    tbx(s, val,   lft, Inches(2.3),  Inches(2.6), Inches(1.2),
        size=Pt(52), bold=True, color=col, align=PP_ALIGN.CENTER)
    tbx(s, label, lft, Inches(3.55), Inches(2.6), Inches(1.5),
        size=Pt(14), color=MID_TEXT, align=PP_ALIGN.CENTER)
slide_num(s, 6)

# ════════════════ Slide 7 — Live Demo RDKB-63960 ═════════════════════════════
s = prs.slides.add_slide(BLANK)
header_bar(s, "Live Demo Result — RDKB-63960")
card(s, Inches(0.4), Inches(1.22), Inches(12.5), Inches(0.72), BLUE)
tbx(s, "RDKB-63960  ·  P1  ·  xfinitywifi — hotspot client max limit should be 5",
    Inches(0.65), Inches(1.3), Inches(12.0), Inches(0.55),
    size=Pt(14), bold=True, color=NAVY)
rstats = [
    ("Component",     "hotspot",            BLUE),
    ("GitHub Repo",   "rdkcentral/hotspot", GREEN),
    ("Files Scanned", "39 files",           ORANGE),
    ("Duration",      "53.66 s",            PURPLE),
    ("Fixes",         "3 suggestions",      GREEN),
]
for i, (lbl, val, col) in enumerate(rstats):
    lft = Inches(0.4) + i * Inches(2.52)
    card(s, lft, Inches(2.1), Inches(2.38), Inches(1.0), col)
    tbx(s, lbl, lft+Inches(0.15), Inches(2.18), Inches(2.1), Inches(0.32), size=Pt(11), color=MID_TEXT)
    tbx(s, val, lft+Inches(0.15), Inches(2.5),  Inches(2.1), Inches(0.48), size=Pt(14), bold=True, color=col)
card(s, Inches(0.4), Inches(3.3), Inches(12.5), Inches(0.88), RED)
tbx(s, "Root Cause:  source/hotspotfd/hotspotfd.c  (lines 99-100)  —  #define kDefault_SecondaryMaxTime 43200",
    Inches(0.65), Inches(3.4), Inches(12.0), Inches(0.65), size=Pt(13.5), bold=True, color=RED)
fixes = [
    ("Fix 1 — Primary",      "Change macro value to 5\nFile: hotspotfd.c  Line: 99",  "Confidence: 90%  ·  Risk: Low",    GREEN),
    ("Fix 2 — Alternative",  "Update gSecondaryMaxTime\nruntime initialization",       "Confidence: 70%  ·  Risk: Medium", ORANGE),
    ("Fix 3 — Defensive",    "Add runtime cap validation\nafter value is read",        "Confidence: 50%  ·  Risk: Medium", BLUE),
]
for i, (title, body, conf, col) in enumerate(fixes):
    lft = Inches(0.4) + i * Inches(4.3)
    card(s, lft, Inches(4.38), Inches(4.1), Inches(2.68), col)
    rct(s, lft, Inches(4.38), Inches(4.1), Inches(0.13), fill=col)
    tbx(s, title, lft+Inches(0.18), Inches(4.6),  Inches(3.75), Inches(0.4),  size=Pt(14), bold=True, color=col)
    tbx(s, body,  lft+Inches(0.18), Inches(5.08), Inches(3.75), Inches(1.1),  size=Pt(13), color=DARK_TEXT)
    tbx(s, conf,  lft+Inches(0.18), Inches(6.22), Inches(3.75), Inches(0.4),  size=Pt(11.5), color=MID_TEXT, italic=True)
slide_num(s, 7)

# ════════════════ Slide 8 — Tech Stack ═══════════════════════════════════════
s = prs.slides.add_slide(BLANK)
header_bar(s, "Tech Stack")
rows = [
    ("Language",   "Python 3.13  +  TypeScript / React 18"),
    ("Frontend",   "React 18 + Vite + Tailwind CSS  ·  Axios  ·  React Router  ·  Lucide Icons"),
    ("Backend",    "FastAPI + Uvicorn  ·  SQLAlchemy + SQLite  ·  Pydantic v2"),
    ("AI / LLM",   "Comcast LLM Gateway  ·  GPT-4o  ·  JWT Bearer Auth  ·  LangChain ChatOpenAI  ·  3-retry"),
    ("Ticketing",  "Jira REST API v2 (Self-hosted DC)  ·  PAT Bearer Token  ·  python-jira"),
    ("Data",       "one_line_metadata_v2.csv (119 components)  ·  Repo_metadata.csv  ·  pandas + openpyxl"),
    ("Source",     "GitHub  ·  https://github.com/rdkcentral/{repo}  ·  git clone --depth=1  ·  C/C++/Shell"),
]
for i, (lbl, val) in enumerate(rows):
    top = Inches(1.28) + i * Inches(0.84)
    tbx(s, lbl, Inches(0.8), top, Inches(2.6),  Inches(0.72), size=Pt(14), bold=True, color=NAVY)
    tbx(s, val, Inches(3.6), top, Inches(9.3),  Inches(0.72), size=Pt(13.5), color=DARK_TEXT)
    if i < len(rows) - 1: sep_line(s, top + Inches(0.78))
slide_num(s, 8)

# ════════════════ Slide 9 — Status & Value ════════════════════════════════════
s = prs.slides.add_slide(BLANK)
header_bar(s, "Current Status & Value Delivered")
tbx(s, "Status", Inches(0.5), Inches(1.35), Inches(5.5), Inches(0.45),
    size=Pt(18), bold=True, color=NAVY)
status_items = [
    "✅  Working end-to-end (Jira → Classify → GitHub → Analyse → Fixes)",
    "✅  Tickets classified with confidence scores using GPT-4o",
    "✅  GitHub repo mapped automatically via component metadata CSV",
    "✅  Root cause identified at file + line level in source code",
    "✅  3 fix suggestions generated per ticket with risk assessment",
]
for i, item in enumerate(status_items):
    tbx(s, item, Inches(0.5), Inches(1.97) + i*Inches(0.82),
        Inches(6.0), Inches(0.7), size=Pt(13.5), color=DARK_TEXT)
rct(s, Inches(6.8), Inches(1.35), Inches(0.02), Inches(5.5), fill=SEPARATOR)
tbx(s, "Value Delivered", Inches(7.05), Inches(1.35), Inches(5.8), Inches(0.45),
    size=Pt(18), bold=True, color=NAVY)
value_items = [
    "🚀  Triage time reduced from hours to seconds per ticket",
    "🚀  Consistent routing — no human error or knowledge gaps",
    "🚀  Code-level root cause — engineers get pinpoint fix guidance",
    "🚀  Audit trail: every classification is AI-explained",
    "🚀  Scales to entire Jira filter in a single automated run",
]
for i, item in enumerate(value_items):
    tbx(s, item, Inches(7.05), Inches(1.97) + i*Inches(0.82),
        Inches(5.8), Inches(0.7), size=Pt(13.5), color=DARK_TEXT)
slide_num(s, 9)

# ════════════════ Slide 10 — Next Steps + Thank You ══════════════════════════
s = prs.slides.add_slide(BLANK)
header_bar(s, "Next Steps & Roadmap")
next_steps = [
    ("Expand Repo Mapping",    "Add all RDK repos to Repo_metadata.csv to reach 100% component coverage",        BLUE),
    ("Jira Auto-Comment",      "Re-enable posting AI analysis summary as a Jira comment after team sign-off",    GREEN),
    ("Confidence Tuning",      "Refine component descriptions and classification thresholds for higher accuracy", ORANGE),
    ("Slack Notifications",    "Auto-send classification + fix summary to squad Slack channels",                  PURPLE),
    ("Dashboard Metrics",      "Track % correctly classified, avg confidence, and engineering time saved",        BLUE),
    ("CI/CD Integration",      "Trigger analysis automatically on new Jira tickets via webhook",                  GREEN),
]
for i, (title, body, col) in enumerate(next_steps):
    top = Inches(1.22) + i * Inches(0.92)
    card(s, Inches(0.4), top, Inches(12.5), Inches(0.8), col)
    rct(s, Inches(0.4), top, Inches(0.16), Inches(0.8), fill=col)
    tbx(s, title, Inches(0.7),  top+Inches(0.1),  Inches(3.7), Inches(0.52), size=Pt(13.5), bold=True, color=col)
    tbx(s, body,  Inches(4.5),  top+Inches(0.12), Inches(8.2), Inches(0.52), size=Pt(13),   color=MID_TEXT)
rct(s, 0, SLIDE_H - Inches(0.75), SLIDE_W, Inches(0.75), fill=NAVY)
tbx(s, "Thank You  ·  Questions?  ·  CPE DevX — AI Bug Fixer Tool  ·  May 2026",
    0, SLIDE_H - Inches(0.68), SLIDE_W, Inches(0.62),
    size=Pt(15), bold=True, color=WHITE, align=PP_ALIGN.CENTER)
slide_num(s, 10)

# ── Save ──────────────────────────────────────────────────────────────────────
OUT = "/Users/smohid183@apac.comcast.com/Desktop/Ai_Bug_Fixer_Tool/AI_Bug_Fixer_Tool_Presentation.pptx"
prs.save(OUT)
print(f"Saved: {OUT}")
