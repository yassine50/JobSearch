import sys, os, json, base64, urllib.request, ssl, certifi

ROOT_DIR = "/Users/yassine/Downloads/JobSpy-main"
if ROOT_DIR not in sys.path:
    sys.path.insert(0, ROOT_DIR)

OUT_DIR = "/Users/yassine/Downloads/JobSpy-main/jobspy/tailored_cvs"
os.makedirs(OUT_DIR, exist_ok=True)
TOKEN = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJ5YXNzaW5leW91c3NlZnd4QGdtYWlsLmNvbSIsImV4cCI6MTc5NjM4OTI5M30.Avoo1zd2tV4TuC96TNLXGWh-7hDZNxz30oYdY23ZwAc"
SSL_CTX = ssl.create_default_context(cafile=certifi.where())
SOURCE_CV_PATH = f"{OUT_DIR}/_active_cvtomatch_persona.pdf"

def _get_source_cv_bytes():
    if os.path.exists(SOURCE_CV_PATH) and os.path.getsize(SOURCE_CV_PATH) > 1000:
        return open(SOURCE_CV_PATH, "rb").read()
    req = urllib.request.Request(
        "https://www.cvtomatch.com/api/cv/download",
        headers={"Authorization": f"Bearer {TOKEN}"},
        method="GET"
    )
    data = urllib.request.urlopen(req, timeout=25, context=SSL_CTX).read()
    with open(SOURCE_CV_PATH, "wb") as f:
        f.write(data)
    return data

def tailor(company, job_title, job_description, slug):
    from cv_engine.tailor import tailor_cv_pipeline
    src_bytes = _get_source_cv_bytes()
    res = tailor_cv_pipeline(
        cv_text="",
        job_title=job_title,
        company=company,
        job_description=job_description,
        cv_pdf_bytes=src_bytes,
        mode="full_match",
        filename="YassineYoussefResume_en (1).pdf",
    )
    pdf_bytes = res["pdf_bytes"]
    b64 = base64.b64encode(pdf_bytes).decode("ascii")
    pdf_path = f"{OUT_DIR}/CV_Yassine_Youssef_{slug}.pdf"
    b64_path = f"{OUT_DIR}/b64_{slug}.txt"
    js_path = f"{OUT_DIR}/upload_{slug}.js"
    with open(pdf_path, "wb") as f:
        f.write(pdf_bytes)
    with open(b64_path, "w") as f:
        f.write(b64[:35000] + "\n" + b64[35000:])
    js_code = f"""(btn) => {{
  const b64 = "{b64}";
  const bin = atob(b64);
  const arr = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
  const file = new File([arr], "CV_Yassine_Youssef_{slug}.pdf", {{ type: "application/pdf" }});
  const dt = new DataTransfer();
  dt.items.add(file);
  if (!btn) {{
    btn = Array.from(document.querySelectorAll('button, label')).find(el => el.innerText && el.innerText.includes('Importer le CV'));
  }}
  if (btn) {{
    let captured = null;
    const orig = HTMLInputElement.prototype.click;
    HTMLInputElement.prototype.click = function() {{ captured = this; }};
    btn.click();
    HTMLInputElement.prototype.click = orig;
    const inp = captured || document.querySelector('input[type="file"]');
    if (inp) {{
      inp.files = dt.files;
      inp.dispatchEvent(new Event('change', {{ bubbles: true }}));
      return "uploaded_li";
    }}
  }}
  const inp = document.querySelector('#_systemfield_resume') || document.querySelectorAll('input[type="file"]')[1] || document.querySelector('input[type="file"]');
  if (inp) {{
    inp.files = dt.files;
    inp.dispatchEvent(new Event('change', {{ bubbles: true }}));
    return "uploaded_ashby";
  }}
  return "no_input";
}}"""
    with open(js_path, "w") as f:
        f.write(js_code)
    orig = res.get("original_score")
    tail = res.get("tailored_score")
    hl = res.get("target_headline")
    print(f"[CVtoMatch Tailor CV] {company} - {job_title}: {orig}% -> {tail}% | Headline: {hl} | Saved: {pdf_path} ({len(pdf_bytes)} bytes, NO CORE COMPETENCIES)")
    print("  Matched:", res.get("matched_skills", [])[:10])
    print("  Bridged:", res.get("bridged_skills", [])[:10])
    return pdf_path, orig, tail, b64

if __name__ == "__main__":
    tailor(sys.argv[1], sys.argv[2], sys.argv[3], sys.argv[4])
