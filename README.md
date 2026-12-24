# NitroSniper

> [!NOTE]
> **Using Discord Phoenix (the new Rust client)?** The version for [Equicord-2](https://github.com/Equicord/Equicord-2) is in the [`phoenix/`](phoenix/) folder. It is experimental. The rest of this page is about the Vencord version.

A Vencord plugin that automatically detects and redeems Discord Nitro gift links sent in chat (DMs and servers).

> [!CAUTION]
> **Use at your own risk.** This plugin is against Discord's Terms of Service and can result in a ban. Vencord does not endorse this plugin.

## Features

- Auto-detects `discord.gift` and `discord.com/gifts` links in messages
- Redeems gift codes automatically via Discord's internal API
- **Whitelist** — ignore gift links from specific user IDs
- **Ignore own messages** — skip codes you send yourself
- **Webhook notifications** — get notified on Discord when a code is claimed or fails
- Claim queue to process codes one at a time (avoids rate limits)
- Skips old messages (only processes new ones after plugin start)

## Installation

> [!IMPORTANT]
> You **must** have the self-built (injected) version of Vencord installed — not the web/browser version. Custom plugins only work with the desktop client patcher. Follow the [official Vencord installation guide](https://docs.vencord.dev/installing/) to build and inject Vencord into Discord Desktop or Vesktop.

### Prerequisites

- [Node.js](https://nodejs.org/) (v18 or higher)
- [pnpm](https://pnpm.io/installation)
- [Git](https://git-scm.com/downloads)

### Steps

1. Build Vencord from source if you haven't already:
   ```bash
   git clone https://github.com/Vendicated/Vencord
   cd Vencord
   pnpm install --frozen-lockfile
   pnpm build
   pnpm inject
   ```

2. Navigate to your Vencord `userplugins` folder:
   - **Windows:** `%APPDATA%\vencord\userplugins\`
   - **Linux:** `~/.config/vencord/userplugins/`
   - **macOS:** `~/Library/Application Support/vencord/userplugins/`

3. Clone this repository into `userplugins`:
   ```bash
   git clone https://github.com/luoxthedev/nitrosniper-vencord.git
   ```

4. Rebuild Vencord:
   ```bash
   cd /path/to/Vencord
   pnpm build
   ```

5. Restart Discord.

6. Enable **NitroSniper** in Vencord Settings > Plugins.

## Settings

| Setting | Type | Default | Description |
|---|---|---|---|
| **Ignore Own Gift Links** | Toggle | Off | Don't redeem gift links from your own messages. |
| **Whitelisted Users** | Text | *(empty)* | Comma-separated Discord user IDs. Gift links from these users will **not** be redeemed. |
| **Webhook URL** | Text | *(empty)* | Discord webhook URL for claim notifications. Leave empty to disable. |
| **Send Test Webhook** | Button | — | Sends a test message to verify your webhook works. |

### How the whitelist works

Enter one or more Discord user IDs separated by commas:

```
123456789012345678,987654321098765432
```

When a message containing a gift link is sent by a whitelisted user, the plugin will skip it entirely — whether it's in a DM or a server channel. A log message is written for debugging.

To find a user's ID, enable **Developer Mode** in Discord (Settings > Advanced > Developer Mode), then right-click a user > **Copy User ID**.

## How it works

1. The plugin listens to Discord's `MESSAGE_CREATE` Flux event.
2. Each incoming message is checked for a gift link via regex.
3. If a link is found and the author is not whitelisted (and not yourself, if enabled), the code is added to a claim queue.
4. The queue processes one code at a time, first trying `GiftActions.redeemGiftCode` (Discord's internal function), then falling back to the REST API (`POST /entitlements/gift-codes/{code}/redeem`).
5. If a webhook URL is configured, a notification is sent with the result (claimed/failed), gift type, and who sent it.

## Credits

- [Vencord](https://github.com/vencord/vencord)
- [neoarz](https://github.com/neoarz) — original plugin author

## License

MIT — see [LICENSE](LICENSE).
