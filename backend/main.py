from datetime import datetime, timezone

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from backend.config import settings
from backend.errors import ServiceError
from backend.observability import log_warn
from backend.routers import dashboard, tools

app = FastAPI(title="Restaurant Voice Hub API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.ALLOWED_ORIGINS,
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(tools.router)
app.include_router(dashboard.router)

if not settings.API_KEY:
    log_warn("api_is_open", detail="API_KEY is not set, so anyone with the address can read orders and change the menu.")


@app.exception_handler(ServiceError)
def service_error(_: Request, exc: ServiceError):
    return JSONResponse(status_code=exc.status_code, content={"detail": str(exc)})


@app.get("/health")
def health_check():
    return {"ok": True, "time": datetime.now(timezone.utc).isoformat()}


@app.get("/")
def root():
    return {"message": "Restaurant Voice Hub API is running"}


if __name__ == "__main__":
    import uvicorn

    uvicorn.run(app, host="0.0.0.0", port=8001)
