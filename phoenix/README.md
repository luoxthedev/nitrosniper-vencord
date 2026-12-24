# NitroSniper for Discord Phoenix

Port of NitroSniper to [Equicord-2](https://github.com/Equicord/Equicord-2), the Equicord version for Discord Phoenix. It has the same settings as the Vencord version: ignore own links, whitelist, webhook and test button.

> [!CAUTION]
> **Use at your own risk.** This plugin is against Discord's Terms of Service and can result in a ban. Equicord does not accept Nitro snipers, so do not open a pull request or ask for support there.

> [!WARNING]
> Experimental. It passes simulated tests in Equicord-2's plugin engine, but has not been tried in a running Phoenix yet. Windows only for now, because Equicord-2 does not fully support REST requests on Linux and macOS yet.

## Installation

You need [Git](https://git-scm.com/download), [Rust](https://rustup.rs) with the MSVC build tools, [just](https://just.systems), [Node.js](https://nodejs.org) 22.18 or newer and [pnpm](https://pnpm.io).

1. Get both repositories, side by side (PowerShell):
   ```powershell
   git clone https://github.com/Equicord/Equicord-2
   git clone https://github.com/luoxthedev/nitrosniper-vencord
   ```

2. Copy the plugin into Equicord-2:
   ```powershell
   Copy-Item -Recurse nitrosniper-vencord\phoenix\nitroSniper Equicord-2\plugins\
   ```

3. Close Discord Phoenix, then build and inject:
   ```powershell
   cd Equicord-2
   just setup
   just build
   just inject
   ```

4. Start Phoenix and enable **NitroSniper** in Settings > Equicord > Plugins.

After an update of the plugin, repeat steps 2 and 3.

## Differences from the Vencord version

- Codes are redeemed through Discord's REST API only. A claim is reported as successful only when Discord accepts it.
- Webhook messages also say why a claim failed.
- Gift codes are not written to the log.
