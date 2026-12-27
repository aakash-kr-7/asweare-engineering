# The code

These are real files from Asweare's private repo, copied without changes from the version that shipped as 1.0.1 on 25 December 2026. They lean on other private files, so they won't build here. They're for reading.

## V, the AI planner (TypeScript)

**[v/memory-ranking.ts](v/memory-ranking.ts)** picks which of your memories go with a message to V. It scores each one by the words you used, words that mean the same part of your life ("eat" reaches "vegetarian"), how recent it is and how often it helped before. Something sensitive only comes along when your message is about it. It's plain code with no model in it, so it costs nothing and I can test every case.

**[v/assistant-budget.ts](v/assistant-budget.ts)** runs before V calls a model. It checks your daily and per-minute allowance, a spend limit for the whole app and the provider's own quota. Every request has an ID, so if the phone retries, the same request is never charged twice. If the answer gets lost on the way back, it doesn't refund or guess, it waits for the same ID again.

**[v/provider-registry.ts](v/provider-registry.ts)** reads which AI models V can use from the server's settings. A model with no price set is never switched on, because the spend limit couldn't see what it costs. It only ever holds the name of the variable where a key lives, never the key.

**[v/provider-health.ts](v/provider-health.ts)** is what happens when a provider is down or says to slow down. A rate limit pauses it for a few seconds. After that, one request goes first to find out if it's back, and the rest wait for that answer instead of all piling on at once.

## The app (Flutter)

**[app/glass_material.dart](app/glass_material.dart)** is the liquid glass. Phones that can run the shaders get real glass that bends what's under it. Slower phones and the older graphics path get the same shapes drawn with light and shade. With reduced motion or high contrast on, it's plain colour. The see-through colours are picked so words stay readable over a black or a white photo, and a test measures that.

## Android (Kotlin)

**[android/ShakeBridge.kt](android/ShakeBridge.kt)** listens to the accelerometer only while a photo is developing in the composer, so you can shake it like an old instant photo. It keeps nothing.

**[android/PlannerWidgetPlan.kt](android/PlannerWidgetPlan.kt)** is what the home screen widget shows: the next thing still ahead today, then anything without a time, then what slipped past. Your task names are encrypted with a key that never leaves the phone's keystore.

## What I didn't put here

Anything about sign-in, encryption on the server, the database's permissions, moderation, the admin console or the server setup. That code is fine to talk about, and I'll walk through it on a call, but publishing it would give someone a map of where to poke.

All rights reserved.
