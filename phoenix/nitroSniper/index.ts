// NitroSniper for Discord Phoenix (Equicord-2).
// Original Vencord plugin by neoarz: https://github.com/neoarz/NitroSniper (MIT)

import { RestAPI } from "@api/RestAPI";
import { definePluginSettings } from "@api/Settings";
import { UserStore } from "@api/Stores";
import { log } from "@utils/Logger";
import { showToast } from "@utils/native";
import definePlugin, { OptionType } from "@utils/types";

const GIFT_LINK_REGEX = /(?:discord\.gift\/|discord\.com\/gifts?\/)([a-zA-Z0-9]{16,24})/;

const SUCCESS_COLOR = 0x43b581;
const FAILURE_COLOR = 0xf04747;
const TEST_COLOR = 0x5865f2;

interface GatewayMessage {
    id: string;
    channel_id: string;
    guild_id?: string;
    content?: string;
    timestamp: string;
    author?: { id: string; username: string; global_name?: string | null; avatar?: string | null; };
}

interface ClaimRequest {
    code: string;
    message: GatewayMessage;
}

interface GiftCode {
    store_listing?: { sku?: { name?: string; }; };
    subscription_plan?: { name?: string; };
}

let running = false;
let claiming = false;
let startTime = 0;
let queue: ClaimRequest[] = [];

const settings = definePluginSettings({
    ignoreOwnGiftLinks: {
        type: OptionType.BOOLEAN,
        description: "Do not redeem Nitro gift links from messages sent by you.",
        default: false,
    },
    whitelistedUsers: {
        type: OptionType.STRING,
        description: "Comma-separated Discord user IDs to ignore. Gift links from these users will not be redeemed.",
        default: "",
    },
    webhookUrl: {
        type: OptionType.STRING,
        description: "Discord webhook URL to notify after each redeem attempt. Leave empty to disable.",
        default: "",
        componentProps: { type: "password" },
    },
    testWebhook: {
        type: OptionType.COMPONENT,
        description: "Send a test message to the configured webhook.",
        render(): Equicord.UiNode {
            return { type: "button", id: "nitrosniper-test-webhook", label: "Send Test Webhook", variant: "primary", size: "small", action: "test" };
        },
        onAction(action: string) {
            if (action !== "test") return;
            postWebhook({
                title: "NitroSniper Webhook Test",
                color: TEST_COLOR,
                description: "Your NitroSniper webhook is configured correctly.",
            }).then(
                () => showToast?.("Test webhook sent successfully.", "success"),
                error => showToast?.(errorMessage(error), "danger"),
            );
        },
    },
});

function errorMessage(error: any): string {
    return String(error?.body?.message ?? error?.message ?? error);
}

function escapeMarkdown(value: string): string {
    return value.replace(/([\\`*_{}[\]()#+.!|>~-])/g, "\\$1");
}

function isIgnored(message: GatewayMessage): boolean {
    const authorId = message.author?.id;
    if (!authorId) return false;
    if (settings.store.ignoreOwnGiftLinks && authorId === UserStore.getCurrentUser()?.id) return true;
    return settings.store.whitelistedUsers.split(",").some(id => id.trim() === authorId);
}

async function postWebhook(embed: Record<string, unknown>): Promise<void> {
    const url = settings.store.webhookUrl.trim();
    if (!url) throw new Error("Webhook URL is empty.");

    const target = new URL(url);
    target.searchParams.set("wait", "true");
    const response = await fetch(target, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
            username: "NitroSniper",
            embeds: [{ ...embed, timestamp: new Date().toISOString(), footer: { text: "NitroSniper" } }],
            allowed_mentions: { parse: [] },
        }),
    });
    if (!response.ok) throw new Error(`Webhook request failed with status ${response.status}.`);
}

async function resolveGiftType(code: string): Promise<string | undefined> {
    try {
        const { body } = await RestAPI.get<GiftCode>({
            url: `/entitlements/gift-codes/${code}`,
            query: { with_application: false, with_subscription_plan: true },
        });
        return body.subscription_plan?.name ?? body.store_listing?.sku?.name;
    } catch {
        return undefined;
    }
}

async function notifyClaim({ code, message }: ClaimRequest, error?: string): Promise<void> {
    if (!settings.store.webhookUrl.trim()) return;

    const { author } = message;
    const giftType = await resolveGiftType(code);
    const fields = [
        { name: "Message:", value: `[Posted here!](https://discord.com/channels/${message.guild_id ?? "@me"}/${message.channel_id}/${message.id})` },
    ];
    if (author) fields.unshift({ name: "Code sent by:", value: `[${escapeMarkdown(author.global_name ?? author.username)}](https://discord.com/users/${author.id})` });
    if (giftType) fields.unshift({ name: "Gift Type:", value: escapeMarkdown(giftType) });
    if (error) fields.push({ name: "Error:", value: escapeMarkdown(error).slice(0, 1024) });

    await postWebhook({
        title: error ? "Failed to claim nitro" : "Yay! Claimed a Nitro!",
        color: error ? FAILURE_COLOR : SUCCESS_COLOR,
        author: author && {
            name: author.global_name ?? author.username,
            icon_url: author.avatar ? `https://cdn.discordapp.com/avatars/${author.id}/${author.avatar}.png?size=128` : undefined,
        },
        fields,
    });
}

async function processQueue(): Promise<void> {
    if (claiming) return;
    claiming = true;
    try {
        let request: ClaimRequest | undefined;
        while (running && (request = queue.shift())) {
            let error: string | undefined;
            try {
                // Rejects unless Discord answers with a 2xx, so a claim is only reported when it went through.
                await RestAPI.post({ url: `/entitlements/gift-codes/${request.code}/redeem`, body: {} });
                log.info("redeemed a gift code");
            } catch (err) {
                error = errorMessage(err);
                log.error(`could not redeem a gift code: ${error}`);
            }
            notifyClaim(request, error).catch(err => log.error(`could not send the webhook: ${errorMessage(err)}`));
        }
    } finally {
        claiming = false;
    }
}

definePlugin({
    name: "NitroSniper",
    description: "Automatically redeems Nitro gift links sent in chat.",
    authors: [
        { name: "neoarz", id: "218675193592283137" },
        { name: "luoxthedev" },
    ],
    tags: ["Chat", "Utility"],
    settings,

    start() {
        running = true;
        startTime = Date.now();
        queue = [];
    },

    stop() {
        running = false;
        queue = [];
    },

    gateway: {
        MESSAGE_CREATE(message: GatewayMessage) {
            const code = message.content?.match(GIFT_LINK_REGEX)?.[1];
            if (!code || isIgnored(message) || Date.parse(message.timestamp) < startTime) return;
            queue.push({ code, message });
            void processQueue();
        },
    },
});
