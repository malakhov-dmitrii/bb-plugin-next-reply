# Next Reply

A [bb](https://getbb.app) plugin. When an agent ends its turn, Claude reads the thread and guesses your next message. The guess is one line above the message box: press Space in the empty box to insert it, then edit and send it yourself.

![An agent ends its turn, a guess of your reply appears above the message box, Space inserts it, and you send it](screenshots/demo.gif)

*Recorded with made-up data; the agent's answers and the guesses are scripted.*

## Install

```sh
bb plugin install https://github.com/malakhov-dmitrii/bb-plugin-next-reply
```

You need Claude Code installed and signed in on the machine that runs the bb server (macOS or Linux).

## Cost and privacy

- Every agent turn in a thread you write in makes one Claude request on your own sign-in. Child threads and hidden threads make none.
- The request holds the newest part of the thread (at most about 40,000 characters) and up to 60 of your short messages from other threads. It goes to Anthropic, also when the thread runs on another provider.

## Settings

| Setting | Default |
| --- | --- |
| Claude model | `claude-sonnet-5-6` |
| Learn my style from my short messages in other threads | on |

## Read before you send

A sent guess speaks for you. An early version sometimes put the model's thoughts about the user in the box, and two of them were sent to agents. The model now has to put the message in a tag, and text that reads like a thought is dropped (`clean` in `prompt.ts`), but the last check is yours.

## Development

```sh
npm install
npm test
npm run check
npm run build
```

MIT
