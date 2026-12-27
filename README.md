# Claude & Codex Usage Widget

A custom widget for [Driftglass](https://github.com/driftglass-tb/driftglass) that puts Claude and Codex usage limits side by side.

## Status

This repository is the extension starter. The Driftglass custom widget sandbox can make web requests, but it cannot read local files or reach the parent app. Claude and Codex usage data is exposed through authenticated web-app endpoints rather than documented public usage APIs. Before adding a connector, we need to settle how credentials and session access should work; this widget must not ask users to paste session cookies or API secrets into HTML.

`widget.html` is a standalone layout prototype. Its sample values are labeled as examples and are not live account data.

## Target

- Show Claude and Codex usage windows, remaining percentage, and reset time.
- Refresh on a modest interval and show clear loading, expired-session, and unavailable states.
- Keep account credentials out of widget HTML and saved widget data.
- Work as a Driftglass custom code widget, using `widget.load()` / `widget.save()` only for non-secret preferences.

## Try the layout

Open `widget.html`, copy its contents, then in Driftglass open **Widgets → Add widget → New widget in code** and paste it. The figures are sample data until a supported connector is implemented.

## Development

The integration should use an explicitly supported, least-privilege source for each provider. Document the data source, required access, refresh behavior, and privacy impact before enabling live usage. Do not bundle tokens or embed session cookies in a widget.

## License

MIT
