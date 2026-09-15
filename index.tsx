/*
Made with ❤️ by neoarz
I am not responsible for any damage caused by this plugin; use at your own risk
Vencord does not endorse/support this plugin (Works with Equicord as well)
dm @neoarz if u need help or have any questions
https://github.com/neoarz/NitroSniper
*/

import { Logger } from "@utils/Logger";
import definePlugin from "@utils/types";
import { Message } from "@vencord/discord-types";
import { findByPropsLazy } from "@webpack";
import { RestAPI, UserStore } from "@webpack/common";

import { resolveGiftType } from "./giftCode";
import { settings } from "./settings";
import type { ClaimRequest, WebhookResult } from "./types";
import { sendClaimWebhook } from "./webhook";

const GIFT_LINK_REGEX = /(?:discord\.gift\/|discord\.com\/gifts?\/)([a-zA-Z0-9]{16,24})/;

const logger = new Logger("NitroSniper");
const GiftActions = findByPropsLazy("redeemGiftCode");

let startTime = 0;
let claiming = false;
const claimQueue: ClaimRequest[] = [];

function resetState() {
    startTime = Date.now();
    claimQueue.length = 0;
    claiming = false;
    logger.log("State reset. Monitoring for gift codes...");
}

function toError(error: unknown) {
    if (error instanceof Error) return error;
    if (typeof error === "object" && error !== null) {
        const obj = error as any;
        const msg = obj.message || obj.body?.message || obj.code || JSON.stringify(error);
        return new Error(msg);
    }
    return new Error(String(error));
}

function isOwnMessage(message: Message) {
    return message.author?.id === UserStore.getCurrentUser()?.id;
}

function shouldSkipMessage(message: Message) {
    return settings.store.ignoreOwnGiftLinks && isOwnMessage(message);
}

function isWhitelistedUser(message: Message) {
    const raw = settings.store.whitelistedUsers;
    if (!raw) return false;
    const list = raw.split(",").map(id => id.trim()).filter(Boolean);
    return message.author?.id != null && list.includes(message.author.id);
}

function isMessageOlderThanStart(message: Message) {
    return new Date(message.timestamp).getTime() < startTime;
}

function extractGiftCode(content: string) {
    return content.match(GIFT_LINK_REGEX)?.[1] ?? null;
}

function createClaimRequest(message: Message): ClaimRequest | null {
    const code = message.content ? extractGiftCode(message.content) : null;
    if (!code) return null;

    const authorId = message.author?.id;
    const authorAvatar = message.author?.avatar;

    return {
        code,
        authorId,
        authorName: message.author?.globalName ?? message.author?.username,
        authorUsername: message.author?.username,
        authorAvatarUrl: authorId && authorAvatar
            ? `https://cdn.discordapp.com/avatars/${authorId}/${authorAvatar}.png?size=128`
            : undefined,
        channelId: message.channel_id,
        guildId: message.guild_id,
        messageId: message.id
    };
}

function notifyClaim(result: WebhookResult, request: ClaimRequest, giftType: string | null) {
    void sendClaimWebhook(
        settings.store.webhookUrl,
        result,
        request,
        giftType
    ).catch(webhookError => {
        logger.error("Failed to send webhook notification", webhookError);
    });
}

function continueQueue() {
    claiming = false;
    processQueue();
}

function handleClaimSuccess(request: ClaimRequest, giftType: Promise<string | null>) {
    logger.log(`✓ Successfully redeemed code: ${request.code}`);
    void giftType.then(type => notifyClaim("claimed", request, type));
    continueQueue();
}

function handleClaimFailure(request: ClaimRequest, error: Error, giftType: Promise<string | null>) {
    logger.error(`✗ Failed to redeem code: ${request.code} — ${error.message}`);
    void giftType.then(type => notifyClaim("failed", request, type));
    continueQueue();
}

async function redeemCode(code: string): Promise<void> {
    logger.log(`Attempting to redeem code: ${code}`);

    // Try internal function first
    try {
        if (GiftActions?.redeemGiftCode) {
            logger.log("Trying internal GiftActions.redeemGiftCode...");
            const result = GiftActions.redeemGiftCode(code);
            if (result && typeof result.then === "function") {
                await result;
                logger.log("Internal redeem succeeded via Promise");
                return;
            }
            logger.log("Internal redeem returned non-Promise, treating as success");
            return;
        }
        logger.log("GiftActions.redeemGiftCode not available, using REST API");
    } catch (e) {
        logger.warn("Internal redeem failed, falling back to REST API:", e);
    }

    // Fallback: REST API
    logger.log(`POST /entitlements/gift-codes/${code}/redeem`);
    const { body } = await RestAPI.post({
        url: `/entitlements/gift-codes/${code}/redeem`,
        body: {},
        oldFormErrors: true
    });
    logger.log("REST API redeem response:", body);
}

async function processQueue() {
    if (claiming) {
        logger.log("Already claiming, waiting...");
        return;
    }

    const request = claimQueue.shift();
    if (!request) return;

    logger.log(`Processing queue — code: ${request.code} from ${request.authorName} (${request.authorUsername})`);
    claiming = true;

    const giftType = settings.store.webhookUrl.trim()
        ? resolveGiftType(request.code)
        : Promise.resolve(null);

    try {
        await redeemCode(request.code);
        handleClaimSuccess(request, giftType);
    } catch (restError: any) {
        const errorMsg = restError?.body?.message
            || restError?.body?.code
            || (typeof restError === "object" ? JSON.stringify(restError) : String(restError));
        handleClaimFailure(request, new Error(errorMsg), giftType);
    }
}

export default definePlugin({
    name: "NitroSniper",
    description: "Automatically redeems Nitro gift links sent in chat",
    authors: [{
        name: "neoarz",
        id: 218675193592283137n
    }],
    tags: ["Chat", "Utility"],
    searchTerms: ["nitro", "gift", "redeem", "snipe"],
    settings,

    start() {
        logger.log("Plugin started — scanning for gift codes...");
        resetState();
    },

    flux: {
        MESSAGE_CREATE({ message }: { message: Message; }) {
            if (!message.content) return;
            if (shouldSkipMessage(message)) {
                logger.log("Skipping own message");
                return;
            }
            if (isWhitelistedUser(message)) {
                logger.log(`Skipping whitelisted user: ${message.author?.id}`);
                return;
            }
            if (isMessageOlderThanStart(message)) return;

            const code = extractGiftCode(message.content);
            if (!code) return;

            logger.log(`Gift code detected: ${code} — from ${message.author?.globalName ?? message.author?.username}`);

            const request = createClaimRequest(message);
            if (!request) return;

            claimQueue.push(request);
            logger.log(`Queue size: ${claimQueue.length}`);
            processQueue();
        }
    }
});
