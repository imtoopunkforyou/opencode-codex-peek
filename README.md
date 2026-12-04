# opencode-codex-peek

Run `/codex-peek` in OpenCode v2 to check your Codex subscription limits. The
command opens a dialog and works before the first chat message.

## Installation

Requires **OpenCode v2**.

### Install globally

Run this command to install and enable the plugin for all projects:

```sh
opencode plugin add opencode-codex-peek@latest
```

### Enable for one project

Alternatively, create or edit `opencode.json` in your project root and add the
package to `plugins`, keeping any existing entries:

```json
{
  "$schema": "https://opencode.ai/config.json",
  "plugins": ["opencode-codex-peek@latest"]
}
```

OpenCode installs the package automatically. One entry loads both the server and
terminal UI parts; no separate `npm install`, local clone or build is needed.
Configuration changes reload automatically.

With `@latest`, OpenCode checks for updates on startup and every 24 hours, then
installs and reloads new versions. You do not need to edit the version manually.

Run `/codex-peek` in the OpenCode terminal UI to check that the plugin is
enabled.

## Usage

Run `/codex-peek` in the OpenCode terminal UI to open the limits dialog.

With **Sign in with ChatGPT**, `/codex-peek` shows a link to
[ChatGPT → Usage](https://chatgpt.com/settings/usage). You can keep your current
connection.

If you already use **Codex browser (legacy)** or **Codex device code (legacy)**,
the dialog shows the remaining percentage and local reset time for each window.
This uses the same usage endpoint as the Codex client, which is not a stable
public API.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md).
