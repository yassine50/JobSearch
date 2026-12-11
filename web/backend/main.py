import os
import time
import threading
import urllib.request
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse

from .utils import ensure_project_root_on_path
ensure_project_root_on_path()

from .database import engine, Base, init_db
from . import gmail_oauth
from .routers import (
    auth,
    jobs,
    cv,
    recruiter,
    email,
    tracker,
    coverletter,
    linkedin_posts,
    power,
    extension,
    admin,
    billing,
)

Base.metadata.create_all(bind=engine)
init_db()

app = FastAPI(title="CVtoMatch API", version="2.0.0")

app.add_middleware(GZipMiddleware, minimum_size=800)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.middleware("http")
async def fix_double_api_prefix(request, call_next):
    if request.url.path.startswith("/api/api/"):
        request.scope["path"] = request.url.path[4:]
    return await call_next(request)


_PUBLIC_PAID_EXEMPT_PREFIXES = (
    "/api/auth/",
    "/api/billing/",
    "/api/admin/",
    "/api/health",
    "/api/email/google/callback",
    "/api/jobs/search",
    "/api/jobs/scraper-config",
    "/api/linkedin-posts/search",
    "/api/linkedin-posts/account-status",
    "/api/linkedin-posts/suggest-tags",
)
_PAID_API_PREFIXES = (
    "/api/cv",
    "/api/coverletter",
    "/api/tracker",
    "/api/email",
    "/api/recruiter",
    "/api/power",
    "/api/extension",
    "/api/linkedin-posts",
    "/api/jobs",
)


@app.middleware("http")
async def enforce_paid_subscription(request, call_next):
    if request.method == "OPTIONS":
        return await call_next(request)
    path = request.url.path
    if not any(path.startswith(p) for p in _PAID_API_PREFIXES):
        return await call_next(request)
    if any(path.startswith(p) for p in _PUBLIC_PAID_EXEMPT_PREFIXES):
        # Allow GET /api/jobs/scraper-config publicly, but gate POST/writes
        if not (path.startswith("/api/jobs/scraper-config") and request.method != "GET"):
            return await call_next(request)

    auth_header = request.headers.get("authorization") or ""
    if not auth_header.lower().startswith("bearer "):
        # Let the route's own Depends(get_current_user) return 401
        return await call_next(request)

    token = auth_header.split(" ", 1)[1].strip()
    if not token:
        return await call_next(request)

    try:
        from jose import jwt as _jwt
        from .auth import SECRET_KEY, ALGORITHM
        from .billing import has_active_subscription
        from .database import SessionLocal
        from . import models
        from fastapi.responses import JSONResponse

        payload = _jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
        email = (payload.get("sub") or "").strip()
        if email:
            db = SessionLocal()
            try:
                user = db.query(models.User).filter(models.User.email == email).first()
                if user and not has_active_subscription(user):
                    return JSONResponse(
                        status_code=402,
                        content={
                            "detail": "An active CVtoMatch Pro subscription is required to use this feature.",
                            "code": "subscription_required",
                            "billing_url": "/billing",
                        },
                        headers={"X-Billing-Required": "true"},
                    )
            finally:
                db.close()
    except Exception:
        # Invalid/expired token -> let normal 401 auth handler respond
        pass

    return await call_next(request)


for router in [
    auth.router,
    billing.router,
    jobs.router,
    cv.router,
    recruiter.router,
    gmail_oauth.router,
    email.router,
    tracker.router,
    coverletter.router,
    linkedin_posts.router,
    power.router,
    extension.router,
    admin.router,
]:
    app.include_router(router)

frontend_dir = os.path.join(os.path.dirname(__file__), "..", "frontend")
dist_dir = os.path.join(frontend_dir, "dist")
assets_dir = os.path.join(dist_dir, "assets")


@app.get("/health")
@app.get("/api/health")
def health():
    return {"status": "ok", "version": "2.0.0"}


def _render_keep_alive_worker():
    """Pings Render's external URL every 10 minutes so the free instance stays warm."""
    target_base = (
        os.getenv("RENDER_EXTERNAL_URL")
        or os.getenv("BACKEND_PUBLIC_URL")
        or "https://job-searcher-api-ux4i.onrender.com"
    ).rstrip("/")
    health_url = f"{target_base}/health"
    while True:
        time.sleep(600)  # 10 minutes
        try:
            req = urllib.request.Request(health_url, headers={"User-Agent": "CVtoMatch-KeepAlive/1.0"})
            with urllib.request.urlopen(req, timeout=10):
                pass
        except Exception:
            pass


def _warm_open_feeds_worker():
    """Pre-warms remote job boards, HN Who is Hiring, and ATS feeds in the background so first search is fast."""
    time.sleep(1.5)
    try:
        from .open_sources import fetch_open_source
        fetch_open_source("remote_boards", ["software engineer"])
        fetch_open_source("hackernews", ["software engineer"])
        fetch_open_source("ats", ["software engineer"])
    except Exception:
        pass


@app.on_event("startup")
def start_keep_alive():
    import sys
    threading.Thread(target=_warm_open_feeds_worker, daemon=True).start()
    if sys.platform.startswith("linux") or os.getenv("ENABLE_DAILY_DIGEST_WORKER") == "1":
        from .auto_dispatcher import run_daily_digest_for_all_users
        threading.Thread(target=run_daily_digest_for_all_users, daemon=True).start()
    if os.getenv("RENDER") or os.getenv("RENDER_EXTERNAL_URL"):
        t = threading.Thread(target=_render_keep_alive_worker, daemon=True)
        t.start()


# Serve Back Office Control Center at /backoffice
backoffice_html = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", "backoffice", "index.html"))


@app.get("/backoffice")
@app.get("/backoffice/")
def serve_backoffice():
    if os.path.exists(backoffice_html):
        return FileResponse(backoffice_html, media_type="text/html")
    from fastapi import HTTPException
    raise HTTPException(status_code=404, detail="Backoffice index.html not found")


# Serve built React SPA in production
if os.path.exists(dist_dir) and os.path.exists(assets_dir):
    app.mount("/assets", StaticFiles(directory=assets_dir), name="assets")

    @app.get("/{full_path:path}")
    def serve_spa(full_path: str):
        if full_path.startswith("api/"):
            from fastapi import HTTPException
            raise HTTPException(status_code=404, detail="API endpoint not found")
        return FileResponse(os.path.join(dist_dir, "index.html"))
