# Calls I made

The bigger decisions behind Asweare, and why.

## The feed doesn't look at likes

I wrote my own feed algorithm in PostgreSQL. It shows you people you know and it doesn't rank anything by how popular it is. There are no follower counts anywhere in the app.

## V can't speak for you

V can plan your day, move things when you're running late and remember what you tell it. It can't post, reply or message anyone. That's checked in the API, not just in the prompt, so a clever message can't talk it into it.

## V doesn't call the model when it doesn't need to

A lot of messages are things like "what's on tomorrow" or "done with the gym". My own code reads those and answers straight away, so they cost no tokens. The model only gets the messages that actually need it, and even then it has to save something for real before it can say it's done.

## One server instead of the big setup

The first AWS setup had a load balancer, two Fargate tasks and NAT boxes in two zones. It worked, but it was going to cost about $158 a month for an app with about 10 people on it. I moved everything onto one small EC2 server with Caddy in front, and it's about $40 a month now. The big version is still in the CDK code for when it needs to grow.

## Every message gets its own key

Messages and private text are encrypted before they're saved, each with its own key tied to the row it belongs to. So a stolen backup is gibberish. The server can still open them, so this isn't end-to-end encryption, and I say that on the site too.

## Things I cut

I cut Communities and Trends because they didn't fit the first version and I don't know yet how to make them mean something. I cut Levels and XP because rewarding effort goes against what the app is for. It's about being human however you are.
