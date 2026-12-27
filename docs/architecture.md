# How it fits together

Asweare is three things: a Flutter app, a TypeScript API with some workers next to it, and one AWS CDK stack that runs all of it in Mumbai (ap-south-1).

## What runs where

```mermaid
flowchart TB
  APP[Flutter app<br/>Android]
  WEB[asweare.app<br/>website]
  subgraph AWS["AWS, Mumbai"]
    CF[CloudFront]
    S3W[(S3: website)]
    S3M[(S3: photos, private)]
    COG[Cognito<br/>email code or Google]
    subgraph HOST["One EC2 server"]
      CADDY[Caddy<br/>HTTPS]
      API[API<br/>Fastify + WebSockets]
      WK[Workers<br/>jobs, reminders, photos]
    end
    RDS[(PostgreSQL 17<br/>RDS)]
    SQS[[SQS queues]]
    SCH[EventBridge Scheduler]
    CW[CloudWatch alarms] --> SNS[SNS]
  end
  AI[Gemini]
  FCM[Firebase Cloud Messaging]

  APP --> CADDY --> API
  APP --> COG
  APP --> CF
  WEB --> CF
  CF --> S3W
  CF --> S3M
  API --> RDS
  API --> SQS --> WK
  WK --> RDS
  WK --> S3M
  WK --> FCM --> APP
  SCH --> WK
  API --> AI
  HOST -.-> CW
```

- **One server.** Everything that runs all the time sits on one small EC2 server as ECS tasks, with Caddy in front for HTTPS. It used to be two Fargate tasks, a load balancer and NAT boxes in two zones, which was about $158 a month. Now it's about $40. The bigger version is still in the code if I need it again.
- **Database.** PostgreSQL 17 on RDS, encrypted. Each part of the system logs in as its own user, and the feed's user can't read the Planner or messages at all, so a bug in the feed can't leak a plan.
- **Photos.** They go into a private bucket first. A worker resizes them and they get checked before anyone can see them. People only ever get short-lived signed links.
- **Sign-in.** Cognito, with an email code or Google.
- **Background work.** When a write needs something done later, like a reminder or a photo, the API writes a small note in the same database transaction. A worker picks it up from SQS. If the write fails, nothing gets sent.
- **Knowing when it breaks.** Every scheduled job has an alarm if it stops running, and alarms go to SNS. There's a nightly encrypted backup, and I've restored one for real.

## Messages and notifications

Chat uses WebSockets. When a message is saved, PostgreSQL tells the API with LISTEN/NOTIFY, and the API tells the phone to fetch. The message itself never goes through the socket or the notification. Push works the same way: Firebase only carries a "something's new", and the phone asks the API for the words.

## The app

- Flutter, one folder per feature, Riverpod for state.
- An encrypted copy of what you last saw lives on the phone, so the app opens with no signal. If you try to change something offline, it holds it and tells you you're offline.
- The design system is its own package: colours, motion, the liquid glass and V's drawings, with screenshot tests.
- Kotlin for the Android parts Flutter can't do: the home screen widget, notification buttons, the shake sensor.

## V

V only lives in the Planner. It can't post or message anyone for you. A lot of what you ask V, my own code answers without calling the model at all. When it does call one, the request goes through the budget check and the provider health check first (both are in [code/](../code/README.md)). If both providers are down, V falls back to plain scripted answers instead of breaking.
