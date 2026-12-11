"""
Executive ATS PDF renderer (ReportLab) for structured `CV` objects.

Features:
  • Single-column A4 executive LaTeX/FAANG layout readable by all ATS parsers
  • Centered executive header with clickable email, LinkedIn, GitHub, and portfolio links
  • Bilingual EN/FR section headers with crisp full-width rules
  • Bolded impact metrics inside bullets, structured project titles, and clean language levels
  • Automatic 4-step typographic scaling so 1-page CVs fit cleanly on 1 page
"""
from __future__ import annotations

import io
import os
import re
from typing import Dict, List, Optional, Tuple

from reportlab import rl_config
from reportlab.lib import colors
rl_config.useA85 = 0
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.platypus import (
    Flowable,
    HRFlowable,
    KeepTogether,
    Paragraph,
    SimpleDocTemplate,
    Spacer,
    Table,
    TableStyle,
)

import unicodedata

from .parse import CV, Entry

_FONT_STATE: Optional[Dict[str, str]] = None


def _ensure_fonts() -> Dict[str, str]:
    """Register sturdy, high-legibility sans-serif fonts (HelveticaNeue TTC -> Aptos -> Calibri -> Helvetica)."""
    global _FONT_STATE
    if _FONT_STATE is not None:
        return _FONT_STATE

    slim_dir = os.path.join(os.path.dirname(__file__), "fonts")
    slim_files = {
        "regular": os.path.join(slim_dir, "HN-Regular.ttf"),
        "semibold": os.path.join(slim_dir, "HN-Medium.ttf"),
        "bold": os.path.join(slim_dir, "HN-Bold.ttf"),
        "italic": os.path.join(slim_dir, "HN-MediumItalic.ttf"),
        "bold_italic": os.path.join(slim_dir, "HN-BoldItalic.ttf"),
    }
    if all(os.path.exists(p) for p in slim_files.values()):
        try:
            pdfmetrics.registerFont(TTFont("CV-Regular", slim_files["regular"]))
            pdfmetrics.registerFont(TTFont("CV-SemiBold", slim_files["semibold"]))
            pdfmetrics.registerFont(TTFont("CV-Bold", slim_files["bold"]))
            pdfmetrics.registerFont(TTFont("CV-Italic", slim_files["italic"]))
            pdfmetrics.registerFont(TTFont("CV-BoldItalic", slim_files["bold_italic"]))
            pdfmetrics.registerFontFamily(
                "CVFont",
                normal="CV-Regular",
                bold="CV-Bold",
                italic="CV-Italic",
                boldItalic="CV-BoldItalic",
            )
            _FONT_STATE = {
                "regular": "CV-Regular",
                "semibold": "CV-SemiBold",
                "bold": "CV-Bold",
                "italic": "CV-Italic",
                "bold_italic": "CV-BoldItalic",
                "unicode": "1",
            }
            return _FONT_STATE
        except Exception:
            pass

    hn_ttc = "/System/Library/Fonts/HelveticaNeue.ttc"
    if os.path.exists(hn_ttc):
        try:
            pdfmetrics.registerFont(TTFont("CV-Regular", hn_ttc, subfontIndex=0))
            pdfmetrics.registerFont(TTFont("CV-SemiBold", hn_ttc, subfontIndex=10))
            pdfmetrics.registerFont(TTFont("CV-Bold", hn_ttc, subfontIndex=1))
            pdfmetrics.registerFont(TTFont("CV-Italic", hn_ttc, subfontIndex=11))
            pdfmetrics.registerFont(TTFont("CV-BoldItalic", hn_ttc, subfontIndex=3))
            pdfmetrics.registerFontFamily(
                "CVFont",
                normal="CV-Regular",
                bold="CV-Bold",
                italic="CV-Italic",
                boldItalic="CV-BoldItalic",
            )
            _FONT_STATE = {
                "regular": "CV-Regular",
                "semibold": "CV-SemiBold",
                "bold": "CV-Bold",
                "italic": "CV-Italic",
                "bold_italic": "CV-BoldItalic",
                "unicode": "1",
            }
            return _FONT_STATE
        except Exception:
            pass

    word_fonts = "/Applications/Microsoft Word.app/Contents/Resources/DFonts"
    aptos_files = {
        "regular": f"{word_fonts}/Aptos.ttf",
        "semibold": f"{word_fonts}/Aptos-SemiBold.ttf",
        "bold": f"{word_fonts}/Aptos-Bold.ttf",
        "italic": f"{word_fonts}/Aptos-Italic.ttf",
        "bold_italic": f"{word_fonts}/Aptos-Bold-Italic.ttf",
    }
    calibri_files = {
        "regular": f"{word_fonts}/Calibri.ttf",
        "semibold": f"{word_fonts}/Calibrib.ttf",
        "bold": f"{word_fonts}/Calibrib.ttf",
        "italic": f"{word_fonts}/Calibrii.ttf",
        "bold_italic": f"{word_fonts}/Calibriz.ttf",
    }

    if all(os.path.exists(p) for p in aptos_files.values()):
        try:
            pdfmetrics.registerFont(TTFont("CV-Regular", aptos_files["regular"]))
            pdfmetrics.registerFont(TTFont("CV-SemiBold", aptos_files["semibold"]))
            pdfmetrics.registerFont(TTFont("CV-Bold", aptos_files["bold"]))
            pdfmetrics.registerFont(TTFont("CV-Italic", aptos_files["italic"]))
            pdfmetrics.registerFont(TTFont("CV-BoldItalic", aptos_files["bold_italic"]))
            pdfmetrics.registerFontFamily(
                "CVFont",
                normal="CV-Regular",
                bold="CV-Bold",
                italic="CV-Italic",
                boldItalic="CV-BoldItalic",
            )
            _FONT_STATE = {
                "regular": "CV-Regular",
                "semibold": "CV-SemiBold",
                "bold": "CV-Bold",
                "italic": "CV-Italic",
                "bold_italic": "CV-BoldItalic",
                "unicode": "1",
            }
            return _FONT_STATE
        except Exception:
            pass

    if all(os.path.exists(p) for p in calibri_files.values()):
        try:
            pdfmetrics.registerFont(TTFont("CV-Regular", calibri_files["regular"]))
            pdfmetrics.registerFont(TTFont("CV-Bold", calibri_files["bold"]))
            pdfmetrics.registerFont(TTFont("CV-Italic", calibri_files["italic"]))
            pdfmetrics.registerFont(TTFont("CV-BoldItalic", calibri_files["bold_italic"]))
            pdfmetrics.registerFontFamily(
                "CVFont",
                normal="CV-Regular",
                bold="CV-Bold",
                italic="CV-Italic",
                boldItalic="CV-BoldItalic",
            )
            _FONT_STATE = {
                "regular": "CV-Regular",
                "semibold": "CV-Bold",
                "bold": "CV-Bold",
                "italic": "CV-Italic",
                "bold_italic": "CV-BoldItalic",
                "unicode": "1",
            }
            return _FONT_STATE
        except Exception:
            pass

    _FONT_STATE = {
        "regular": "Helvetica",
        "semibold": "Helvetica-Bold",
        "bold": "Helvetica-Bold",
        "italic": "Helvetica-Oblique",
        "bold_italic": "Helvetica-BoldOblique",
        "unicode": "",
    }
    return _FONT_STATE


class _SectionRule(Flowable):
    """Editorial two-tone divider: crisp slate hairline across full width with a deep royal accent lead."""

    def __init__(self, width: float, accent_color, rule_color, space_before: float = 1.6, space_after: float = 3.5):
        super().__init__()
        self.width = width
        self.accent_color = accent_color
        self.rule_color = rule_color
        self.spaceBefore = space_before
        self.spaceAfter = space_after
        self.height = 1.6

    def wrap(self, availWidth, availHeight):
        self.width = availWidth
        return availWidth, self.height

    def draw(self):
        c = self.canv
        c.saveState()
        c.setStrokeColor(self.rule_color)
        c.setLineWidth(0.85)
        c.line(0, 0.8, self.width, 0.8)
        c.setStrokeColor(self.accent_color)
        c.setLineWidth(1.65)
        c.line(0, 0.8, min(46.0, self.width * 0.14), 0.8)
        c.restoreState()

_NON_WINANSI_MAP = str.maketrans({
    "ł": "l", "Ł": "L", "đ": "d", "Đ": "D", "ı": "i", "İ": "I",
    "ș": "s", "Ș": "S", "ş": "s", "Ş": "S", "ț": "t", "Ț": "T", "ţ": "t", "Ţ": "T",
})


def _winansi_safe(text: str) -> str:
    """Ensure every character renders cleanly in ReportLab's built-in Helvetica (WinAnsi / CP1252) without black boxes."""
    if not text:
        return ""
    s = text.translate(_NON_WINANSI_MAP)
    try:
        s.encode("cp1252")
        return s
    except UnicodeEncodeError:
        out = []
        for ch in s:
            try:
                ch.encode("cp1252")
                out.append(ch)
            except UnicodeEncodeError:
                decomposed = "".join(c for c in unicodedata.normalize("NFKD", ch) if not unicodedata.combining(c))
                out.append(decomposed or "")
        return "".join(out)


def _esc(text: str) -> str:
    fstate = _ensure_fonts()
    safe = (text or "") if fstate.get("unicode") else _winansi_safe(text or "")
    return (
        safe
        .replace("&", "&amp;")
        .replace("<", "&lt;")
        .replace(">", "&gt;")
    )


def _short_url(url: str) -> str:
    u = re.sub(r"^https?://(www\.)?", "", (url or "").strip()).rstrip("/")
    return u[:48] + ("…" if len(u) > 48 else "")


def _format_name(name: str) -> str:
    n = (name or "").strip()
    if not n:
        return "Candidate"
    if n.isupper() and len(n) > 3:
        return " ".join(w.capitalize() for w in n.split())
    return n


_CATEGORY_LABELS_EN = {
    "mobile": "Mobile & Cross-Platform",
    "backend & cloud": "Backend & Cloud",
    "release & quality": "Release, CI/CD & Quality",
    "web": "Web & Frontend",
    "also familiar with": "Additional Technologies",
    "general skills": "Core Technologies",
}


def _pretty_cat(cat: str) -> str:
    c = (cat or "").strip().rstrip(":")
    if not c:
        return ""
    low = c.lower()
    if low in _CATEGORY_LABELS_EN:
        return _CATEGORY_LABELS_EN[low]
    return c[0].upper() + c[1:]


_METRIC_HIGHLIGHT_RE = re.compile(
    r"(\b\d+\+\s+years\b|"
    r"\b\d+(?:[.,]\d+)?\s?(?:%\s+faster\s+app\s+loads\s*\(\d+s\s+to\s+\d+s\)|%\s*\(\d+s\s+to\s+\d+s\)|%|x\b|k\+|\+|ms\b|s\s+to\s+\d+s\b)|"
    r"\b\d{1,3}(?:,\d{3})+\+?\s*(?:downloads?|users?|features?|apps?)\b|"
    r"\b\d+\+?\s+(?:cross-platform\s+(?:iOS/Android\s+)?|bilingual\s+)?(?:apps?|features?|downloads?|users?|projects?)\b)",
    re.I,
)

_KEY_TECH_ANCHOR_RE = re.compile(
    r"(?<![\w/-])("
    r"Clean Architecture(?:/BLoC)?|Flutter(?:/Dart)?|Dart|BLoC|Riverpod|Firebase|"
    r"Google Play(?:\s+Console)?|App Store(?:\s+Connect)?|REST(?:/JSON)?(?:\s+APIs?)?|"
    r"Crashlytics|FastAPI|React|Tailwind CSS|SQLAlchemy|PostgreSQL|Docker|Kubernetes|Python|CI/CD"
    r")(?![\w/-])"
)


def _format_bullet_markup(text: str) -> str:
    fnts = _ensure_fonts()
    fn_bold = fnts["bold"]
    fn_semi = fnts["semibold"]
    escaped = _esc(text)
    # 1. Bold impact metrics first using sentinel tokens so regexes never nest
    tokens: List[str] = []

    def _save_metric(m):
        idx = len(tokens)
        tokens.append(f'<font name="{fn_bold}" color="#090D16">{m.group(1)}</font>')
        return f"\x00M{idx}\x00"

    s = _METRIC_HIGHLIGHT_RE.sub(_save_metric, escaped)
    # 2. Medium-bold key technical anchors for rapid 5-second recruiter scanning
    s = _KEY_TECH_ANCHOR_RE.sub(rf'<font name="{fn_semi}" color="#090D16">\1</font>', s)
    for idx, tok in enumerate(tokens):
        s = s.replace(f"\x00M{idx}\x00", tok)
    return s


def _clean_lang_level(lvl: str) -> str:
    if not lvl:
        return ""
    # Convert "Fluent (C1)" -> "Fluent — C1" to avoid nested parentheses "(Fluent (C1))"
    m = re.match(r"^([^(]+?)\s*\(([^)]+)\)$", lvl.strip())
    if m:
        return f"{m.group(1).strip()} — {m.group(2).strip()}"
    return lvl.strip()


SECTION_TITLES: Dict[str, Tuple[str, str]] = {
    "summary": ("Professional Summary", "Profil Professionnel"),
    "competencies": ("Core Competencies", "Compétences Clés"),
    "skills": ("Technical Skills", "Compétences Techniques"),
    "experience": ("Professional Experience", "Expérience Professionnelle"),
    "projects": ("Selected Projects", "Projets Réalisés"),
    "education": ("Education", "Formation"),
    "certifications": ("Certifications", "Certifications"),
    "awards": ("Honors & Awards", "Distinctions & Prix"),
    "activities": ("Leadership & Activities", "Vie Associative & Engagement"),
    "languages": ("Languages", "Langues"),
}


def render_cv_pdf(
    cv: CV,
    section_order: Optional[List[str]] = None,
    max_pages: int = 1,
) -> bytes:
    """Render a `CV` instance into an executive single-column A4 PDF."""
    fnts = _ensure_fonts()
    fn_reg = fnts["regular"]
    fn_semi = fnts["semibold"]
    fn_bold = fnts["bold"]
    fn_ital = fnts["italic"]

    is_fr = cv.lang == "fr"
    order = section_order or [
        "summary",
        "skills",
        "experience",
        "projects",
        "education",
        "certifications",
        "awards",
        "activities",
        "languages",
    ]

    def _interp(scale: float, knots: List[float]) -> float:
        # knots correspond to scale = -1, 0, 1, 2, 3
        pos = max(0.0, min(4.0, scale + 1.0))
        lo = int(pos)
        hi = min(4, lo + 1)
        frac = pos - lo
        return knots[lo] + frac * (knots[hi] - knots[lo])

    def _build(scale: float = 0.0) -> Tuple[bytes, int]:
        margin_x = _interp(scale, [40.0, 36.0, 32.0, 28.0, 25.0])
        margin_y = _interp(scale, [32.0, 27.0, 22.0, 18.0, 15.0])
        buf = io.BytesIO()
        doc = SimpleDocTemplate(
            buf,
            pagesize=A4,
            leftMargin=margin_x,
            rightMargin=margin_x,
            topMargin=margin_y,
            bottomMargin=margin_y - 2.0,
            title=f"{_format_name(cv.name)} - CV",
            author=_format_name(cv.name),
        )
        avail_w = A4[0] - 2 * margin_x

        NAVY = colors.HexColor("#090D16")
        BODY_INK = colors.HexColor("#0F172A")
        ACCENT = colors.HexColor("#1E3A8A")
        HEADLINE_BLUE = colors.HexColor("#1E3A8A")
        LINK_HEX = "#1D4ED8"
        SLATE = colors.HexColor("#0F172A")
        MUTED = colors.HexColor("#1E293B")
        RULE_LIGHT = colors.HexColor("#64748B")

        f_name = _interp(scale, [22.0, 21.2, 19.8, 18.4, 17.2])
        f_head = _interp(scale, [12.0, 11.5, 10.9, 10.3, 9.8])
        f_sec = _interp(scale, [10.2, 9.8, 9.35, 8.95, 8.65])
        f_role = _interp(scale, [10.3, 9.95, 9.5, 9.1, 8.75])
        f_body = _interp(scale, [9.6, 9.3, 8.9, 8.45, 8.1])
        l_body = _interp(scale, [13.5, 12.6, 11.8, 10.95, 10.25])
        f_meta = _interp(scale, [9.1, 8.85, 8.45, 8.1, 7.8])
        sec_gap = _interp(scale, [10.5, 8.0, 6.0, 4.4, 3.1])
        item_gap = _interp(scale, [6.2, 4.6, 3.5, 2.4, 1.6])
        bul_gap = _interp(scale, [2.0, 1.3, 0.85, 0.45, 0.2])

        base = getSampleStyleSheet()["Normal"]
        st_name = ParagraphStyle(
            "Name",
            parent=base,
            fontName=fn_bold,
            fontSize=f_name,
            leading=f_name + 3.0,
            textColor=NAVY,
            alignment=1,
        )
        st_head = ParagraphStyle(
            "Headline",
            parent=base,
            fontName=fn_bold,
            fontSize=f_head,
            leading=f_head + 2.5,
            textColor=HEADLINE_BLUE,
            alignment=1,
        )
        st_contact = ParagraphStyle(
            "Contact",
            parent=base,
            fontName=fn_semi,
            fontSize=f_meta,
            leading=f_meta + 3.2,
            textColor=SLATE,
            alignment=1,
        )
        st_sec = ParagraphStyle(
            "Sec",
            parent=base,
            fontName=fn_bold,
            fontSize=f_sec,
            leading=f_sec + 2.0,
            textColor=NAVY,
        )
        st_role = ParagraphStyle(
            "Role",
            parent=base,
            fontName=fn_bold,
            fontSize=f_role,
            leading=f_role + 2.2,
            textColor=NAVY,
        )
        st_proj_title = ParagraphStyle(
            "ProjTitle",
            parent=base,
            fontName=fn_reg,
            fontSize=f_role,
            leading=f_role + 2.2,
            textColor=NAVY,
        )
        st_org = ParagraphStyle(
            "Org",
            parent=base,
            fontName=fn_semi,
            fontSize=f_body,
            leading=f_body + 2.2,
            textColor=SLATE,
        )
        st_date = ParagraphStyle(
            "Date",
            parent=base,
            fontName=fn_bold,
            fontSize=f_meta,
            leading=f_meta + 2.0,
            textColor=NAVY,
            alignment=2,
        )
        st_loc = ParagraphStyle(
            "Loc",
            parent=base,
            fontName=fn_ital,
            fontSize=f_meta,
            leading=f_meta + 2.0,
            textColor=MUTED,
            alignment=2,
        )
        st_link = ParagraphStyle(
            "Link",
            parent=base,
            fontName=fn_bold,
            fontSize=f_meta,
            leading=f_meta + 2.0,
            textColor=colors.HexColor(LINK_HEX),
            alignment=2,
        )
        st_body = ParagraphStyle(
            "Body",
            parent=base,
            fontName=fn_reg,
            fontSize=f_body,
            leading=l_body,
            textColor=BODY_INK,
        )
        st_bullet = ParagraphStyle(
            "Bullet",
            parent=st_body,
            leftIndent=10.5,
            firstLineIndent=0,
            bulletIndent=1.5,
            spaceBefore=bul_gap,
        )
        st_stack = ParagraphStyle(
            "Stack",
            parent=base,
            fontName=fn_semi,
            fontSize=f_meta,
            leading=f_meta + 2.2,
            textColor=SLATE,
            leftIndent=10.5,
            spaceBefore=1.0,
        )

        def link_markup(label: str, url: str, bold_weight: bool = True) -> str:
            if not url:
                return _esc(label)
            u_clean = url.strip()
            href = u_clean if u_clean.startswith(("http://", "https://", "mailto:")) else f"https://{u_clean}"
            if href.lower().rstrip("/") in ("http://www.cvtomatch.com", "http://cvtomatch.com"):
                href = "https://www.cvtomatch.com/"
            f_tag_open = f'<font name="{fn_semi}" color="{LINK_HEX}">' if bold_weight else f'<font color="{LINK_HEX}">'
            return (
                f'<link href="{_esc(href)}" color="{LINK_HEX}">'
                f'{f_tag_open}<u offset="-1.4" width="0.65" color="#60A5FA">{_esc(label)}</u></font>'
                f"</link>"
            )

        def two_col(left_p, right_p, ratio=0.74, top=0.0, bottom=0.5):
            raw_r = getattr(right_p, "text", "") if right_p is not None else ""
            plain_r = re.sub(r"<[^>]+>", "", raw_r).replace("&nbsp;", " ").strip()
            if not plain_r:
                t = Table([[left_p]], colWidths=[avail_w])
            else:
                r_w = min(avail_w * 0.34, max(avail_w * (1 - ratio), len(plain_r) * f_meta * 0.54 + 10.0))
                t = Table([[left_p, right_p]], colWidths=[avail_w - r_w, r_w])
            t.setStyle(
                TableStyle(
                    [
                        ("VALIGN", (0, 0), (-1, -1), "TOP"),
                        ("LEFTPADDING", (0, 0), (-1, -1), 0),
                        ("RIGHTPADDING", (0, 0), (-1, -1), 0),
                        ("TOPPADDING", (0, 0), (-1, -1), top),
                        ("BOTTOMPADDING", (0, 0), (-1, -1), bottom),
                    ]
                )
            )
            return t

        def section_header(key: str):
            en_t, fr_t = SECTION_TITLES.get(key, (key.title(), key.title()))
            title = (fr_t if is_fr else en_t).upper()
            return [
                Spacer(1, sec_gap),
                Paragraph(_esc(title), st_sec),
                _SectionRule(
                    avail_w,
                    accent_color=ACCENT,
                    rule_color=RULE_LIGHT,
                    space_before=1.6,
                    space_after=3.4 if scale < 1.8 else 2.2,
                ),
            ]

        story = []

        # ── Executive Centered Header ─────────────────────────────────────────
        display_name = _format_name(cv.name).upper()
        story.append(Paragraph(_esc(display_name), st_name))
        if cv.headline:
            story.append(Spacer(1, 2.0))
            story.append(Paragraph(_esc(cv.headline), st_head))

        contact_items: List[str] = []
        if cv.contact.get("location"):
            loc_txt = re.sub(r"\s+,", ",", cv.contact["location"])
            if not is_fr:
                loc_txt = re.sub(r"\bBucarest\b", "Bucharest", loc_txt)
            contact_items.append(_esc(loc_txt).replace(" ", "&nbsp;"))
        if cv.contact.get("phone"):
            contact_items.append(_esc(cv.contact["phone"]).replace(" ", "&nbsp;"))
        if cv.contact.get("email"):
            em = cv.contact["email"]
            contact_items.append(link_markup(em, f"mailto:{em}", bold_weight=True))

        profile_items: List[str] = []
        for k in ("linkedin", "github", "gitlab", "portfolio"):
            url = cv.links.get(k)
            if url and "job-search-two-beryl.vercel.app" not in url.lower():
                profile_items.append(link_markup(_short_url(url), url, bold_weight=True))

        sep = f'&nbsp;&nbsp;<font name="{fn_bold}" color="#64748B">·</font>&nbsp;&nbsp;'
        if contact_items or profile_items:
            story.append(Spacer(1, 3.0))
            if contact_items and profile_items:
                story.append(Paragraph(sep.join(contact_items), st_contact))
                story.append(Paragraph(sep.join(profile_items), st_contact))
            else:
                story.append(Paragraph(sep.join(contact_items + profile_items), st_contact))

        # ── Section renderers ─────────────────────────────────────────────────
        def render_summary():
            if not cv.summary:
                return []
            out = section_header("summary")
            out.append(Paragraph(_format_bullet_markup(cv.summary), st_body))
            return out

        def render_skills():
            groups = cv.skill_groups
            if not groups and cv.skills:
                from .enhance import group_skills
                groups = group_skills(cv.skills, cv.lang)
            if not groups:
                return []
            out = section_header("skills")
            skill_st = ParagraphStyle(
                "SkillRow",
                parent=st_body,
                spaceBefore=1.3 if scale <= 0.5 else 0.7,
                leading=l_body,
            )
            for cat, items in groups:
                deduped: List[str] = []
                low_set = {i.strip().lower() for i in items if i and i.strip()}
                has_aws_s3 = "aws s3" in low_set
                has_jwt_auth = any("jwt auth" in x for x in low_set)
                has_rest_and_json = "rest apis" in low_set and "json" in low_set
                seen_norm: set[str] = set()
                for i in items:
                    if not i or not i.strip():
                        continue
                    val = "SOLID" if i.strip().lower() == "solid" else i.strip()
                    vl = val.lower()
                    if has_aws_s3 and vl == "aws":
                        continue
                    if has_jwt_auth and vl == "jwt":
                        continue
                    if has_rest_and_json and vl in ("rest/json apis", "rest/json"):
                        continue
                    norm_k = re.sub(r"[\s.-]+", "", vl)
                    if norm_k not in seen_norm:
                        seen_norm.add(norm_k)
                        deduped.append(val)
                clean = [_esc(i) for i in deduped]
                if not clean:
                    continue
                pretty_c = _pretty_cat(cat)
                if pretty_c:
                    out.append(
                        Paragraph(
                            f'<font name="{fn_bold}" color="#0F172A">{_esc(pretty_c)}:</font>&nbsp; {", ".join(clean)}',
                            skill_st,
                        )
                    )
                else:
                    out.append(Paragraph(", ".join(clean), skill_st))
            return out

        def _render_entry_bullets_and_stack(e: Entry, block: List):
            play_links = [u for u in e.links if "play.google.com" in u.lower() or "apps.apple.com" in u.lower()]
            for b in e.bullets:
                if b.lower().startswith("live apps:") and play_links:
                    prefix, rest = b.split(":", 1)
                    names = [a.strip().rstrip(".") for a in rest.split("|") if a.strip()]
                    if len(names) == len(play_links):
                        linked = f' &nbsp;<font name="{fn_bold}" color="#64748B">·</font>&nbsp; '.join(
                            link_markup(n, u, bold_weight=True) for n, u in zip(names, play_links)
                        )
                        block.append(
                            Paragraph(
                                f'<font name="{fn_semi}" color="#0F172A">{_esc(prefix)}:</font>&nbsp; {linked}',
                                st_bullet,
                                bulletText="•",
                            )
                        )
                        continue
                block.append(Paragraph(_format_bullet_markup(b), st_bullet, bulletText="•"))

            if e.stack:
                bullets_joined = " ".join(e.bullets).lower()
                unmentioned = [s for s in e.stack if s.lower() not in bullets_joined]
                if not e.bullets or len(unmentioned) >= 2 or len(e.stack) >= 3:
                    lbl = "Environnement technique" if is_fr else "Technologies"
                    stack_str = ", ".join(_esc(s) for s in e.stack[:12])
                    block.append(Paragraph(f"<i>{lbl}:</i> {stack_str}", st_stack))

        def _workday_safe_date(dt: str) -> str:
            """
            Workday ATS Date-Range Compatibility (ported from ai-job-search 05-cv-templates.md):
            Workday's PDF resume parser only recognizes ASCII hyphens (-) in employment and
            education date ranges and silently drops dates separated by Unicode en/em dashes.
            """
            if not dt:
                return ""
            s = re.sub(r"\s*[\u2012\u2013\u2014\u2015\u2212]+\s*", " - ", dt.strip())
            return re.sub(r"\s{2,}", " ", s)

        def _dedupe_urls(urls: List[str]) -> List[str]:
            seen: Dict[str, str] = {}
            order_keys: List[str] = []
            for raw_u in urls:
                if not raw_u or not raw_u.strip():
                    continue
                u = raw_u.strip()
                key = re.sub(r"^https?://(www\.)?", "", u.lower()).rstrip("/")
                if not key:
                    continue
                if key not in seen:
                    seen[key] = u
                    order_keys.append(key)
                else:
                    prev = seen[key]
                    if u.startswith("https://") and not prev.startswith("https://"):
                        seen[key] = u
            return [seen[k] for k in order_keys]

        def render_experience():
            if not cv.experience:
                return []
            out = section_header("experience")
            for idx, e in enumerate(cv.experience):
                left_top = e.title or e.org or ("Stage / Expérience" if is_fr else "Experience")
                sub_org = e.org if e.title and e.org else ""
                loc_val = e.location or ""
                if sub_org and "," in sub_org and loc_val.strip().lower() == "remote":
                    org_h, org_c = [p.strip() for p in sub_org.rsplit(",", 1)]
                    if org_h and org_c:
                        sub_org, loc_val = org_h, f"{org_c} (Remote)"

                org_links = _dedupe_urls([
                    u for u in e.links
                    if "play.google.com" not in u.lower() and "apps.apple.com" not in u.lower()
                ])
                org_link_parts: List[str] = []
                for u in org_links[:2]:
                    ul = u.lower()
                    lbl = "LinkedIn" if "linkedin.com/company" in ul else _short_url(u)
                    org_link_parts.append(link_markup(lbl, u))
                dot_sep = f' &nbsp;<font name="{fn_bold}" color="#64748B">·</font>&nbsp; '
                if sub_org and org_link_parts:
                    sub_org_html = f'<font name="{fn_bold}" color="#1E293B">{_esc(sub_org)}</font>{dot_sep}{dot_sep.join(org_link_parts)}'
                elif org_link_parts:
                    sub_org_html = dot_sep.join(org_link_parts)
                else:
                    sub_org_html = f'<font name="{fn_bold}" color="#1E293B">{_esc(sub_org)}</font>' if sub_org else ""

                block = [
                    two_col(
                        Paragraph(_esc(left_top), st_role),
                        Paragraph(_esc(_workday_safe_date(e.date_text)), st_date),
                        ratio=0.74,
                        top=0 if idx == 0 else item_gap,
                    )
                ]
                if sub_org_html or loc_val:
                    block.append(
                        two_col(
                            Paragraph(sub_org_html, st_org),
                            Paragraph(_esc(loc_val), st_loc),
                            ratio=0.72,
                            bottom=0.9,
                        )
                    )
                _render_entry_bullets_and_stack(e, block)
                out.append(KeepTogether(block))
            return out

        def render_projects():
            if not cv.projects:
                return []
            out = section_header("projects")
            for idx, e in enumerate(cv.projects):
                p_title = e.title or e.org or ("Projet" if is_fr else "Project")
                m_dash = re.match(r"^(.+?)\s*([—–])\s*(.+)$", p_title)
                if m_dash:
                    title_html = (
                        f'<font name="{fn_bold}" color="#090D16">{_esc(m_dash.group(1).strip())}</font>'
                        f' &nbsp;<font color="#475569">—</font>&nbsp; '
                        f'<font name="{fn_semi}" color="#1E293B">{_esc(m_dash.group(3).strip())}</font>'
                    )
                    left_para = Paragraph(title_html, st_proj_title)
                else:
                    left_para = Paragraph(_esc(p_title), st_role)

                right_parts: List[str] = []
                deduped_proj_links = _dedupe_urls(e.links)
                for u in deduped_proj_links[:2]:
                    if "job-search-two-beryl.vercel.app" in u.lower():
                        continue
                    ul = u.lower()
                    lbl = (
                        "GitHub"
                        if "github.com" in ul
                        else "GitLab"
                        if "gitlab.com" in ul
                        else "cvtomatch.com"
                        if "cvtomatch.com" in ul
                        else "Live Demo"
                        if any(h in ul for h in ("vercel.app", "netlify.app", "herokuapp.com", "github.io"))
                        else _short_url(u)
                    )
                    right_parts.append(link_markup(lbl, u, bold_weight=True))
                if e.date_text:
                    right_parts.append(_esc(_workday_safe_date(e.date_text)))
                right_html = '&nbsp;&nbsp;<font color="#94A3B8">·</font>&nbsp;&nbsp;'.join(right_parts)
                right_style = st_link if right_parts and deduped_proj_links else st_date

                block = [
                    two_col(
                        left_para,
                        Paragraph(right_html, right_style),
                        ratio=0.78,
                        top=0 if idx == 0 else item_gap,
                    )
                ]
                if e.org and e.title:
                    block.append(Paragraph(_esc(e.org), st_org))
                _render_entry_bullets_and_stack(e, block)
                out.append(KeepTogether(block))
            return out

        def render_education():
            if not cv.education:
                return []
            out = section_header("education")
            for idx, e in enumerate(cv.education):
                top_left = e.title or e.org
                sub_left = e.org if e.title and e.org else ""
                loc_val = e.location or ""
                if not is_fr:
                    if "politehnica bucharest" in sub_left.lower() and loc_val.strip().lower() == "romania":
                        loc_val = "Bucharest, Romania"
                    if sub_left.strip().lower() == "faculty of sciences" and "monastir" in loc_val.lower():
                        sub_left = "Faculty of Sciences of Monastir"
                edu_links = _dedupe_urls(e.links)
                edu_url = edu_links[0] if edu_links else ""
                top_left_html = link_markup(top_left, edu_url, bold_weight=True) if (edu_url and not sub_left) else _esc(top_left)
                sub_left_html = link_markup(sub_left, edu_url) if (edu_url and sub_left) else _esc(sub_left)
                block = [
                    two_col(
                        Paragraph(top_left_html, st_role),
                        Paragraph(_esc(_workday_safe_date(e.date_text)), st_date),
                        ratio=0.78,
                        top=0 if idx == 0 else (item_gap * 0.9),
                    )
                ]
                if sub_left or loc_val:
                    block.append(
                        two_col(
                            Paragraph(sub_left_html, st_org),
                            Paragraph(_esc(loc_val), st_loc),
                            ratio=0.76,
                            bottom=0.5,
                        )
                    )
                for b in e.bullets[:2]:
                    block.append(Paragraph(_esc(b), st_bullet, bulletText="•"))
                out.append(KeepTogether(block))
            return out

        def render_simple_list(sec_key: str, items: List[str]):
            clean = [i.strip() for i in items if i and i.strip()]
            if not clean:
                return []
            out = section_header(sec_key)
            if len(clean) <= 3 and all(len(c) < 55 for c in clean):
                out.append(Paragraph('&nbsp;&nbsp;<font color="#94A3B8">·</font>&nbsp;&nbsp;'.join(_esc(c) for c in clean), st_body))
            else:
                for c in clean:
                    out.append(Paragraph(_esc(c), st_bullet, bulletText="•"))
            return out

        def render_languages():
            if not cv.languages:
                return []
            formatted = []
            for l in cv.languages:
                name = (
                    l.get("name_fr" if is_fr else "name_en")
                    or l.get("lang_fr" if is_fr else "lang_en")
                    or l.get("name_en")
                    or l.get("lang")
                    or ""
                )
                raw_lvl = l.get("level_fr" if is_fr else "level_en") or l.get("level") or ""
                lvl = _clean_lang_level(raw_lvl)
                if not name:
                    continue
                nm_nb = _esc(name).replace(" ", "&nbsp;")
                lv_nb = _esc(lvl).replace(" ", "&nbsp;")
                item = (
                    f'<font name="{fn_bold}" color="#0F172A">{nm_nb}</font>&nbsp;<font color="#475569">({lv_nb})</font>'
                    if lvl
                    else f'<font name="{fn_bold}" color="#0F172A">{nm_nb}</font>'
                )
                formatted.append(item)
            if not formatted:
                return []
            out = section_header("languages")
            out.append(Paragraph(f'&nbsp;&nbsp;&nbsp;<font name="{fn_bold}" color="#64748B">·</font>&nbsp;&nbsp;&nbsp;'.join(formatted), st_body))
            return out

        def render_competencies():
            return []

        dispatch = {
            "summary": render_summary,
            "competencies": render_competencies,
            "skills": render_skills,
            "experience": render_experience,
            "projects": render_projects,
            "education": render_education,
            "certifications": lambda: render_simple_list("certifications", cv.certifications),
            "awards": lambda: render_simple_list("awards", cv.awards),
            "activities": lambda: render_simple_list("activities", cv.activities),
            "languages": render_languages,
        }

        for sec in order:
            fn = dispatch.get(sec)
            if fn:
                story.extend(fn())

        def _draw_accent_frame(canv, _doc):
            canv.saveState()
            canv.setFillColor(ACCENT)
            canv.rect(0, A4[1] - 4.0, A4[0], 4.0, stroke=0, fill=1)
            canv.restoreState()

        doc.build(story, onFirstPage=_draw_accent_frame)
        pdf_bytes = buf.getvalue()
        buf.close()
        return pdf_bytes, getattr(doc, "page", 1)

    def _is_thin_second_page(pdf_data: bytes) -> bool:
        try:
            from pypdf import PdfReader
            reader = PdfReader(io.BytesIO(pdf_data))
            if len(reader.pages) != 2:
                return False
            p1 = len((reader.pages[0].extract_text() or "").strip())
            p2 = len((reader.pages[1].extract_text() or "").strip())
            return p1 > 300 and p2 < 0.35 * p1
        except Exception:
            return False

    total_entries = len(cv.experience) + len(cv.projects)
    total_bullets = sum(len(e.bullets) for e in cv.experience + cv.projects)
    if total_entries <= 3 and total_bullets <= 8:
        gen_bytes, gen_pages = _build(scale=-0.8)
        if gen_pages == 1:
            return gen_bytes

    pdf_bytes, pages = _build(scale=0.0)
    target_pages = 1 if (pages == 2 and _is_thin_second_page(pdf_bytes)) else max_pages
    if pages <= target_pages:
        # Try slightly more generous spacing if there is room on target_pages
        for s_try in (-0.45, -0.25, -0.1):
            b_try, p_try = _build(scale=s_try)
            if p_try <= target_pages:
                return b_try
        return pdf_bytes

    for s in (0.15, 0.3, 0.45, 0.6, 0.75, 0.9, 1.1, 1.35, 1.65, 2.0, 2.5, 3.0):
        cand_bytes, cand_pages = _build(scale=s)
        if cand_pages <= target_pages:
            return cand_bytes
        if target_pages == max_pages:
            pdf_bytes = cand_bytes
    return pdf_bytes
