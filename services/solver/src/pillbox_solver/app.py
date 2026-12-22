from fastapi import FastAPI

app = FastAPI(title="pillbox solver")


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok"}
