---
id: a2-git-basics
track: A
order: 2
title: Git basics
minutes: 60
resources:
  - title: "Pro Git – What is Git?"
    url: "https://git-scm.com/book/en/v2/Getting-Started-What-is-Git%3F"
  - title: "Pro Git – Recording changes to the repository"
    url: "https://git-scm.com/book/en/v2/Git-Basics-Recording-Changes-to-the-Repository"
check: "What is the difference between `git add` and `git commit`?"
answer: "`git add` puts changes in the staging area (what goes into the next snapshot). `git commit` saves that snapshot in the history, with a message."
---
## What it is
Git saves snapshots (commits) of your project, so you can see what changed, when and why, and go back if something breaks.

## Why it matters
Both postings you saved on 17 Dec ask for Git, and recruiters will read your public GitHub history. Clear, small commits show how you work.

## Hands-on
Inside the `ai-practice` folder from topic A1:

```bash
git init
echo ".venv/" > .gitignore
git add .gitignore requirements.txt
git commit -m "Add Python environment setup"
git log --oneline
```

**Expected result:** `git log --oneline` shows one commit with your message.
