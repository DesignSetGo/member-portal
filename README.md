# Member portal

Multi-page DSGo app at `/apps/account`. Routes: `/` (overview), `/posts`, `/preferences`. Uses `dsgo.user.current`, `dsgo.posts.list({author})`, `dsgo.storage.user.*`, `dsgo.router.*`.

Logged-out users see a sign-in prompt that redirects back to the portal after auth.

## Site prereq

At least one author user on the site with at least one published post.

## Deploy

```
designsetgo apps deploy examples/member-portal --site https://designsetgo.dev
```
