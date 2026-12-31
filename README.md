# Claude & Codex Usage Widget

A live usage widget for [Driftglass](https://github.com/driftglass-tb/driftglass). It reads local usage snapshots from Claude Code and Codex through a small localhost reader. The reader does not use or store account tokens, and it never reads prompts or conversation text.

## Native widget

Versions of Driftglass after 0.6.0 can draw the widget themselves: turn the extension on, then choose **Widgets → Add widget → AI usage limits → Open**. It opens in a window of its own. Driftglass runs `server.mjs --once` every 30 seconds while that window is open, so there's no reader in the background and nothing starts with Windows. Connecting Claude Code works as described below.

The rest of this page is about the widget in the widgets panel, which works in every version.

## Requirements

- Windows 11 with Driftglass
- Node.js 18 or newer
- Claude Code for Claude usage
- Codex CLI for Codex usage

## Install from Driftglass

In Driftglass settings, choose **Extensions → Browse catalog** and install **Claude & Codex usage**. Then run **Claude usage limits widget** from the Start menu, which adds the widget and starts the reader. **Set up Claude Code status line** connects Claude Code.

**The reader starts with Windows.** Adding the widget also makes the reader start, hidden, every time you sign in, so the widget keeps working after a restart. If you added the widget with version 1.3 or older, run **Claude usage limits widget** again to get this.

To stop it, run **Turn off Claude usage reader** from the Start menu. That stops the reader and it no longer starts with Windows, until you run **Claude usage limits widget** again. Do this before you remove the extension. Otherwise the startup entry stays behind, where it does nothing. The entry is `ClaudeCodexUsage` in `HKEY_CURRENT_USER\Software\Microsoft\Windows\CurrentVersion\Run`.

The catalog pins a commit of this repository, so changes here reach Driftglass once the catalog points to a newer one. Raise `version` in `extension.json` with each of those.

The rest of this page is for setting it up by hand.

## Start the data reader

In this folder, run:

```powershell
node server.mjs
```

The reader listens only on `127.0.0.1:48733`. It returns only usage percentages, reset times, source timestamps and availability states. Keep it running while the widget is open.

## Connect Claude Code

Run the included installer from this folder:

```powershell
.\install-claude-statusline.ps1
```

It adds a Claude Code status-line command and backs up the previous settings file. Restart Claude Code and run a prompt so it can write a quota snapshot. If you already use a custom Claude status line, the installer stops without replacing it; merge the collector with that command manually.

The collector saves only the `five_hour` and `seven_day` rate-limit percentages and reset times supplied to Claude Code's status-line input. If Claude Code does not supply those fields in your version or plan, the widget reports the data as unavailable.

To remove the integration, run `uninstall-claude-statusline.ps1`. It restores the backup created during installation when present.

## Connect Codex

Use Codex normally. The reader scans recent local Codex session records for quota snapshots and reports the short and weekly windows when those records contain them. Some records contain no quota data; the widget shows unavailable rather than inventing values. If needed, point `CODEX_SESSIONS_DIR` at another sessions folder before starting the reader.

## Add the Driftglass widget

Open `widget.html`, copy its contents, then in Driftglass choose **Widgets → Add widget → New widget in code** and paste it. The widget refreshes every 30 seconds. It shows unavailable/stale states when a source has no current snapshot.

## Privacy and limitations

The reader binds to localhost and exposes only quota fields. It allows local widget requests and does not require credentials. Other local browser pages may also be able to request this endpoint while the reader is running, so close the reader when you are not using the widget (**Turn off Claude usage reader** if you installed it from Driftglass). Claude web and desktop usage is not collected; this connector is for Claude Code CLI.

These local sources are not official provider APIs. Their fields can change between CLI versions. The Codex data becomes available when Codex records a quota snapshot; Claude data becomes available after the configured status line receives quota fields.

## License

MIT
