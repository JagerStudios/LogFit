# Google Play Console answers

Package: `com.jagerstudios.logfit`. Developer: Jager Studios, jagerstudios@proton.me.

## URLs

| Field | URL |
|---|---|
| Privacy policy | https://logfit.jagerstudios.com/privacy.html |
| Account deletion | https://logfit.jagerstudios.com/delete-account.html |
| Website | https://jagerstudios.com |

## App content

| Section | Answer |
|---|---|
| Privacy policy | URL above |
| App access | All functionality needs sign-in. Google reviewers need a test account: give a Google account made for review, or explain "Sign in with any Google account; the app asks for consent, a username and date of birth (13+)". |
| Ads | No, the app has no ads |
| Content rating | Questionnaire, category "All other app types". User-to-user interaction: **Yes** (friends see each other's logs and likes; no chat, no free text messages). Shares user location: No. Digital purchases: No. Expected rating: Everyone / PEGI 3 with "Users interact". |
| Target audience | 13-15, 16-17, 18+ (the app blocks under 13). Not designed for children. |
| News app | No |
| COVID-19 contact tracing | No |
| Data safety | See below |
| Government app | No |
| Financial features | None |
| Health | Health apps declaration: **Fitness** (activity and fitness tracking) and **Nutrition and weight management**. Not a medical device, no medical advice. Does not use Health Connect (yet). |
| Account deletion | In-app path: Settings > Delete account. Web URL above. |

## Data safety

General:
- Does the app collect or share user data? **Yes**
- Is all collected data encrypted in transit? **Yes** (HTTPS only)
- Can users request data deletion? **Yes** (in app and by the web URL)
- Shared with third parties? **No.** Supabase (database and storage) and Google sign-in act as service providers on our behalf, which Play does not count as sharing. Showing a log to friends the user accepted is done at the user's direction, also not sharing.

Collected data types (all: collected, not shared, processed not ephemerally):

| Category | Type | Required? | Purposes |
|---|---|---|---|
| Personal info | Email address | Required | App functionality, Account management |
| Personal info | User IDs | Required | App functionality, Account management |
| Personal info | Other info (username, date of birth, Instagram handle) | Username and date of birth required, Instagram optional | App functionality, Account management |
| Photos and videos | Photos (profile photo) | Optional | App functionality |
| Health and fitness | Health info (body weight) | Optional | App functionality |
| Health and fitness | Fitness info (calories, steps, workouts) | Optional | App functionality |
| App activity | Other actions (friend requests, likes) | Optional | App functionality |

Not collected: location, contacts, messages, financial info, web history, audio, files, calendar, device or other IDs, app info and performance (no crash reporting or analytics).

Each log value is optional per day, so health and fitness data is "optional": the user decides what to enter.

## Closed testing

- Track: Closed testing, testers from the Google Group `logfit-testers@googlegroups.com` (or the name you created).
- Countries: all.
- Release notes (en-US): `First closed test of LogFit: daily log, calendar, stats, friends and the Logs feed.`
- Release notes (tr-TR): `LogFit'in ilk kapalı testi: günlük kayıt, takvim, istatistik, arkadaşlar ve Kayıtlar akışı.`
- Needs at least 12 testers opted in for 14 days in a row before applying for production.
