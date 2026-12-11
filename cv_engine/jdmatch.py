"""
Job-description alignment helpers used by the tailoring pipeline to push the ATS match as close to
100% as the candidate's real profile allows.

What the ATS scorer (`cv_matcher.compute_match`) rewards, and how each helper addresses it:
  • tech skills in a Skills section (40%)      → tailor.py bridges every JD skill into the skills section
  • wording similarity with the JD (30%)       → `jd_key_phrases` + Core Competencies + summary focus line,
                                                 `prune_for_relevance` removes off-topic noise that dilutes it
  • role title (15%)                           → headline alignment (tailor._select_headline)
  • soft skills (8%)                           → `jd_soft_skills` surfaced in Core Competencies

Honesty boundary: nothing here invents employers, job titles, dates, degrees or metrics. In honest mode
only phrases already evidenced in the CV are surfaced.
"""
from __future__ import annotations

import re
from typing import Dict, Iterable, List, Sequence

from .lexicon import canonical_tech

_STOP = {
    "a", "an", "the", "and", "or", "of", "to", "in", "on", "for", "with", "by", "at", "as", "is", "are", "be",
    "we", "you", "our", "your", "will", "can", "must", "should", "have", "has", "that", "this", "these", "those",
    "it", "its", "their", "them", "who", "what", "which", "from", "into", "across", "within", "via", "such", "etc",
    "plus", "also", "including", "other", "any", "all", "more", "most", "very", "well", "per", "e.g", "i.e",
    "looking", "hiring", "seeking", "join", "team", "role", "position", "candidate", "ideal", "company",
    "experience", "experienced", "knowledge", "understanding", "familiarity", "proficiency", "proficient",
    "ability", "able", "skills", "skill", "strong", "excellent", "good", "solid", "proven", "great", "deep",
    "required", "requirements", "requirement", "preferred", "nice", "bonus", "responsibilities", "qualifications",
    "years", "year", "minimum", "least", "degree", "bachelor", "bachelor's", "master", "master's", "relevant",
    "related", "field", "similar", "equivalent", "new", "using", "use", "used", "based", "work", "working",
    "environment", "opportunity", "help", "make", "ensure", "need", "needs", "like", "want", "someone", "day",
    "le", "la", "les", "des", "du", "de", "et", "ou", "en", "un", "une", "pour", "avec", "sur", "dans", "nous",
    "vous", "votre", "notre", "est", "sont", "aux", "au", "par",
}

# Leading verbs stripped from responsibility clauses: "design data models" -> "data models"
_VERBS = {
    "build", "building", "maintain", "maintaining", "design", "designing", "develop", "developing", "create",
    "implement", "implementing", "ensure", "ensuring", "collaborate", "collaborating", "communicate", "provide",
    "providing", "troubleshoot", "troubleshooting", "manage", "managing", "document", "documenting", "install",
    "configure", "handle", "handling", "resolve", "resolving", "meet", "escalate", "support", "supporting",
    "lead", "leading", "drive", "own", "deliver", "delivering", "write", "writing", "test", "testing", "deploy",
    "deploying", "monitor", "monitoring", "optimize", "optimizing", "improve", "improving", "analyze", "analyse",
    "analyzing", "perform", "conduct", "participate", "contribute", "coordinate", "review", "mentor", "train",
    "define", "plan", "track", "report", "prepare", "assist", "process", "respond", "answer", "identify",
    "migrate", "integrate", "integrating", "automate", "automating", "scale", "architect", "gather", "translate",
}

_PEOPLE = {"scientists", "engineers", "developers", "stakeholders", "colleagues", "managers", "members",
           "teammates", "clients", "users", "partners", "peers", "people", "staff", "analysts"}

_ACRONYMS = {"etl", "elt", "api", "apis", "rest", "sql", "nosql", "ci", "cd", "ci/cd", "aws", "gcp", "kpi", "kpis",
             "sla", "slas", "crm", "erp", "ui", "ux", "qa", "it", "bi", "ml", "ai", "nlp", "seo", "hr", "itil",
             "saas", "b2b", "b2c", "os", "macos", "ios", "mvp"}

SOFT_DISPLAY = {
    "communication": "Communication", "teamwork": "Teamwork", "leadership": "Leadership",
    "problem solving": "Problem Solving", "problem-solving": "Problem Solving", "time management": "Time Management",
    "attention to detail": "Attention to Detail", "empathy": "Empathy", "mentoring": "Mentoring",
    "collaboration": "Cross-functional Collaboration", "customer service": "Customer Service",
    "adaptability": "Adaptability", "critical thinking": "Critical Thinking", "creativity": "Creativity",
    "stakeholder management": "Stakeholder Management", "project management": "Project Management",
    "organization": "Organisation", "multitasking": "Multitasking", "negotiation": "Negotiation",
    "presentation": "Presentation Skills", "analytical": "Analytical Thinking",
}


def _display_phrase(words: Sequence[str]) -> str:
    out = []
    for w in words:
        c = canonical_tech(w)
        lw = w.lower()
        if c and c.lower() == lw and len(w) > 2:
            out.append(c)
        elif lw in _ACRONYMS:
            special = {"macos": "macOS", "ios": "iOS", "apis": "APIs", "kpis": "KPIs", "slas": "SLAs"}
            out.append(special.get(lw, w.upper()))
        else:
            out.append(w.capitalize() if w.islower() else w)
    return " ".join(out)


def _tokens(text: str) -> List[str]:
    return re.findall(r"[A-Za-zÀ-ÿ0-9][A-Za-zÀ-ÿ0-9+#./'-]*", text or "")


_DEGREE_CLAUSE = re.compile(r"\b(degree|bachelor|master|diploma|licen[cs]e|dipl[oô]me|phd|bac\s*\+)", re.I)
_LANG_NAMES = {"english", "french", "spanish", "german", "arabic", "italian", "portuguese", "chinese", "russian",
               "turkish", "dutch", "romanian", "anglais", "français", "francais", "espagnol", "allemand", "arabe"}
try:
    from cv_matcher import TECH_SKILLS as _MATCHER_TECH
    _TECH_KEYS = {str(k).lower() for k in _MATCHER_TECH}
except Exception:  # pragma: no cover
    _TECH_KEYS = set()


_COMPETENCY_PATTERNS = [
    (r"\bcross[- ]platform\b|\bios\s*(?:and|&|/)\s*android\b|\bflutter\b", "Cross-Platform Mobile Development"),
    (r"\bclean\s+architecture\b|\bmodular\s+architecture\b|\bhexagonal\b|\bmvvm\b", "Clean Architecture"),
    (r"\bstate\s+management\b|\bbloc\b|\briverpod\b|\bprovider\b|\bredux\b", "State Management"),
    (r"\brest(?:ful)?\s+apis?\b|\bapi\s+integration\b|\bapi\s+design\b|\bgraphql\b", "RESTful API Integration"),
    (r"\bperformance\s+(?:optimization|tuning)\b|\bload\s+time\b|\blatency\b|\bprofiling\b", "Performance Optimization"),
    (r"\bci\s*/\s*cd\b|\bcontinuous\s+integration\b|\bgithub\s+actions\b|\brelease\s+automation\b", "CI/CD & Release Automation"),
    (r"\bapp\s+store\b|\bgoogle\s+play\b|\bplay\s+console\b|\bcode\s+signing\b", "App Store & Google Play Release"),
    (r"\bunit\s+test|\bwidget\s+test|\bintegration\s+test|\btest\s+coverage\b|\btdd\b|\bautomated\s+testing\b", "Automated Unit & Widget Testing"),
    (r"\bfull[- ]?stack\b|\bweb\s+applications?\b|\bfrontend\b.*\bbackend\b", "Full-Stack Application Development"),
    (r"\bresponsive\s+(?:ui|design)\b|\bui\s*/\s*ux\b|\bmaterial\s*3?\b|\bdesign\s+systems?\b", "Responsive UI/UX Engineering"),
    (r"\bfirebase\b|\bcloud\s+functions\b|\bserverless\b|\baws\b|\bgcp\b|\bazure\b", "Cloud & Serverless Architecture"),
    (r"\breal[- ]time\b|\bwebsockets?\b|\bpush\s+notifications?\b|\bfcm\b|\boffline[- ]first\b", "Real-Time Data Synchronization"),
    (r"\bdatabase\s+design\b|\bdata\s+modeling\b|\bsql\b|\bpostgresql\b|\bfirestore\b", "Database Design & Persistence"),
    (r"\bai[- ]assisted\b|\bllm\b|\bgenerative\s+ai\b|\bai\s+agents?\b", "AI-Assisted Software Engineering"),
    (r"\bauthentication\b|\boauth\b|\bjwt\b|\bapplication\s+security\b", "Authentication & Security"),
    (r"\bcrashlytics\b|\bmonitoring\b|\bobservability\b|\bdebugging\b|\btroubleshooting\b", "Debugging & Crash Monitoring"),
    (r"\bagile\b|\bscrum\b|\bsprints?\b|\bkanban\b", "Agile / Scrum Delivery"),
    (r"\bcode\s+reviews?\b|\bmentoring\b|\bclean\s+code\b|\bbest\s+practices\b", "Code Review & Clean Code"),
    (r"\bscalable\b|\bhigh[- ]availability\b|\bdistributed\s+systems?\b|\bmicroservices?\b", "Scalable System Design"),
    (r"\betl\b|\bdata\s+pipelines?\b|\bdata\s+quality\b", "Data Pipelines & Processing"),
]


def jd_key_phrases(job_description: str, job_title: str = "", limit: int = 10,
                   exclude: Iterable[str] = ()) -> List[str]:
    """Curated, recruiter-grade competency phrases matched from the JD (never raw sentence fragments)."""
    jd = f"{job_title or ''}\n{job_description or ''}"
    excl = {e.lower() for e in exclude}
    kept: List[str] = []
    for pat, label in _COMPETENCY_PATTERNS:
        if label.lower() in excl:
            continue
        if re.search(pat, jd, re.I) and label not in kept:
            kept.append(label)
            if len(kept) >= limit:
                break
    return kept


def jd_soft_skills(breakdown: Dict, job_description: str = "") -> List[str]:
    seen: List[str] = []
    for s in list(breakdown.get("matched_soft") or []) + list(breakdown.get("missing_soft") or []):
        d = SOFT_DISPLAY.get(s.lower(), s.title())
        if d not in seen:
            seen.append(d)
    # The ATS dictionary misses common phrasings ("problem-solving", "attention to detail") — scan the JD too
    for pat, disp in _SOFT_PATTERNS:
        if re.search(pat, job_description or "", re.I) and disp not in seen:
            seen.append(disp)
    return seen


_SOFT_PATTERNS = [
    (r"\bproblem[- ]solving\b", "Problem Solving"), (r"\battention to detail\b|\bdetail[- ]oriented\b", "Attention to Detail"),
    (r"\bteam ?work\b|\bteam player\b", "Teamwork"), (r"\bcommunicat", "Communication"),
    (r"\bempath", "Empathy"), (r"\btime management\b", "Time Management"), (r"\bleadership\b", "Leadership"),
    (r"\bmentor", "Mentoring"), (r"\bcustomer service\b", "Customer Service"),
    (r"\bcollaborat", "Cross-functional Collaboration"), (r"\badaptab", "Adaptability"),
    (r"\bmulti-?tasking\b", "Multitasking"), (r"\bcritical thinking\b", "Critical Thinking"),
    (r"\bstakeholder", "Stakeholder Management"), (r"\borgani[sz]ation(?:al)? skills\b|\borgani[sz]ed\b", "Organisation"),
    (r"\banalytical\b", "Analytical Thinking"), (r"\bownership\b", "Ownership"),
]

_COMMON_CAPS = {
    "we", "you", "our", "the", "a", "an", "and", "or", "for", "with", "in", "on", "to", "of", "as", "is", "are",
    "experience", "strong", "excellent", "knowledge", "must", "nice", "plus", "bonus", "requirements", "required",
    "responsibilities", "about", "what", "who", "why", "how", "join", "senior", "junior", "lead", "remote",
    "hybrid", "full", "time", "part", "contract", "bachelor", "master", "degree", "phd", "years", "year", "team",
    "company", "role", "position", "job", "salary", "benefits", "location", "office", "work", "monday", "friday",
    "january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november",
    "december", "europe", "usa", "uk", "eu", "ok", "etc", "i", "it", "all", "any", "please", "apply",
}


_EXTRA_KNOWN_TOOLS = {
    "zendesk": "Zendesk", "salesforce": "Salesforce", "servicenow": "ServiceNow",
    "itil": "ITIL", "codemagic": "Codemagic", "fastlane": "Fastlane",
    "datadog": "Datadog", "sentry": "Sentry", "mixpanel": "Mixpanel",
    "amplitude": "Amplitude", "bitrise": "Bitrise", "appcenter": "App Center",
    "testflight": "TestFlight", "sonarqube": "SonarQube", "postman": "Postman",
    "swagger": "Swagger", "openapi": "OpenAPI", "grafana": "Grafana",
}


def jd_named_tools(job_description: str, cv_text: str, job_title: str = "", company: str = "",
                   limit: int = 8) -> List[str]:
    """
    Recognized tools/platforms/standards named in the JD that the CV lacks
    (never random capitalized words or sentence fragments).
    """
    jd = job_description or ""
    low_cv = (cv_text or "").lower()
    skip = {w.lower() for w in _tokens(job_title)} | {w.lower() for w in _tokens(company)} | _LANG_NAMES
    out: List[str] = []
    for m in re.finditer(r"[A-Za-z][A-Za-z0-9+#]*(?:[./][A-Za-z0-9+#]+)*", jd):
        w = m.group(0).strip("./")
        lw = w.lower()
        if len(w) < 2 or lw in skip or lw in _COMMON_CAPS or lw in _STOP:
            continue
        disp = canonical_tech(w) or _EXTRA_KNOWN_TOOLS.get(lw)
        if not disp:
            continue
        if re.search(r"(?<![\w])" + re.escape(lw) + r"(?![\w])", low_cv):
            continue
        if disp.lower() not in {o.lower() for o in out}:
            out.append(disp)
        if len(out) >= limit:
            break
    return out


def build_core_competencies(phrases: List[str], soft: List[str], cv_text: str, mode: str,
                            limit: int = 12) -> List[str]:
    """Competency list for the CV. Honest mode keeps only items already evidenced in the CV text."""
    low_cv = (cv_text or "").lower()
    items: List[str] = []
    for p in phrases + soft:
        if mode != "full_match":
            words = [w for w in re.findall(r"[a-zà-ÿ0-9+#]+", p.lower()) if w not in _STOP]
            if not words or not all(w in low_cv for w in words):
                continue
        if p.lower() not in {i.lower() for i in items}:
            items.append(p)
        if len(items) >= limit:
            break
    return items


def _rel(text: str, keywords: Sequence[str]) -> int:
    t = (text or "").lower()
    return sum(1 for k in keywords if k and re.search(r"(?<![\w])" + re.escape(k.lower()) + r"(?![\w])", t))


_TOOLISH_CAT = re.compile(r"tool|ide|other|autres|outils|misc|additional|software|environment", re.I)


def prune_for_relevance(cv, keywords: Sequence[str], mode: str) -> List[str]:
    """
    Remove off-topic noise that dilutes JD similarity, without deleting real experience:
      • tool-ish skill categories keep relevant items + at most 4 others
      • fully irrelevant tool-ish categories are dropped when ≥3 categories remain
      • with >3 projects, projects with zero JD relevance are dropped (best 3 always kept)
    Returns human-readable notes.
    """
    if mode != "full_match":
        return []
    notes: List[str] = []
    groups = list(cv.skill_groups or [])
    new_groups = []
    dropped_items = 0
    for cat, items in groups:
        if _TOOLISH_CAT.search(cat or "") and "additional technologies" not in (cat or "").lower():
            rel = [i for i in items if _rel(i, keywords)]
            other = [i for i in items if i not in rel]
            keep = rel + other[:4]
            if not rel and len(groups) >= 4:
                dropped_items += len(items)
                continue
            dropped_items += len(items) - len(keep)
            new_groups.append((cat, keep))
        else:
            new_groups.append((cat, items))
    if dropped_items:
        cv.skill_groups = new_groups
        notes.append(f"Trimmed {dropped_items} off-topic tools from the skills section to sharpen JD focus.")
    if len(cv.projects) > 5:
        scored = sorted(cv.projects, key=lambda p: -_rel(" ".join([p.title, p.org] + p.bullets + p.stack), keywords))
        keep = scored[:5] + [p for p in scored[5:] if _rel(" ".join([p.title, p.org] + p.bullets + p.stack), keywords)]
        if len(keep) < len(cv.projects):
            notes.append(f"Omitted {len(cv.projects) - len(keep)} project(s) unrelated to the role.")
            cv.projects = [p for p in cv.projects if p in keep]
    return notes


def pdf_text(pdf_bytes: bytes) -> str:
    """Text layer of the rendered PDF — the tailored score is computed on what recruiters' ATS will read."""
    try:
        import io
        from pypdf import PdfReader
        return "\n".join((p.extract_text() or "") for p in PdfReader(io.BytesIO(pdf_bytes)).pages)
    except Exception:
        return ""
