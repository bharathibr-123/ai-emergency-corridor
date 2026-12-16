# Windows without make: run the command on the right of each target in PowerShell.
.PHONY: install run test cov lint demo benchmark docker
install:   ## pip install -r requirements-dev.txt
	pip install -r requirements-dev.txt
run:       ## python -m uvicorn app.main:app --reload --port 8000
	python -m uvicorn app.main:app --reload --port 8000
test:      ## python -m pytest -q
	python -m pytest -q
cov:       ## python -m pytest -q --cov --cov-report=term-missing
	python -m pytest -q --cov --cov-report=term-missing
lint:      ## ruff check .
	ruff check .
demo:      ## python -m scripts.demo_setup   (creates demo accounts, prints their passwords once)
	python -m scripts.demo_setup
benchmark: ## python -m optimizer.benchmark --out docs/results
	python -m optimizer.benchmark --out docs/results
docker:    ## docker compose up --build
	docker compose up --build
