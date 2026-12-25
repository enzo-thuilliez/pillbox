# Runs on a free Hugging Face Space, which starts containers as user 1000 (ADR-002, ADR-009).
FROM python:3.12-slim
RUN pip install --no-cache-dir "uv==0.11.*"

RUN useradd --create-home --uid 1000 user
USER user
WORKDIR /home/user/app

# Dependencies first: they change less often than the code.
COPY --chown=user pyproject.toml uv.lock ./
RUN uv sync --locked --no-dev --no-install-project --no-cache
COPY --chown=user src ./src
RUN uv sync --locked --no-dev --no-cache

EXPOSE 7860
CMD [".venv/bin/uvicorn", "pillbox_solver.app:app", "--host", "0.0.0.0", "--port", "7860"]
