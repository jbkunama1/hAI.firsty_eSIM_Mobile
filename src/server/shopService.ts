import type express from 'express';
import Stripe from 'stripe';
import {
  createShopOrder,
  getShopOrderById,
  getShopOrderByStripeSession,
  getShopOrderByToken,
  getShopProductById,
  getShopSettings,
  updateShopOrder,
} from './db.ts';
import {
  FirstyApiError,
  getEsimInstallLinks,
  getEsimUsage,
  orderEsim,
  orderEsimPackage,
} from './firstyClient.ts';
import {
  getAllowedChatIds,
  resolvePublicAppBaseUrl,
  sendTelegramMessage,
} from './telegramBot.ts';
import {
  SANDBOX_PLAN_REFERENCE,
  SANDBOX_VARIANT,
  TOP_UP_URL,
  type PublicOrderReceiptResponse,
  type ShopOrder,
  type StripeIntegrationStatus,
} from '../types/firsty.ts';

let stripeClient: Stripe | null = null;
let stripeKeyFingerprint: string | null = null;

function getStripeSecretKey(): string | null {
  const key = process.env.STRIPE_SECRET_KEY?.trim();
  return key && key.length > 10 ? key : null;
}

function getStripeWebhookSecret(): string | null {
  const secret = process.env.STRIPE_WEBHOOK_SECRET?.trim();
  return secret && secret.length > 8 ? secret : null;
}

function getStripeClient(): Stripe | null {
  const key = getStripeSecretKey();
  if (!key) return null;
  if (stripeClient && stripeKeyFingerprint === key) {
    return stripeClient;
  }
  stripeClient = new Stripe(key);
  stripeKeyFingerprint = key;
  return stripeClient;
}

export function getStripeStatus(req?: express.Request): StripeIntegrationStatus {
  const publicBase = resolvePublicAppBaseUrl(req);
  return {
    secretKeyConfigured: Boolean(getStripeSecretKey()),
    webhookSecretConfigured: Boolean(getStripeWebhookSecret()),
    recommendedWebhookUrl: publicBase ? `${publicBase}/api/stripe/webhook` : null,
  };
}

function resolveCheckoutOrigin(req: express.Request): string {
  const configuredShopUrl = process.env.SHOP_PUBLIC_URL?.trim();
  if (configuredShopUrl && /^https?:\/\//i.test(configuredShopUrl)) {
    return configuredShopUrl.replace(/\/+$/, '');
  }
  const forwardedHost = req.header('x-forwarded-host')?.split(',')[0]?.trim();
  const host = forwardedHost || req.header('host')?.split(',')[0]?.trim();
  if (host) {
    const proto = (req.header('x-forwarded-proto') || req.protocol || 'http').split(',')[0].trim();
    return `${proto}://${host}`.replace(/\/+$/, '');
  }
  const publicBase = resolvePublicAppBaseUrl(req);
  if (publicBase) return publicBase;
  return 'http://localhost:8112';
}

async function notifyAdminsOnTelegram(order: ShopOrder): Promise<void> {
  const chatIds = getAllowedChatIds();
  if (chatIds.length === 0 || !process.env.TELEGRAM_BOT_TOKEN?.trim()) return;
  const priceLabel =
    order.paymentProvider === 'sandbox_demo'
      ? 'FREE (Sandbox Demo)'
      : `${(order.amountCents / 100).toFixed(2)} ${order.currency} (Stripe)`;

  const lines = [
    `New Storefront Order: ${order.id}`,
    `Customer: ${order.customerName} (${order.customerEmail})`,
    `Plan: ${order.productName} [${order.planReference}]`,
    `Variant: ${order.esimVariant} · Payment: ${priceLabel}`,
    order.iccid
      ? `Provisioned ICCID: ${order.iccid}`
      : `Fulfillment: ${order.fulfillmentStatus}${order.errorMessage ? ` (${order.errorMessage})` : ''}`,
  ];
  if (order.esimVariant === SANDBOX_VARIANT) {
    lines.push(
      '',
      `Note: Sandbox eSIM (cannot be installed on a phone). Top up for real eSIMs: ${TOP_UP_URL}`
    );
  }
  const text = lines.join('\n');
  await Promise.allSettled(chatIds.map((chatId) => sendTelegramMessage(chatId, text)));
}

export async function provisionOrderWithFirsty(orderId: string): Promise<ShopOrder> {
  const order = getShopOrderById(orderId);
  if (!order) {
    throw new Error('Order not found.');
  }

  // Idempotency guard: do not re-order if already provisioned
  if (order.fulfillmentStatus === 'provisioned' && order.profileReference && order.esimReference) {
    return order;
  }

  const isSandbox = order.esimVariant === SANDBOX_VARIANT;
  const planToAttach = isSandbox ? SANDBOX_PLAN_REFERENCE : order.planReference;

  try {
    const esim = await orderEsim({
      esimVariant: order.esimVariant,
      externalProfileId: order.id,
      idempotencyKey: `shop-esim-${order.id}`,
    });

    let packageRef: string | null = null;
    let packageError: string | null = null;

    try {
      const pkg = await orderEsimPackage(esim.profileReference, esim.esimReference, {
        planReference: planToAttach,
        externalTransactionId: `${order.id}-pkg`,
        idempotencyKey: `shop-pkg-${order.id}`,
      });
      packageRef = pkg.packageReference;
    } catch (pkgErr) {
      packageError =
        pkgErr instanceof FirstyApiError
          ? `${pkgErr.payload.title}${pkgErr.payload.detail ? `: ${pkgErr.payload.detail}` : ''}`
          : pkgErr instanceof Error
            ? pkgErr.message
            : 'Package attachment failed';
    }

    const updated = updateShopOrder(order.id, {
      fulfillmentStatus: 'provisioned',
      profileReference: esim.profileReference,
      esimReference: esim.esimReference,
      iccid: esim.iccid,
      packageReference: packageRef,
      errorMessage: packageError,
    })!;

    void notifyAdminsOnTelegram(updated);
    return updated;
  } catch (err) {
    const message =
      err instanceof FirstyApiError
        ? `${err.payload.title}${err.payload.detail ? `: ${err.payload.detail}` : ''}`
        : err instanceof Error
          ? err.message
          : 'Firsty provisioning failed';

    const failed = updateShopOrder(order.id, {
      fulfillmentStatus: 'failed',
      errorMessage: message,
    })!;
    void notifyAdminsOnTelegram(failed);
    return failed;
  }
}

export async function checkoutSandboxDemo(input: {
  productId: string;
  customerName: string;
  customerEmail: string;
}): Promise<{ order: ShopOrder; receiptPath: string }> {
  const settings = getShopSettings();
  if (!settings.shopEnabled) {
    throw new Error('The storefront is currently closed by the administrator.');
  }

  const product = getShopProductById(input.productId);
  if (!product || !product.active) {
    throw new Error('Selected plan is not available.');
  }

  // Strict billing safeguard: no-payment demo checkout is ONLY allowed for free sandbox eSIMs!
  if (product.esimVariant !== SANDBOX_VARIANT) {
    throw new Error(
      `Plan "${product.name}" uses paid esimVariant "${product.esimVariant}" and requires Stripe Checkout. No-payment demo orders are restricted to free sandbox eSIMs.`
    );
  }

  const order = createShopOrder({
    product,
    customerName: input.customerName,
    customerEmail: input.customerEmail,
    amountCents: 0,
    paymentProvider: 'sandbox_demo',
    paymentStatus: 'demo_free',
  });

  const provisioned = await provisionOrderWithFirsty(order.id);
  return {
    order: provisioned,
    receiptPath: `/shop/order/${provisioned.orderToken}`,
  };
}

export async function checkoutWithStripe(
  req: express.Request,
  input: {
    productId: string;
    customerName: string;
    customerEmail: string;
  }
): Promise<{ checkoutUrl: string; order: ShopOrder }> {
  const settings = getShopSettings();
  if (!settings.shopEnabled) {
    throw new Error('The storefront is currently closed by the administrator.');
  }

  const stripe = getStripeClient();
  if (!stripe) {
    throw new Error(
      'Stripe is not configured on this server yet. Add STRIPE_SECRET_KEY (and STRIPE_WEBHOOK_SECRET) in Secrets, or use the free Sandbox Demo checkout.'
    );
  }

  const product = getShopProductById(input.productId);
  if (!product || !product.active) {
    throw new Error('Selected plan is not available.');
  }

  if (product.priceCents < 50) {
    throw new Error(
      'Stripe Checkout requires a minimum price of 0.50 in the selected currency. Update the product price in the Admin Console.'
    );
  }

  const order = createShopOrder({
    product,
    customerName: input.customerName,
    customerEmail: input.customerEmail,
    amountCents: product.priceCents,
    paymentProvider: 'stripe',
    paymentStatus: 'pending',
  });

  const origin = resolveCheckoutOrigin(req);
  const isSandbox = product.esimVariant === SANDBOX_VARIANT;

  const session = await stripe.checkout.sessions.create({
    mode: 'payment',
    customer_email: order.customerEmail,
    client_reference_id: order.id,
    line_items: [
      {
        quantity: 1,
        price_data: {
          currency: product.currency.toLowerCase(),
          unit_amount: product.priceCents,
          product_data: {
            name: `${product.name} (${product.dataLabel} / ${product.validityLabel})`,
            description: isSandbox
              ? `Sandbox test eSIM (${product.planReference}) — cannot be installed on a phone.`
              : `${product.region} eSIM data plan (${product.planReference})`,
          },
        },
      },
    ],
    metadata: {
      orderId: order.id,
      orderToken: order.orderToken,
      esimVariant: product.esimVariant,
      planReference: product.planReference,
    },
    success_url: `${origin}/shop/order/${order.orderToken}?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${origin}/shop?cancelled=1`,
  });

  if (!session.url) {
    updateShopOrder(order.id, {
      paymentStatus: 'failed',
      errorMessage: 'Stripe did not return a checkout URL.',
    });
    throw new Error('Stripe did not return a checkout URL.');
  }

  const updated = updateShopOrder(order.id, {
    stripeSessionId: session.id,
  })!;

  return {
    checkoutUrl: session.url,
    order: updated,
  };
}

export async function handleStripeWebhookEvent(
  rawBody: Buffer,
  signatureHeader: string | undefined
): Promise<{ received: boolean; eventType: string }> {
  const stripe = getStripeClient();
  const webhookSecret = getStripeWebhookSecret();
  if (!stripe || !webhookSecret) {
    throw new Error('Stripe webhook handling is not configured on this server.');
  }
  if (!signatureHeader) {
    throw new Error('Missing stripe-signature header.');
  }

  const event = stripe.webhooks.constructEvent(rawBody, signatureHeader, webhookSecret);

  if (
    event.type === 'checkout.session.completed' ||
    event.type === 'checkout.session.async_payment_succeeded'
  ) {
    const session = event.data.object as Stripe.Checkout.Session;
    const orderId = session.metadata?.orderId || session.client_reference_id || null;
    const order =
      (orderId ? getShopOrderById(orderId) : null) ||
      (session.id ? getShopOrderByStripeSession(session.id) : null);

    if (order && session.payment_status === 'paid') {
      updateShopOrder(order.id, {
        paymentStatus: 'paid',
        stripeSessionId: session.id,
      });
      await provisionOrderWithFirsty(order.id);
    }
  } else if (event.type === 'checkout.session.expired') {
    const session = event.data.object as Stripe.Checkout.Session;
    const order = session.id ? getShopOrderByStripeSession(session.id) : null;
    if (order && order.paymentStatus === 'pending') {
      updateShopOrder(order.id, {
        paymentStatus: 'failed',
        errorMessage: 'Stripe Checkout session expired before payment completed.',
      });
    }
  }

  return { received: true, eventType: event.type };
}

export async function getPublicOrderReceipt(
  orderToken: string
): Promise<PublicOrderReceiptResponse | null> {
  let order = getShopOrderByToken(orderToken);
  if (!order) return null;

  // If returning from Stripe before the webhook lands, safely verify payment status directly with Stripe
  if (
    order.paymentProvider === 'stripe' &&
    order.paymentStatus === 'pending' &&
    order.stripeSessionId
  ) {
    const stripe = getStripeClient();
    if (stripe) {
      try {
        const session = await stripe.checkout.sessions.retrieve(order.stripeSessionId);
        if (session.payment_status === 'paid') {
          updateShopOrder(order.id, { paymentStatus: 'paid' });
          order = await provisionOrderWithFirsty(order.id);
        }
      } catch {
        // Keep current status; webhook can still settle it
      }
    }
  }

  let installLinks = null;
  let usage = null;

  if (order.fulfillmentStatus === 'provisioned' && order.profileReference && order.esimReference) {
    const [linksRes, usageRes] = await Promise.allSettled([
      getEsimInstallLinks(order.profileReference, order.esimReference),
      getEsimUsage(order.profileReference, order.esimReference),
    ]);
    if (linksRes.status === 'fulfilled') installLinks = linksRes.value;
    if (usageRes.status === 'fulfilled') usage = usageRes.value;
  }

  return {
    order,
    isSandbox: order.esimVariant === SANDBOX_VARIANT,
    installLinks,
    usage,
  };
}
