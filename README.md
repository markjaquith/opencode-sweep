# Sweep

**Clear your view. Keep your context.**

Type `/sweep` to fold a long OpenCode conversation into one clickable card.
Keep working in the same session, with the same context. Sweep runs entirely
in the terminal client. It never compacts, deletes, or sends messages.

![Sweep folds two shell commands, leaves new output visible, and restores the history.](assets/demo.gif)

## Install

```sh
opencode plugin add opencode-sweep
```

Alternatively, add `opencode-sweep` to the `plugins` array in
`~/.config/opencode/cli.json`:

```json
{
  "plugins": ["opencode-sweep"]
}
```

To update, run `opencode plugin update opencode-sweep`.

## Usage

| Action | Result |
| --- | --- |
| `/sweep` | Collapse the transcript into a single card. |
| `/sweep` after new messages | Fold those messages into the same card. |
| `/sweep` when everything is folded | Expand the conversation. |
| `/unsweep` or click the card | Expand, even when there are new messages. |

The card summarizes the messages loaded when you sweep. It counts prompts
(including shell commands), assistant steps, distinct agents, and tool calls.
Time adds up completed assistant steps; cost uses the reported USD amounts.
Zero usage is omitted. Switching sessions clears the fold.

## Card details

All five details are enabled by default. To hide any of them, replace the
`"opencode-sweep"` entry in `~/.config/opencode/cli.json` with a plugin
object. For example, to hide agents and cost:

```json
{
  "plugins": [
    {
      "package": "opencode-sweep",
      "options": {
        "showAgents": false,
        "showCost": false
      }
    }
  ]
}
```

Set any of `showPrompts`, `showAgents`, `showTools`, `showTime`, or `showCost`
to `false` independently. If no details remain, the card shows just the
message count and expand control.

## Compatibility

Tested with OpenCode **2.5.1**. Sweep uses OpenCode's internal transcript row
IDs because the TUI plugin API doesn't expose a transcript folding slot.
Updates to the renderer may affect folding. If Sweep can't identify the
transcript, it leaves the view alone and shows a notice.

## Development

```sh
bun install --frozen-lockfile
bun run check
bun test
npm pack --dry-run
```

OpenCode loads `src/tui.ts` directly through the package's `./tui` export.
The tests use the OpenTUI test renderer without connecting to an OpenCode server.

MIT © Mark Jaquith
