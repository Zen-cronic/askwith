# Askwith

Sign once. Your request stays open until an interpreter is booked.

- Live app, no login: https://askwith.vercel.app

![Askwith open in a browser. On the left, the worker's view has the signed request and a board of eight January team meetings, each marked Still asking. On the right, the manager's view plays the signed request with a caption and has a box for a written reply.](docs/gallery/01-request-and-reply.png)

*One signed request covers eight team meetings. Each one says "Still asking" until the manager confirms an interpreter.*

Askwith is a web app for Deaf workers who need an American Sign Language (ASL) interpreter at a regular meeting. The worker signs one request for every meeting in the series. IRIS 5, Sign-Speak's sign language model, turns the signing into English, and the worker corrects or approves it. The manager opens a private link and replies in writing. If the reply is something like "We'll see what we can do," the page asks a direct question back. A meeting counts as booked only when the manager confirms a human interpreter and says who is providing them.

This is a prototype made for the Sign-Speak IRIS 5 Hackathon and is free to try through January 5, 2027. All of it was built inside the submission period, which opened on December 16, 2026. The first commit is from December 30.

## Hackathon requirements

| Requirement | How this project meets it | Where to check |
|---|---|---|
| Meaningful use of the Sign-Speak API, IRIS 5 encouraged | IRIS 5 reads the signed request and times its captions. Sign-Speak's avatar can sign the reply, and IRIS 5 reads that clip back before it is shown | [Sign-Speak API use](#sign-speak-api-use), `src/server/sign-speak.ts` |
| Working prototype, free to try through January 5, 2027 | The demo is the working app with sample data, in five steps. No login and no payment | https://askwith.vercel.app |
| New or existing, and which parts are new | All new. All product code was written inside the submission period (December 16 to 31, 2026) | The commit history, which starts December 30, 2026 |
| The entrant's own work | One entrant's own project. The tools used are listed in the credits | [Credits and licences](#credits-and-licences) |
| Third-party code, data and APIs used under their licences | Packages, fonts, test clips and the API are listed with their licences | [Credits and licences](#credits-and-licences) |
| Consent for ASL video and personal data | The sample signer is Sign-Speak's computer-made avatar, so no person's video is published here. Visitors agree before the camera opens. Test clips of real signers came from a dataset with an open licence | [Privacy and consent](#privacy-and-consent) |
| No funding or preferential support from Sign-Speak | None. It used the $100 API credit offered to entrants | |
| What it is, the problem and who it is for | Described above and in the next section | [Why this matters](#why-this-matters) |
| Demo video of 3 minutes or less | A recording of the app with sample data and a saved IRIS 5 reading. The only sound is quiet music, and all text is on screen | The video link in the submission |
| Short explanation of the API use | Each step, endpoint and model is listed | [Sign-Speak API use](#sign-speak-api-use) |
| One form of technical verification | The live app, which makes a new IRIS 5 reading of your own clip. The saved clips also keep their real translation job ids, which Sign-Speak can match to its usage records | `readBack.jobId` in `src/data/sample-clips.json` |

| Judging criterion | Start here |
|---|---|
| Meaningful impact on the Deaf community | [Why this matters](#why-this-matters) and [Known limits](#known-limits) |
| Technical implementation | The live app, [Sign-Speak API use](#sign-speak-api-use) and [Tests and measured results](#tests-and-measured-results) |
| Innovation and creativity | [How it works](#how-it-works), steps 3 to 6 |
| Accessibility and user experience | [Access](#access) and the phone picture in the [gallery](#gallery) |
| Demonstration and presentation | The video and the [gallery](#gallery) |

## Why this matters

In one US case, a deaf worker at FedEx asked repeatedly for ASL interpreters and notes at mandatory meetings and training. The Equal Employment Opportunity Commission (EEOC), which brought the case, says the trial evidence showed that FedEx "delayed for nearly two years". A jury found against FedEx in 2006 and awarded $108,000. The award was upheld in 2008. This is one case, and it is 20 years old. [EEOC on the FedEx case](https://www.eeoc.gov/newsroom/supreme-court-denies-fedex-bid-review-punitive-damages-award-under-disabilities-act-0)

Two newer sources describe the same need:

- A US study of 17 Deaf professionals, published in 2022, found they do "additional and unpaid labor" to get access at work. [Harrelson and Nicodemus, JADARA](https://nsuworks.nova.edu/jadara/vol55/iss1/2/)
- EEOC guidance from 2023 has an example about regular staff meetings. It says a coworker's notes or a summary don't let a deaf employee ask questions or take part, and that the employer must provide an interpreter unless that causes undue hardship. [EEOC guidance, Example 20](https://www.eeoc.gov/laws/guidance/hearing-disabilities-workplace-and-americans-disabilities-act)

Askwith moves the next step to the person who owes the answer. The worker asks once, and the manager's own page asks for what is missing. If the manager goes quiet, the app tells the worker when to follow up and writes the message from the record. The worker still has to send it.

We found no study showing that follow-up questions get interpreters booked, so we promise no outcome. The board counts only what is in its own record: meetings booked, meetings without an interpreter, times asked, and messages the worker didn't have to write.

## How it works

![How Askwith works. The worker signs once. Sign-Speak IRIS 5 turns the ASL into English, the worker approves it, and the manager gets a private link. The manager replies, and Askwith asks whether an interpreter is booked. If not, it asks again. If so, that meeting is booked. The manager's reply can also be signed by Sign-Speak's avatar. IRIS 5 reads that clip back, and Askwith shows the ASL to the worker only if the dates match.](docs/how-it-works.png)

*Blue boxes are Sign-Speak. The signed reply along the bottom is made when the worker asks for it.*

1. **The worker signs.** They record a clip, upload one, or choose "Type instead", which leads to the same place. If IRIS 5 returns the days and the month, the app offers them: "Tuesdays and Thursdays in January." One tap lists the eight meetings, and the worker checks them. If the pattern isn't clear, as in "every other Tuesday", the app offers nothing and the worker picks the days. Times are entered by hand. If the English and the listed meetings differ, the app asks which is right.
2. **The worker approves the English.** The manager sees nothing before that. Sharing the video is a separate choice, off by default. If it is shared, the approved words play under it as captions.
3. **The manager replies in writing.** Plain rules in `src/lib/reply.ts` sort the reply into five kinds: says it's booked, checking, offers something else, refuses, or vague. The kind only picks the next question. A wrong guess can't create a booking.
4. **The page asks back.** "We'll see what we can do" gets "Is an ASL interpreter booked for Tuesday, January 5?" Someone who is still checking is asked for a date. Someone who refuses is asked for the reason and who decides. A booking can cover one meeting or every open one.
5. **The worker decides on any other offer.** If the manager offers captions, the worker can accept them for that meeting or keep asking. On a private request, the worker can sign that answer in ASL. IRIS 5 reads it, and the worker approves the English before it is recorded. The app never accepts for them, and that meeting still counts as one without an interpreter.
6. **The reply can come back in ASL.** The worker always sees the manager's exact words. They can also ask for a signed version, which is checked before it is shown.
7. **The record keeps what was said.** Each request, question, reply and booking is dated and says who wrote it. The worker can download or print it. When an answer is overdue, the next message is ready to copy, and the worker sends it.

The same steps cover a work meeting, a school meeting for a parent, and a public meeting. Pick one under "New request".

## Sign-Speak API use

All calls are in `src/server/sign-speak.ts`. Base address: `https://api.sign-speak.com/v1`

| Step | Endpoint | Model | What it does here |
|---|---|---|---|
| Upload the signed clip | `POST /files`, `GET /files/{id}` | | Sends the worker's clip after they agree |
| Read the request, or a signed answer to an offer | `POST /sign/translations`, `GET /sign/translations/{id}` | `iris.5.gaze` | Returns English in timed lines. The worker corrects or approves each line |
| Caption the request | The same result | `iris.5.gaze` | The timing places the approved words under the shared video. It also lets the worker replay the part of their signing behind each English line |
| Sign the reply | `POST /sign/generations`, `GET /sign/generations/{id}` | `slg.3.md`, avatar `v2-subject-2` | Makes a signed version of the manager's written reply when the worker asks for one |
| Check the signed reply | `POST /files`, `POST /sign/translations` | `iris.5.gaze` | Reads the clip back and compares the facts. If a date, day, time, number, "not" or "no" is missing, changed or added, the worker sees only the text. If the words have no such facts, there is nothing to compare, and the app says so |
| Delete the upload | `DELETE /files/{id}` | | Removes the uploaded clip as soon as it has been read, or when the worker drops it |

Sorting the reply, choosing the next question, the board, the follow-up plan and the record are our own code. They don't use Sign-Speak or any language model.

The API key stays on the server. The app never shows IRIS 5's confidence score or uses it to skip the worker's check. Sign-Speak's docs say it isn't a calibrated probability. No dates are sent to Sign-Speak as a hint.

The clips in the demo were made and read ahead of time, and their job ids are in `src/data/sample-clips.json`. Under "New request", a visitor's own clip gets a new IRIS 5 reading, limited to 8 a day for each visitor and 20 a day for the whole site. After that, the sample and typing still work.

## Run it

You need Node.js 24, pnpm and a Sign-Speak API key.

```bash
git clone https://github.com/Zen-cronic/askwith
cd askwith
pnpm install
cp .env.example .env.local
pnpm dev
```

Add `SIGN_SPEAK_API_KEY` to `.env.local`, then open http://localhost:4826. The sample in the demo runs in the browser and needs no key. Requests are kept in a folder on your computer unless you set up the private Vercel Blob store described in `.env.example`.

## Tests and measured results

**Tests.** Run `pnpm test`. The acceptance tests in `test/` were written from the requirements, before the code they check. They protect these promises:

- Free text never makes a meeting booked: `test/never-booked.test.ts`
- A changed date, time, number or "not" is noticed: `test/facts.test.ts`
- The record keeps exact words and who wrote them: `test/record.test.ts`
- Nothing more is asked once a meeting is booked or the worker stops: `test/follow-up.test.ts`
- Days are offered only from one clear pattern: `test/propose.test.ts`
- Several meetings are booked together only while all are still open: `test/book-together.test.ts`

**Manager replies.** We wrote and labelled 40 replies before running the rules on them. Run `pnpm eval` to repeat it. [Full table](docs/results/replies.md)

| 40 manager replies | Askwith | A simple keyword rule |
|---|---|---|
| Right kind of follow-up question | 31 | 13 |
| Read as "booked" when it wasn't | 0 | 2 |
| Meetings marked booked from words alone | 0 | 6 |

The keyword rule is a low bar. It only looks for booking words, so it has no way to spot a refusal, an offer or a promise to check. The last row is 0 by design: in Askwith, no words can book a meeting.

**Avatar clips read back.** On December 30, 2026 we made six clips and read each one back with `iris.5.gaze`. Two of the six didn't match.

| Sentence we asked for | What came back | Result |
|---|---|---|
| I need an ASL interpreter for our team meetings. Please book one for every Tuesday and Thursday in January. | Same meaning, with "meeting" for "meetings" and "reserve" for "book" | Used as the sample request |
| We will see what we can do. | Same meaning | Shown |
| The interpreter is not booked yet. I will answer you by Monday, January 4. | Same meaning | Shown |
| We can turn on captions instead of an interpreter. | Same meaning | Shown |
| An ASL interpreter is booked for Tuesday, January 5 at 9. | "Tuesday, January 4 at 9 PM" | **Held back** |
| A longer request that named Tuesday and Thursday | "Monday and Wednesday", and "in January" was gone | **Not used** |

We can't tell which side was wrong, the signing or the reading.

**People signing.** We ran 14 one-sentence clips from the openly licensed 2M-Flores ASL dataset and got 13 readings back from each IRIS 5 model. By our own comparison with the English the signers worked from, the meaning changed in 5 of 13 for `iris.5.gaze` and 5 of 13 for `iris.5.glance`. These clips were signed from written English. Sign-Speak's release notes say a similar set, FLEURS-ASL, isn't a reliable measure, partly for that reason, so don't read this as a score for IRIS 5. It shows why the worker approves every request. [All 26 readings](docs/results/readings.md)

## Known limits

- No fluent signer has reviewed the app, the avatar's signing or the comparisons above.
- The English can be wrong and still read well. Reading a clip back can miss errors, and a clip that passes isn't proof of good ASL. The avatar and the reader come from the same company, so they may share mistakes.
- A reading takes time. Our recordings from Chrome took about 30 seconds each, and a busy test with many clips at once took up to 198 seconds.
- We tested with recorded clips and in desktop browsers. We haven't tested with a person signing live, or on a physical phone.
- The follow-up question can't make an employer say yes. The worker in the FedEx case did keep asking.
- The app prepares the next message. It doesn't send email or texts, and it doesn't find, book or pay an interpreter.
- It is not an interpreter and not a substitute for one. It is not for medical, legal, police or emergency use. It gives no legal advice and never says a law was broken.
- The consent text is in English only. An ASL version should be recorded by a Deaf signer.
- We wrote the 40 test replies ourselves, so real replies may be harder.
- When a reply has no date, day, time, number, "not" or "no", the read-back check has nothing to compare. "We'll see what we can do" is one of these.
- The page can only ask a manager who opens it. If they never do, the worker has to follow up.

## Access

- We checked the main steps with a keyboard only, and the layout at five widths from 320 to 1440 pixels.
- Each status is written in words as well as shown in colour. No cue depends on sound.
- Text meets WCAG AA contrast on the board, reply, record and new request screens.
- Signed clips don't play by themselves when a device asks for reduced motion. The written words are always there too.
- Typing leads to the same result as signing at every step.

## Privacy and consent

- The consent text comes before the camera opens. No box is ticked in advance, and users must be 18 or older.
- The worker and the manager have separate private links that can't be guessed. The manager's link never shows a draft, the raw reading or a video that wasn't shared.
- The uploaded clip is deleted at Sign-Speak as soon as it has been read, before the worker approves the English.
- "Delete everything" removes the request, our copy of the video and the record, and asks Sign-Speak to delete any remaining upload. Without it, we delete the request 14 days after the last meeting, so the worker should download the record before then.
- Some things stay. Sign-Speak keeps a deleted file for up to 14 days, and readings and signed clips for 30 days. Its terms let it keep and train on what was sent, with no end date. The app says this before the camera opens.
- The reply page tells the manager, before they send, that their words go to Sign-Speak if the worker asks for a signed version.

## Gallery

The first picture is at the top of this page. All pictures show sample data. For the follow-up and the record, the browser's clock was moved forward to show several days.

![The new request window. The signed clip is on the left, with two editable lines of English and the words IRIS 5 returned on the right. Below, a line says From your signing: Tuesdays and Thursdays in January, and the eight dates are listed. Share this video with the manager is not ticked.](docs/gallery/02-worker-approves.png)

*The signing fills in the meetings after one tap. The worker checks the English and the dates before the manager sees anything.*

![The manager's reply page after a vague answer. Below the sent reply, We'll see what we can do, is the label Askwith asks and the question: Is an ASL interpreter booked for Tuesday, January 5? The board still marks that meeting Still asking.](docs/gallery/03-page-asks-back.png)

*The manager writes "We'll see what we can do." The page asks if an ASL interpreter is booked for Tuesday, January 5.*

![The board after a booking is confirmed. Thursday, January 7 is marked Interpreter booked, provided by Sample Interpreting Agency. The other seven meetings are marked Still asking.](docs/gallery/04-one-meeting-booked.png)

*January 7 is booked once the manager confirms a human interpreter and names the provider. The other seven stay open.*

![A window asking the worker to decide. The manager has written, We can turn on captions instead of an interpreter. There is a button to watch the offer in ASL. The choices are Accept for this meeting and Keep asking.](docs/gallery/05-offer-waits-for-worker.png)

*The manager offers captions. The worker can watch the offer in ASL, then accept it for this meeting or keep asking. The app never accepts for them.*

![The follow-up plan for Tuesday, January 5. It says You send each follow-up. The message is ready: it names the meeting, says the worker first asked on December 31 and has asked 2 times, and asks if an interpreter is booked. The button says Copy message and add to record.](docs/gallery/09-follow-up-ready.png)

*When the manager goes quiet, the next message is written from the record. The worker copies it and sends it.*

![The board with Tuesday, January 5 booked. Below it, a note says IRIS 5’s reading didn’t match, so only the text is shown. The reply: Tuesday, January 5 at 9. What IRIS 5 read: Tuesday, January 4 at 9 PM.](docs/gallery/06-clip-held-back.png)

*January 5 came back as January 4 when IRIS 5 read this avatar clip. The clip is held back and the written words are shown.*

![The record from December 31 to January 4, listing the request, the manager's reply, the page's question, the worker's follow-up and the confirmed booking in order, each with its author and time.](docs/gallery/07-the-record.png)

*The record keeps every step in order, with the date, the author and the exact words. The worker can download it.*

<img src="docs/gallery/08-phone-captions.png" width="390" alt="The manager's page in a window 390 pixels wide. The signed request is paused with the approved English as a caption under the avatar.">

*At phone width, the manager can watch the signed request with the words the worker approved as captions.*

## Credits and licences

- Sign language reading, avatar and sample signing: the Sign-Speak API (IRIS 5 and `slg.3.md`), used under [Sign-Speak's terms](https://www.sign-speak.com/legal/commercial).
- Test clips: [2M-Flores ASL](https://huggingface.co/datasets/facebook/2M-Flores-ASL), CC BY-SA 4.0. The licence allows reuse with credit. We sent 14 clips to Sign-Speak for the test above, under the terms described in [Privacy and consent](#privacy-and-consent). The clips aren't in this repository or the app. The sentences quoted in `docs/results/readings.md` and `readings.json` keep that licence.
- Fonts: Funnel Display and Public Sans, SIL Open Font License 1.1. The licence files are in `public/art/`.
- Packages: Next.js, React, Tailwind CSS and Vitest (MIT), and Vercel Blob and TypeScript (Apache 2.0). The full list is in `package.json`.
- Music in the demo video: made with ElevenLabs Music.
- Coding agents helped write the code, as the commit history shows.
