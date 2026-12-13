import { Bot, InlineKeyboard, type Context } from "grammy";
import { config } from "../config.js";
import * as repo from "../db/repo.js";
import type { CallRow } from "../db/repo.js";
import * as calls from "../services/calls.js";
import type { ResolvedVerdict } from "../services/grader.js";
import * as msg from "./messages.js";

const HTML = { parse_mode: "HTML" as const, link_preview_options: { is_disabled: true } };

function proofUrl(callId: string): string {
  return `${config().WEB_BASE_URL}/calls/${callId}`;
}

function displayName(ctx: Context): string {
  const u = ctx.from!;
  return [u.first_name, u.last_name].filter(Boolean).join(" ") || u.username || `user ${u.id}`;
}

function confirmKeyboard(pendingId: string, candidates: Array<{ symbol: string; name: string }>, chosen: number): InlineKeyboard {
  const kb = new InlineKeyboard().text("✅ Confirm", `ok:${pendingId}`).text("✖️ Cancel", `no:${pendingId}`);
  const others = candidates.map((c, i) => ({ c, i })).filter((x) => x.i !== chosen);
  if (others.length) {
    kb.row();
    for (const { c, i } of others) kb.text(`Use ${c.symbol} (${c.name.slice(0, 18)})`, `pick:${pendingId}:${i}`);
  }
  return kb;
}

export function createBot(): Bot {
  const bot = new Bot(config().TELEGRAM_BOT_TOKEN);

  bot.command(["start", "help"], (ctx) => ctx.reply(msg.help(ctx.me.username ?? "CallboardBot"), HTML));

  // ---- making a call ----
  async function handleCallText(ctx: Context, text: string): Promise<void> {
    if (!ctx.from || !ctx.chat || !ctx.message) return;
    await ctx.replyWithChatAction("typing");
    const status = await ctx.reply(msg.working.reading, { ...HTML, reply_parameters: { message_id: ctx.message.message_id } });
    const edit = (t: string, extra: object = {}) => ctx.api.editMessageText(ctx.chat!.id, status.message_id, t, { ...HTML, ...extra });

    try {
      const out = await calls.prepare({ text, tgUserId: ctx.from.id, replyToMessageId: ctx.message.message_id });
      if (out.kind === "not_a_call") {
        await edit("That doesn't look like a price call. Try: <code>SOL above $300 by Friday</code>. Send /help for more.");
        return;
      }
      if (out.kind === "clarify") {
        await edit(`🤔 ${out.question}`);
        return;
      }
      if (out.kind === "rejected") {
        await edit(msg.errors.rejected(out.reason));
        return;
      }
      const pendingId = await repo.createPending({ tgUserId: ctx.from.id, chatId: ctx.chat.id, messageId: status.message_id, payload: out.payload });
      await edit(msg.confirmCard(out.payload), { reply_markup: confirmKeyboard(pendingId, out.payload.candidates, out.payload.chosen) });
    } catch (e) {
      console.error("[bot] prepare failed", e instanceof Error ? e.message : e);
      await edit(msg.errors.generic).catch(() => undefined);
    }
  }

  bot.command("call", async (ctx) => {
    const text = ctx.match?.toString().trim();
    if (!text) {
      await ctx.reply("Add your call after the command, for example: <code>/call SOL above $300 by Friday</code>", HTML);
      return;
    }
    await handleCallText(ctx, text);
  });

  bot.command("mycalls", async (ctx) => {
    if (!ctx.from) return;
    const caller = await repo.findCallerByTgId(ctx.from.id);
    if (!caller) {
      await ctx.reply("You haven't made any calls yet. Send one like <code>SOL above $300 by Friday</code>.", HTML);
      return;
    }
    const [stats, list] = await Promise.all([repo.callerStats(caller.id), repo.callsForCaller(caller.id)]);
    await ctx.reply(msg.callerCard(caller.username ? `@${caller.username}` : caller.display_name, stats, list), HTML);
  });

  bot.command("caller", async (ctx) => {
    const u = ctx.match?.toString().trim();
    if (!u) {
      await ctx.reply("Usage: <code>/caller @username</code>", HTML);
      return;
    }
    const caller = await repo.findCallerByUsername(u);
    if (!caller) {
      await ctx.reply(msg.errors.callerNotFound(u), HTML);
      return;
    }
    const [stats, list] = await Promise.all([repo.callerStats(caller.id), repo.callsForCaller(caller.id)]);
    await ctx.reply(msg.callerCard(`@${caller.username}`, stats, list), HTML);
  });

  bot.command("leaderboard", async (ctx) => {
    const min = config().LEADERBOARD_MIN_RESOLVED;
    const rows = await repo.leaderboard(min, 10);
    await ctx.reply(msg.leaderboardCard(rows, min, config().WEB_BASE_URL), HTML);
  });

  // Plain text: always in private chats; in groups only when the bot is mentioned or replied to.
  bot.on("message:text", async (ctx) => {
    const text = ctx.message.text;
    if (text.startsWith("/")) return;
    const isPrivate = ctx.chat.type === "private";
    const mention = `@${ctx.me.username}`;
    const mentioned = text.toLowerCase().includes(mention.toLowerCase());
    const repliedToBot = ctx.message.reply_to_message?.from?.id === ctx.me.id;
    if (!isPrivate && !mentioned && !repliedToBot) return;
    const clean = text.replace(new RegExp(mention, "ig"), "").trim();
    if (!clean) return;
    await handleCallText(ctx, clean);
  });

  // ---- confirmation buttons ----
  bot.callbackQuery(/^ok:(.+)$/, async (ctx) => {
    const pendingId = ctx.match[1]!;
    const pending = await repo.getPending(pendingId);
    if (pending && pending.tg_user_id !== ctx.from.id) {
      await ctx.answerCallbackQuery({ text: "Only the person who made this call can confirm it." });
      return;
    }
    await ctx.answerCallbackQuery();
    await ctx.editMessageText(msg.working.recording, HTML).catch(() => undefined);
    await ctx.replyWithChatAction("typing").catch(() => undefined);
    const out = await calls.confirm({ pendingId, tgUserId: ctx.from.id, username: ctx.from.username, displayName: displayName(ctx) });
    switch (out.kind) {
      case "recorded":
        await ctx.editMessageText(msg.receipt(out.call, proofUrl(out.call.id)), HTML);
        return;
      case "not_owner":
        await ctx.editMessageText(msg.errors.notOwner, HTML).catch(() => undefined);
        return;
      case "expired":
        await ctx.editMessageText(msg.errors.expired, HTML);
        return;
      case "already_taken":
        await ctx.editMessageText(msg.errors.alreadyTaken, HTML).catch(() => undefined);
        return;
      case "failed":
        await ctx.editMessageText(msg.errors.rejected(out.reason), HTML);
        return;
    }
  });

  bot.callbackQuery(/^no:(.+)$/, async (ctx) => {
    const pending = await repo.getPending(ctx.match[1]!);
    if (pending && pending.tg_user_id !== ctx.from.id) {
      await ctx.answerCallbackQuery({ text: "Only the person who made this call can cancel it." });
      return;
    }
    await repo.takePending(ctx.match[1]!);
    await ctx.answerCallbackQuery();
    await ctx.editMessageText(msg.errors.cancelled, HTML);
  });

  bot.callbackQuery(/^pick:(.+):(\d+)$/, async (ctx) => {
    const [, pendingId, idx] = ctx.match;
    const pending = await repo.getPending(pendingId!);
    if (!pending || pending.expired) {
      await ctx.answerCallbackQuery();
      await ctx.editMessageText(msg.errors.expired, HTML);
      return;
    }
    if (pending.tg_user_id !== ctx.from.id) {
      await ctx.answerCallbackQuery({ text: "Only the person who made this call can change it." });
      return;
    }
    await ctx.answerCallbackQuery({ text: "Updating price…" });
    const out = await calls.switchCandidate(pending.payload, Number(idx));
    if (out.kind !== "pending") {
      await ctx.editMessageText(out.kind === "rejected" ? msg.errors.rejected(out.reason) : msg.errors.generic, HTML);
      return;
    }
    await repo.updatePending(pendingId!, out.payload);
    await ctx.editMessageText(msg.confirmCard(out.payload), { ...HTML, reply_markup: confirmKeyboard(pendingId!, out.payload.candidates, out.payload.chosen) });
  });

  bot.catch((err) => console.error("[bot] unhandled", err.error));
  return bot;
}

/** Posts a result as a reply to the original call message. */
export function resultNotifier(bot: Bot) {
  return async (call: CallRow, v: ResolvedVerdict): Promise<void> => {
    const stats = await repo.callerStats(call.caller_id);
    const text = msg.result(call, v, stats, proofUrl(call.id));
    try {
      await bot.api.sendMessage(call.chat_id, text, { ...HTML, reply_parameters: { message_id: call.message_id, allow_sending_without_reply: true } });
    } catch {
      await bot.api.sendMessage(call.chat_id, text, HTML);
    }
  };
}

export async function alertAdmin(bot: Bot, text: string): Promise<void> {
  const id = config().ADMIN_CHAT_ID;
  if (!id) return;
  await bot.api.sendMessage(id, text).catch((e) => console.error("[bot] admin alert failed", e?.message ?? e));
}
