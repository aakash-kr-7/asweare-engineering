<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/hero-dark.svg">
  <img alt="asweare. I built a social app from the first screen to the server. The app's code is private. The work isn't." src="assets/hero-light.svg" width="100%">
</picture>

<p align="center">
  <a href="https://www.asweare.app"><b>asweare.app</b></a> ·
  <a href="https://www.asweare.app/download"><b>Get the Android app</b></a> ·
  <a href="BUILD_LOG.md">Build log</a> ·
  <a href="RELEASES.md">Releases</a> ·
  <a href="https://github.com/aakash-kr-7/meno">MENO</a>
  <!-- · <a href="PORTFOLIO_URL">Portfolio</a> (goes in once it's on my .dev domain) -->
</p>

> [!IMPORTANT]
> **The app's code is proprietary, and that's why its repo is private.** Asweare is live and people use it, so the source stays with me. This repo is everything around it that I can show: what I built, how it fits together, seven real files, every day I worked on it, and the releases.

## 484 commits. Here's every day of them.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/squares-dark.svg">
  <img alt="A grid of squares, one per day from October 5 to December 25, 2026, coloured by how many commits went into Asweare's main branch that day. 484 commits on 54 days, with 48 on the busiest day, December 9." src="assets/squares-light.svg" width="100%">
</picture>

These are real. I drew them from the commit dates in the private repo ([data/commit-days.json](data/commit-days.json)), and GitHub shows the same work as green squares on [my profile](https://github.com/aakash-kr-7). The repo starts on October 5, when I moved my earlier work into it.

Every change is written out in **[BUILD_LOG.md](BUILD_LOG.md)**, week by week, with the real commit codes. I left out 30 that are about security fixes and my own tooling.

<details>
<summary><b>The last few days before 1.0.1</b></summary>
<br>

| Day | What changed |
| --- | --- |
| Dec 25 | Proud of You is sparkles, and a Pulse lands where it is tapped `46b1da2` |
| Dec 24 | Everything lines up: one margin, whole-width buttons, one shape per role `54f9754` |
| Dec 24 | V thinks before it answers, and its own words are heard `3fea068` |
| Dec 24 | No save is left hanging, and no message stays for good `4c46d62` |
| Dec 24 | A feed that never repeats, and a website that fits a phone `3405e39` |
| Dec 23 | Run everything on one small server: ECS on EC2 behind Caddy `17990d1` |
| Dec 23 | Notifications in stacks, invites by text, and a privacy page that adds up `bfea68f` |

</details>

## What I built

**~40** screens in Flutter · **312** API endpoints · **137** database tables · **3,000+** automated tests · **~$40** a month on AWS

| Part | What I used |
| --- | --- |
| App | Flutter, Dart, Riverpod, Drift (SQLite on the phone), Kotlin for the Android bits |
| V, the AI planner | TypeScript, Gemini with tool calling, my own memory and budget code |
| API | Node.js, Fastify, WebSockets |
| Database | PostgreSQL 17, with a separate login for each part of the system |
| Photos | A Python worker that resizes every photo, and a check on each one before anyone sees it |
| AWS | CDK, EC2, ECS, RDS, SQS, CloudFront, Cognito |
| Checks | GitHub Actions, Gitleaks, and tests on real phones, old and new |

| Your people | The Planner and V | The widget |
| --- | --- | --- |
| ![The feed of people you know](screenshots/people.webp) | ![Planning tomorrow with V](screenshots/plan.webp) | ![The home screen widget](screenshots/notified.webp) |

## How it fits together

```mermaid
flowchart TB
  phone["Flutter app on Android"]
  phone -->|sign in| cognito["Cognito: email code or Google"]
  phone -->|HTTPS| caddy
  subgraph server["One small EC2 server"]
    caddy["Caddy"] --> api["API: Fastify + WebSockets"]
    workers["Workers: reminders, photos, jobs"]
  end
  api --> db[("PostgreSQL 17")]
  api -->|jobs| queue[["SQS"]]
  queue --> workers
  api --> v["V, on Gemini"]
  workers -->|"something's new"| fcm["Firebase"]
  fcm --> phone
```

Chat messages and push notifications never carry the message itself. The phone gets told "something's new" and asks the API for it. More in [docs/architecture.md](docs/architecture.md), and the bigger calls I made are in [docs/decisions.md](docs/decisions.md).

## Ask V something silly

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/ask-v-dark.svg">
  <img alt="A chat with V. What's your favourite colour? Orange. Isn't it obvious? What does V stand for? Nothing, it's just V. Do you ever sleep? The second you look away. Tell me a joke. I told your to-do list a joke, it's still working on it. Can you post for me? No, that part's yours." src="assets/ask-v-light.svg" width="100%">
</picture>

A lot of what people ask V never reaches an AI model. My own code answers it straight away, so it costs nothing. The model only gets the messages that need it.

## Code you can read

Seven files, copied as they are from the private repo at 1.0.1. They lean on private files, so they won't build here. [code/README.md](code/README.md) explains each one.

| File | What it shows |
| --- | --- |
| [memory-ranking.ts](code/v/memory-ranking.ts) | How V picks which of your memories go with a message, with no model |
| [assistant-budget.ts](code/v/assistant-budget.ts) | How V checks it can afford a request, and why a retry is never charged twice |
| [provider-registry.ts](code/v/provider-registry.ts) | Why a model with no price set never gets switched on |
| [provider-health.ts](code/v/provider-health.ts) | What happens when the AI provider goes down or says slow down |
| [glass_material.dart](code/app/glass_material.dart) | Liquid glass on Android, and what slower phones get instead |
| [ShakeBridge.kt](code/android/ShakeBridge.kt) | Shake your phone to develop a photo |
| [PlannerWidgetPlan.kt](code/android/PlannerWidgetPlan.kt) | The home screen widget, with your tasks encrypted on the phone |

## Releases

**Asweare 1.0.1** (build 6) went live on December 25, 2026. You can get it from [asweare.app](https://www.asweare.app/download) or from this repo's [Releases](../../releases).

```
asweare-1.0.1-6.apk · 36.8 MB
SHA-256  10644cb240059d3b974bd22775ef2c6db99b8adbcfbcb06b7e1b80677e381002
```

What changed in each build is in [RELEASES.md](RELEASES.md). It's Android only for now. Play Store testing is being set up, and the iPhone version is about 80% done.

## How I built it

A lot of the typing was done by coding agents that I set up and steered. I made the calls on what to build and how, and I tested it on real phones, old and new. Working that way is also why I built [MENO](https://github.com/aakash-kr-7/meno), because my agents kept forgetting things between sessions.

## Want to see the real code?

I'm happy to walk you through it on a call. Email me at aakashkumar94303@gmail.com or find me on [LinkedIn](https://linkedin.com/in/aakash-kumar-978671274).

<sub>Every picture here is drawn by [tools/make_assets.py](tools/make_assets.py) from data in this repo. The code in this repo is here for reading. All rights reserved.</sub>
