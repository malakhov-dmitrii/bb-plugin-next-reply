When an agent finishes its turn, Next Reply reads the thread and guesses the message you are about to type. The guess appears as one line above the message box. Press Space in the empty box, or click the line, and the text is in the box. You still edit it and send it yourself.

## What you get

- Guesses in your own language and tone. The plugin shows Claude up to 60 of your short messages from other threads as a style sample. You can turn this off in the settings.
- Guesses only in threads where you talk to the agent. Child threads and hidden helpers get none, so they cost nothing.
- Silence when Claude has no good guess. A reply that reads like a thought about you is dropped.

## How it works

The plugin runs `claude -p` in an empty temporary folder, with no tools and no MCP servers. It sends the newest part of the thread, at most about 40,000 characters.

## Requirements and cost

- Claude Code installed and signed in on the machine that runs the BB server. macOS or Linux.
- One Claude request after each agent turn in your threads. It counts toward your Claude plan or API bill. The default model is `claude-sonnet-5-6`, and you can change it in the settings.
- The text of the thread goes to Anthropic, also when the thread itself runs on another provider.
