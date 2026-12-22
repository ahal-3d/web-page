import { STORE_CONFIG } from '../config/catalog';
import type { OrderRecipe } from '../types/storefront';

export async function sendOrderNotification(recipe: OrderRecipe): Promise<void> {
  const label = recipe.type === 'inquiry' ? 'Custom Inquiry' : 'New Order';
  const summary = [
    `📦 *${label}: ${recipe.orderId}*`,
    `Module: ${recipe.module} (${recipe.sizeTier})`,
    `Colors: ${recipe.baseColor} / ${recipe.accentColor}`,
    `Total: ₹${recipe.totalPrice}`,
    `Customer: ${recipe.customer.name} (${recipe.customer.whatsapp})`,
    recipe.customer.notes ? `Notes: ${recipe.customer.notes}` : '',
  ]
    .filter(Boolean)
    .join('\n');

  // Discord Webhook (free tier)
  if (STORE_CONFIG.discordWebhookUrl) {
    try {
      await fetch(STORE_CONFIG.discordWebhookUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ content: summary }),
      });
    } catch (err) {
      console.warn('Discord webhook failed:', err);
    }
  }

  // Telegram Bot (free tier)
  if (STORE_CONFIG.telegramBotToken && STORE_CONFIG.telegramChatId) {
    try {
      const url = `https://api.telegram.org/bot${STORE_CONFIG.telegramBotToken}/sendMessage`;
      await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chat_id: STORE_CONFIG.telegramChatId,
          text: summary,
          parse_mode: 'Markdown',
        }),
      });
    } catch (err) {
      console.warn('Telegram notification failed:', err);
    }
  }
}
