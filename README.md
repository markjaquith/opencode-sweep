# Sweep for OpenCode

Type `/sweep` to fold the conversation into one clickable card. Sweep changes
only the terminal view. It never deletes, compacts, or sends messages.

[Try the interactive demo](https://sweep.markjaquith.com/)

## Install

Requires OpenCode 2.x, version 2.5.1 or later.

```sh
opencode plugin add opencode-sweep
```

To update, run `opencode plugin update opencode-sweep`.

## Usage

- `/sweep` folds the conversation. New messages appear below the card.
- Run `/sweep` again to fold new messages into the same card. If everything
  is already folded, it expands instead.
- `/unsweep` or a click on the card expands everything at any time.

Switching sessions clears the fold.

## Card details

All details are enabled by default. To hide agents and cost, for example,
replace `"opencode-sweep"` in the `plugins` array in `~/.config/opencode/cli.json`
with this object:

```json
{
  "package": "opencode-sweep",
  "options": { "showAgents": false, "showCost": false }
}
```

Set any of `showPrompts`, `showAgents`, `showTools`, `showTime`, or `showCost`
to `false` to hide that detail. Hide all five to remove the second line.

[MIT](LICENSE) © Mark Jaquith
