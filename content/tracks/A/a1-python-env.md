---
id: a1-python-env
track: A
order: 1
title: Python environment basics
minutes: 60
resources:
  - title: "Python Packaging Guide – pip and virtual environments"
    url: "https://packaging.python.org/en/latest/guides/installing-using-pip-and-virtual-environments/"
  - title: "Python docs – venv"
    url: "https://docs.python.org/3/library/venv.html"
check: "Why do you create a separate virtual environment for each project?"
answer: "So each project has its own package versions. Installing something for project B can't break project A, and requirements.txt can rebuild the exact same setup on another computer."
---
## What it is
A **virtual environment** is a private folder of Python packages for one project. `pip` installs packages into it, and `requirements.txt` lists them so anyone can rebuild the same setup.

## Why it matters
Every AI project you build (P1, P2) starts like this. In an interview, "how do I run your project?" should have a two-line answer.

## Hands-on
Open Terminal and run, one line at a time:

```bash
mkdir -p ~/Desktop/Projects\ /ai-practice && cd ~/Desktop/Projects\ /ai-practice
python3 -m venv .venv
source .venv/bin/activate
pip install requests
pip freeze > requirements.txt
cat requirements.txt
```

**Expected result:** your prompt starts with `(.venv)`, and `requirements.txt` lists `requests` with a version number. Type `deactivate` to leave the environment.
