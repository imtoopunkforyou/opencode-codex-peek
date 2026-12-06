# opencode-codex-peek

[![Tests and coverage](https://github.com/imtoopunkforyou/opencode-codex-peek/actions/workflows/tests.yaml/badge.svg)](https://github.com/imtoopunkforyou/opencode-codex-peek/actions/workflows/tests.yaml)
[![npm version](https://img.shields.io/npm/v/opencode-codex-peek)](https://www.npmjs.com/package/opencode-codex-peek)
[![npm downloads per month](https://img.shields.io/npm/dm/opencode-codex-peek)](https://www.npmjs.com/package/opencode-codex-peek)
[![OpenCode v2](https://img.shields.io/badge/OpenCode-v2-blue)](https://opencode.ai/)
[![License: MIT](https://img.shields.io/npm/l/opencode-codex-peek)](https://github.com/imtoopunkforyou/opencode-codex-peek/blob/main/LICENSE)

<!-- markdownlint-disable MD033 -->
<!-- GitHub requires HTML to center the logo. -->
<p align="center">
  <a href="https://www.npmjs.com/package/opencode-codex-peek">
    <img src=".github/badge/logo.png" alt="Codex Peek logo">
  </a>
</p>
<!-- markdownlint-enable MD033 -->

Displays your [OpenAI subscription limits](https://chatgpt.com/settings/usage)
within the [OpenCode](https://opencode.ai/) workspace window — like `/status` in
Codex CLI, focused on subscription limits.

## Installation

Requires **OpenCode v2**.

Run this command to install and enable the plugin for all projects:

```sh
opencode plugin add opencode-codex-peek@latest
```

## Usage

Run `/codex-peek` or alias `/peek` in the OpenCode TUI to open the limits
dialog. Each progress bar shows the remaining quota.

With **Sign in with ChatGPT**, the dialog shows only a link to ChatGPT Usage;
percentages and reset times are available with **Codex browser (legacy)** or
**Codex device code (legacy)**.

![Codex Peek usage in OpenCode](.github/badge/usage.gif)

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md).

## License

[OCCPEEK](https://github.com/imtoopunkforyou/opencode-codex-peek) is released
under the MIT License. See the bundled
[LICENSE](https://github.com/imtoopunkforyou/opencode-codex-peek/blob/main/LICENSE)
file for details.

The logo was created using [Font Meme](https://fontmeme.com/graffiti-creator/).
