from __future__ import annotations

import logging
import time
from contextlib import asynccontextmanager
from datetime import datetime, timezone

from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from starlette.routing import BaseRoute

from routers.ai_verify import router as ai_verify_router
from routers.credits import router as credits_router
from routers.dao import router as dao_router
from routers.honeypot import router as honeypot_router
from routers.marketplace import router as marketplace_router

load_dotenv()

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s | %(levelname)s | %(message)s",
)
logger = logging.getLogger("carbonshield-backend")


def _route_table(routes: list[BaseRoute]) -> list[str]:
    rows: list[str] = []
    for route in routes:
        methods = getattr(route, "methods", None)
        path = getattr(route, "path", None)
        if not methods or not path:
            continue
        clean_methods = sorted(method for method in methods if method not in {"HEAD", "OPTIONS"})
        if not clean_methods:
            continue
        rows.append(f"{','.join(clean_methods):<12} {path}")
    return rows


def _print_startup_banner(app: FastAPI) -> None:
    green = "\033[92m"
    cyan = "\033[96m"
    yellow = "\033[93m"
    reset = "\033[0m"
    line = f"{green}{'=' * 68}{reset}"

    print(line)
    print(f"{cyan}CarbonShield Backend Running on port 8000{reset}")
    print(f"{yellow}Registered routes:{reset}")
    for row in _route_table(app.routes):
        print(f"  {row}")
    print(line)


@asynccontextmanager
async def lifespan(app: FastAPI):
    logger.info("Lifespan startup: initializing CarbonShield services")
    yield
    logger.info("Lifespan shutdown: CarbonShield services stopped cleanly")


app = FastAPI(
    title="CarbonShield Backend",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.middleware("http")
async def request_logging_middleware(request: Request, call_next):
    started = time.perf_counter()
    try:
        response = await call_next(request)
    except Exception as exc:  # pragma: no cover - hard safety net
        elapsed_ms = round((time.perf_counter() - started) * 1000, 2)
        logger.exception(
            "request_failed method=%s path=%s status=%s time_ms=%s",
            request.method,
            request.url.path,
            500,
            elapsed_ms,
        )
        return JSONResponse(
            status_code=500,
            content={
                "error": "internal_server_error",
                "message": "Unexpected server error",
                "path": request.url.path,
                "timestamp": datetime.now(timezone.utc).isoformat(),
                "details": str(exc),
            },
        )

    elapsed_ms = round((time.perf_counter() - started) * 1000, 2)
    logger.info(
        "request method=%s path=%s status=%s time_ms=%s",
        request.method,
        request.url.path,
        response.status_code,
        elapsed_ms,
    )
    return response


@app.exception_handler(HTTPException)
async def http_exception_handler(request: Request, exc: HTTPException):
    return JSONResponse(
        status_code=exc.status_code,
        content={
            "error": "http_error",
            "message": exc.detail,
            "path": request.url.path,
            "timestamp": datetime.now(timezone.utc).isoformat(),
        },
    )


@app.exception_handler(RequestValidationError)
async def validation_exception_handler(request: Request, exc: RequestValidationError):
    return JSONResponse(
        status_code=422,
        content={
            "error": "validation_error",
            "message": "Invalid request payload",
            "path": request.url.path,
            "timestamp": datetime.now(timezone.utc).isoformat(),
            "details": exc.errors(),
        },
    )


@app.exception_handler(Exception)
async def global_exception_handler(request: Request, exc: Exception):
    logger.exception("Unhandled exception on %s %s", request.method, request.url.path)
    return JSONResponse(
        status_code=500,
        content={
            "error": "internal_server_error",
            "message": "Unexpected server error",
            "path": request.url.path,
            "timestamp": datetime.now(timezone.utc).isoformat(),
            "details": str(exc),
        },
    )


@app.on_event("startup")
async def startup_event() -> None:
    print("CarbonShield Backend Running on port 8000")
    _print_startup_banner(app)


@app.get("/health")
async def health_check() -> dict[str, str]:
    return {
        "status": "ok",
        "timestamp": datetime.now(timezone.utc).isoformat(),
        "version": "1.0.0",
    }


app.include_router(credits_router)
app.include_router(marketplace_router)
app.include_router(ai_verify_router)
app.include_router(honeypot_router)
app.include_router(dao_router)
