# Lessons: working with the owner

How the team talks with the owner, what it asks, what it records and what it leaves alone. Scope words and source kinds are in [the README](../README.md).

## Asking and answering

| ID | Scope | Lesson | Why | Source |
| --- | --- | --- | --- | --- |
| OWN-01 | all | An "ok" to a plan approves the plan, not the work: create or refine the planned tasks and stop until the owner says to execute. When an approval is ambiguous, ask one short question. | Work started on a plan's approval had to be stopped by the owner and parked as a draft. | owner's correction |
| OWN-02 | all | Every question carries options: the recommended one first and marked as such, each option's consequence in the question text, opened by one or two sentences on the situation, every term explained. | The owner answers from a phone without following the run; across dozens of questions the owner pressed the recommended option almost every time, so a reasoned recommendation turns a decision into one press. | owner's answer |
| OWN-03 | autopilot | Up to four options, each button under 60 characters, plus a way to type an own answer; a step refuses a question whose first option is not the recommended one. | A long or unmarked option list is answered wrongly or not at all on a phone. | workflow doc |
| OWN-04 | all | Ask nothing the recorded decisions already answer: read them before every question. | A settled question asked again costs the owner's attention and shows the team does not remember. | workflow doc |
| OWN-05 | all | Every answer of the owner that holds beyond its task becomes one line in a decisions file, with its date, the moment it arrives; one file per role, and every agent reads its files first. A decision there beats the brief. | A future session or a fresh agent must not ask again or act against an answer it never saw. | workflow doc |
| OWN-06 | autopilot | A decisions file stays small (here 40 entries and 4 KB); when it is full the owner chooses which old entries to merge or drop. | Every agent reads it as its first step, so its size is paid on every agent start. | workflow doc |
| OWN-07 | all | Work goes on with whatever does not depend on the answer; only the task that needs the answer waits. | A whole run stopped for one question wastes the owner's absence. | workflow doc |
| OWN-08 | autopilot | While anything waits for the owner, a background wait for the owner's events runs, even while agents run. | An answer sat unread while a long tester ran, until the owner said so in the chat. | owner's correction |
| OWN-09 | all | The Lead answers technical questions itself and takes only product questions to the owner. | The owner chose the team to carry the technical side; a technical question to a Client-level owner is a decision pushed back. | workflow doc |
| OWN-10 | all | When the owner picks an option other than the recommended one (for example another stack), follow the owner and measure the risky part of that choice first. | The owner chose a stack against the recommendation; a spike measured its weakest part before the work built on it. | owner's correction |

## Language

| ID | Scope | Lesson | Why | Source |
| --- | --- | --- | --- | --- |
| OWN-11 | all | Everything said to the owner is in the owner's language, every line, the short notes between tool calls included. | An English question reached the owner, who had to ask what it said; the rule was repeated after English lines between tool calls. | owner's correction |
| OWN-12 | all | Everything that goes into git and onto the git host is English; the owner's language lives only in one or two exempted data files of strings. | One language in the repository keeps search, review and tools simple; the owner reads the bot and the chat, not the commits. | CLAUDE.md rule |
| OWN-13 | autopilot | Where one text goes both to the owner and to the tracker, the owner's copy is passed at run time in the owner's language and the tracker keeps English; the owner's copy is never committed. | It keeps git in one language without making the owner read English. | workflow doc |
| OWN-14 | all | A report the owner reads reads at a glance on a phone: the key figures first, every long table folded. | The owner sent back a run report as too hard for a person to read. | owner's send-back |

## Approvals, merges and the board

| ID | Scope | Lesson | Why | Source |
| --- | --- | --- | --- | --- |
| OWN-15 | all | The owner merges, squash only; the status of a task is decided by code, the merge by a person's press. | Nothing reaches the main branch without a person deciding it. | workflow doc |
| OWN-16 | team | A task whose next step needs the owner personally (a code, a device at hand, a decision, a redeploy) goes to a Waiting for owner column; Blocked means waiting for another task only. | The owner asked why so many tasks were blocked; three were waiting for the owner, who could not see it on the board. | owner's correction |
| OWN-17 | all | Finished work disappears without asking: after a merge check that the worktree, the branch, the roadmap row and the card are gone, and remove what an automatic tidy-up left. | The owner expects it; an automatic cleanup failed silently and the owner had to point at the leftover. | owner's correction |
| OWN-18 | ui | Show drawn designs to the owner before the build starts, with "approve, build" and "changes needed" as options. | A scene drawn without the owner's look came back as changes needed before any code was written on it. | owner's answer |
| OWN-19 | all | A finding outside the task is filed in the backlog behind the work already planned, unless it loses data or stops use. | Every task produced new rows and the queue never drained until the owner set this rule. | owner's decision |
| OWN-20 | all | A closed task takes no more fixes; what comes after its close opens a new task. | Reopening finished work hides it from the board and from the cost report. | owner's decision |
| OWN-21 | all | Once the first release is out, small fixes go as packs of one area: one branch, one pull request, one check, up to 5-6 fixes and about 300 lines, nothing that can lose data; a part that fails leaves the pack. | One task per small fix cost a full cycle each; one pack per area keeps the review and the check whole. | owner's decision |
| OWN-22 | all | A parent issue links its parts as real sub-issues of the tracker, not a text list, and stays open until every part is closed. | The owner saw a split parent standing open with no parts listed, and later corrected a text list in a body. | owner's correction |
| OWN-23 | all | Every filed issue carries a type label (bug, enhancement, documentation). | The owner noticed many unlabelled issues and asked why. | owner's correction |
| OWN-24 | devices | A task whose device check fails only on bugs of code it did not touch goes to the owner with those bugs filed and named. | Holding a task for someone else's bug blocks the queue and proves nothing about the task. | owner's decision |

## The owner's own things

| ID | Scope | Lesson | Why | Source |
| --- | --- | --- | --- | --- |
| OWN-25 | all | Secrets stay out of the conversation: a secret is referred to as `$NAME` in a command or typed by a helper that prints only its length, never printed, logged, committed or put in a hand-back. | A secret in a transcript, a log or a test is a leak that cannot be taken back. | CLAUDE.md rule |
| OWN-26 | all | One-time codes and sign-ins are the owner's: ask the owner to do them on the device; never route a code through a chat or bot that copies it to the tracker. | A code sent in a message was posted on the tracker, and the provider expired the next codes. | owner's decision |
| OWN-27 | all | No agent opens the owner's own apps, accounts or sessions (a messenger client, a release build, a browser profile) without asking first, naming what it will open, click and read. | A tester was sent into the owner's messenger client on a precedent, without asking, and the owner asked which agent was poking there. | owner's decision |
| OWN-28 | ui | Agents may open windows on the owner's desktop when a check needs it, and close every window they open. | The owner allows it, and expects the desktop back as it was. | owner's decision |
| OWN-29 | backend | Anything that reaches production (a migration on the live database, a deploy, a restart of a live service) is the owner's step: the team prepares it and says exactly what to run. | The permission check refuses an agent's production push, and the owner wants to choose when the live system changes. | owner's decision |
| OWN-30 | devices | Testers do the UI steps themselves with OS input; the owner only keeps the machine unlocked and answers sign-ins. | Asking the owner to click through a case makes the owner the tester. | owner's decision |
