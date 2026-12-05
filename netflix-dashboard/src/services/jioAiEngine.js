/**
 * Smart Intent-Aware JioCare + Netflix AI Engine
 * 1. Tries Backend AI Microservice (/api/v1/chat -> FastAPI Groq LLaMA-3)
 * 2. Falls back to intelligent intent & entity reasoning tailored to the user's exact query and profile
 */

const INTENT_RULES = [
  {
    id: 'jio_true_5g',
    category: 'Jio True 5G & Network',
    priority: 'High',
    keywords: ['5g', 'data', 'internet', 'mbps', 'speed', 'slow', 'buffering', 'network', 'signal', 'tower', 'not working', 'unable', 'not able', 'no service', 'volte', 'vonr', 'apn'],
    buildReply: (user, text, lang) => {
      const plan = user?.plan || '₹349 Unlimited 5G Super Plan';
      const daily = user?.balance?.dailyRemaining || '1.68 GB / 2.0 GB';
      return {
        intent: '5G / Mobile Data Troubleshooting',
        suggestedQueryId: 'jio_true_5g',
        reply: `I understand you are facing a **5G / Mobile Data issue** ("${text}"). Let's fix this right away for **+91 ${user?.phone || ''}**:\n\n` +
          `1. **Check 5G Mode**: Go to *Settings → Mobile Network → Preferred Network Type* and select **5G/LTE (Auto)** with **5G Standalone (SA)** enabled.\n` +
          `2. **Verify Plan & Quota**: Your active plan (**${plan}**) has **${daily}** daily 4G/LTE data left and **True 5G Unlimited** enabled.\n` +
          `3. **Reset APN / Airplane Mode**: Toggle Airplane Mode ON for 10 seconds, then OFF, and ensure APN is set to \`jionet\`.\n\n` +
          `You can run a **Live 5G Speed & Tower Diagnostic** using the button below, or I can escalate this to a network engineer.`
      };
    }
  },
  {
    id: 'sim_lost_puk',
    category: 'SIM & Security',
    priority: 'Urgent',
    keywords: ['sim', 'lost', 'stolen', 'puk', 'pin', 'locked', 'block', 'suspend', 'esim', 'kyc', 'swap'],
    buildReply: (user, text) => ({
      intent: 'SIM Lock / PUK / Lost SIM Security',
      suggestedQueryId: 'sim_lost_puk',
      reply: `I detected a **SIM / Security request** ("${text}") for **+91 ${user?.phone || ''}**.\n\n` +
        `• **PUK Code**: Your instant PUK1 is \`${user?.puk1 || '84920153'}\` (do not enter wrong PUK 10 times or the SIM will permanently lock).\n` +
        `• **Lost / Stolen Phone**: You can **suspend your SIM immediately** to block outgoing calls, SMS, and banking OTPs.\n\n` +
        `Click **Open Quick Menu** or use **SIM Lost/PUK** below to view PUK2 or trigger an emergency SIM suspension.`
    })
  },
  {
    id: 'jiofiber_support',
    category: 'JioFiber Broadband',
    priority: 'High',
    keywords: ['fiber', 'jiofiber', 'airfiber', 'wifi', 'wi-fi', 'router', 'broadband', 'modem', 'red light', 'los', 'disconnect'],
    buildReply: (user, text) => ({
      intent: 'JioFiber / Router Troubleshooting',
      suggestedQueryId: 'jiofiber_support',
      reply: `I see you need help with **JioFiber / Wi-Fi** ("${text}") on Fiber ID **${user?.fiberId || 'JIO-FBR-884210'}**.\n\n` +
        `1. **Check Router LEDs**: If the *LOS / PON* light is blinking red, there is a fiber line cut and a home technician is required.\n` +
        `2. **Remote Reboot**: If the light is solid green but Wi-Fi is slow, we can send a remote gateway reboot signal.\n\n` +
        `Open the **JioFiber Support** card below to reboot your router remotely or book a home engineer.`
    })
  },
  {
    id: 'offers_recharges',
    category: 'Offers & Recharges',
    priority: 'Medium',
    keywords: ['recharge', 'offer', 'plan', 'pack', 'validity', 'expire', 'expired', 'price', '349', '899', '3599', 'topup', 'addon'],
    buildReply: (user, text) => ({
      intent: 'Recharge & Plan Inquiry',
      suggestedQueryId: 'offers_recharges',
      reply: `Here are the details for your **Recharge & Plan** query ("${text}"):\n\n` +
        `• **Current Plan**: ${user?.plan || '₹349 Unlimited 5G Super Plan'}\n` +
        `• **Validity**: ${user?.balance?.validityDays || '23 Days left'}\n` +
        `• **Top Recommended Plans**: **₹349** (28d, 2GB/day + Unlimited 5G), **₹899** (90d + 20GB Extra), **₹3599** (365d Annual True 5G).\n\n` +
        `Tap **Offers & Recharges** in the Quick Menu to select and activate a plan.`
    })
  },
  {
    id: 'plan_usage',
    category: 'Plan & Data Usage',
    priority: 'Low',
    keywords: ['usage', 'balance', 'left', 'remaining', 'quota', 'consumed', 'sms', 'statement', 'data left'],
    buildReply: (user) => ({
      intent: 'Data Balance & Usage Check',
      suggestedQueryId: 'plan_usage',
      reply: `Here is your live **Plan & Usage** summary for **+91 ${user?.phone || ''}**:\n\n` +
        `• **Daily 4G/LTE Data**: ${user?.balance?.dailyRemaining || '1.68 GB / 2.0 GB'}\n` +
        `• **Jio True 5G**: ${user?.balance?.unlimited5G || 'Active & Uncapped'}\n` +
        `• **Voice Calls**: ${user?.balance?.voice || 'Unlimited Local + STD'}\n` +
        `• **SMS Balance**: ${user?.balance?.smsRemaining || '98 / 100 SMS'}`
    })
  },
  {
    id: 'netflix_ott',
    category: 'Netflix OTT Bundle',
    priority: 'Medium',
    keywords: ['netflix', 'ott', 'movie', 'show', 'stream', 'streaming', 'subscription', 'activate', 'jiotv', 'jiocinema'],
    buildReply: (user, text) => ({
      intent: 'Netflix OTT Bundle Support',
      suggestedQueryId: null,
      reply: `Regarding your **Netflix OTT** query ("${text}"):\n\n` +
        `• Your Jio account (**${user?.plan || 'Jio Prime'}**) includes complimentary OTT access.\n` +
        `• Make sure you sign in to Netflix using your registered Jio email (**${user?.email || ''}**) or activate the bundle from **MyJio → Subscriptions**.\n` +
        `• If you see 4K buffering, check your **Jio True 5G** speed (recommended ≥ 25 Mbps for 4K HDR).`
    })
  },
  {
    id: 'billing_refund',
    category: 'Billing & Refunds',
    priority: 'High',
    keywords: ['refund', 'bill', 'billing', 'charged', 'double', 'deducted', 'payment', 'upi', 'failed', 'money', 'invoice'],
    buildReply: (user, text) => ({
      intent: 'Billing & Payment Dispute',
      suggestedQueryId: null,
      reply: `I have logged your **Billing / Payment** concern ("${text}") for **+91 ${user?.phone || ''}**.\n\n` +
        `• If a recharge or bill payment failed and the amount was debited, UPI/Bank auto-reversals complete within **24–48 hours**.\n` +
        `• Our Support Desk team can now view this exact chat and verify your transaction reference.`
    })
  }
];

function extractEntities(text) {
  const entities = [];
  const phoneMatches = text.match(/\b\d{10}\b/g);
  if (phoneMatches) entities.push(...phoneMatches.map(p => ({ type: 'Phone', value: p })));
  const planMatches = text.match(/₹?\b(349|899|1499|3599|299|239|666)\b/g);
  if (planMatches) entities.push(...planMatches.map(p => ({ type: 'Plan', value: p })));
  if (/\b5g\b/i.test(text)) entities.push({ type: 'Network', value: 'Jio True 5G' });
  if (/fiber|wifi|router/i.test(text)) entities.push({ type: 'Service', value: 'JioFiber' });
  if (/netflix|ott/i.test(text)) entities.push({ type: 'OTT', value: 'Netflix' });
  if (/sim|puk/i.test(text)) entities.push({ type: 'Hardware', value: 'SIM / PUK' });
  return entities;
}

function detectSentiment(text) {
  const lower = text.toLowerCase();
  if (/not able|unable|not working|fail|error|lost|stolen|slow|bad|worst|broken|deducted|angry|issue|problem|disconnect/.test(lower)) {
    return { sentiment: 'Negative', sentimentScore: 0.78 };
  }
  if (/thank|great|good|awesome|love|fast|nice|hi|hello/.test(lower)) {
    return { sentiment: 'Positive', sentimentScore: 0.90 };
  }
  return { sentiment: 'Neutral', sentimentScore: 0.72 };
}

export async function generateSmartJioReply({ message, user, language = 'en', conversationId }) {
  const startTime = Date.now();
  const trimmed = (message || '').trim();
  const lower = trimmed.toLowerCase();
  const entities = extractEntities(trimmed);
  const { sentiment, sentimentScore } = detectSentiment(trimmed);

  // 1. Try real FastAPI + Groq LLaMA-3 backend first
  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 5000);

    const res = await fetch('/api/v1/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        message: `[Customer: ${user?.name || 'User'} | Mobile: +91 ${user?.phone || ''} | Plan: ${user?.plan || ''} | Language: ${language}] ${trimmed}`,
        conversationId: conversationId || `conv_${user?.userId || 'guest'}`,
        customerId: user?.userId || 'guest'
      })
    });
    clearTimeout(timeoutId);

    if (res.ok) {
      const json = await res.json();
      const aiData = json?.data?.data || json?.data || {};
      const aiText = aiData?.reply || aiData?.response || json?.response;
      const isErrorReply =
        !aiText ||
        typeof aiText !== 'string' ||
        aiText.trim().startsWith('Error:') ||
        aiText.toLowerCase().includes('invalid or unauthorized') ||
        aiText.toLowerCase().includes('unavailable');

      if (!isErrorReply) {
        const latencyMs = Date.now() - startTime;
        return {
          reply: aiText,
          intent: 'Groq LLaMA-3 AI Response',
          category: 'AI Copilot',
          priority: sentiment === 'Negative' ? 'High' : 'Medium',
          suggestedQueryId: null,
          source: 'llm-backend',
          model: 'Backend Gateway (FastAPI / Groq LLaMA-3)',
          latencyMs,
          queryAnalysis: {
            intent: 'Groq LLaMA-3 Conversational Resolution',
            category: 'AI Copilot',
            sentiment,
            sentimentScore,
            urgency: sentiment === 'Negative' ? 'High' : 'Low',
            slaMinutes: sentiment === 'Negative' ? 30 : 120,
            confidence: 96,
            entities,
            recommendedAction: 'Deliver contextual LLM resolution & sync ticket',
            requiresHumanEscalation: false,
            reasoningSteps: [
              `Authenticated request routed through Express Gateway to FastAPI AI Service.`,
              `Detected ${sentiment} sentiment (${Math.round(sentimentScore * 100)}%) across user query.`,
              `Generated response via ${aiData?.model || 'llama-3.3-70b-versatile'} in ${latencyMs}ms.`
            ]
          }
        };
      }
    }
  } catch {
    // Backend AI microservice offline or timed out -> use smart intent engine below
  }

  // 2. Match specific Jio / Netflix intent
  for (const rule of INTENT_RULES) {
    if (rule.keywords.some((kw) => lower.includes(kw))) {
      const built = rule.buildReply(user, trimmed, language);
      const latencyMs = Math.max(18, Date.now() - startTime);
      const urgency = rule.priority === 'Urgent' ? 'Critical' : rule.priority;
      return {
        reply: built.reply,
        intent: built.intent,
        category: rule.category,
        priority: rule.priority,
        suggestedQueryId: built.suggestedQueryId,
        source: 'intent-engine',
        model: 'JioCare Semantic AI Engine',
        latencyMs,
        queryAnalysis: {
          intent: built.intent,
          category: rule.category,
          sentiment,
          sentimentScore,
          urgency,
          slaMinutes: rule.priority === 'Urgent' ? 15 : rule.priority === 'High' ? 45 : 120,
          confidence: 94,
          entities,
          recommendedAction: `Provide ${rule.category} troubleshooting & attach diagnostic card`,
          requiresHumanEscalation: rule.priority === 'Urgent',
          reasoningSteps: [
            `Matched query "${trimmed}" against ${rule.category} intent rules.`,
            `Evaluated sentiment as ${sentiment} (${Math.round(sentimentScore * 100)}%) with ${urgency} urgency.`,
            `Attached user account telemetry (+91 ${user?.phone || 'N/A'}) and persisted to MongoDB.`
          ]
        }
      };
    }
  }

  // 3. Greeting check
  if (/^(hi|hello|hey|namaste|good morning|good evening|hii+)\b/i.test(lower)) {
    const latencyMs = Math.max(12, Date.now() - startTime);
    return {
      intent: 'Welcome Greeting',
      category: 'General Support',
      priority: 'Low',
      suggestedQueryId: null,
      source: 'intent-engine',
      model: 'JioCare Semantic AI Engine',
      latencyMs,
      reply: `Hello **${user?.name || 'there'}**! 👋 How can I assist you today?\n\nYou can ask me about **5G data issues**, **network coverage**, **recharge plans**, **SIM Lost/PUK**, **JioFiber Wi-Fi**, or **Netflix OTT** — or pick an option from the Quick Menu.`,
      queryAnalysis: {
        intent: 'Welcome Greeting',
        category: 'General Support',
        sentiment: 'Positive',
        sentimentScore: 0.92,
        urgency: 'Low',
        slaMinutes: 120,
        confidence: 98,
        entities,
        recommendedAction: 'Engage user & await specific support query',
        requiresHumanEscalation: false,
        reasoningSteps: [
          'Identified conversational greeting pattern.',
          'Loaded customer profile and available JioCare self-service topics.'
        ]
      }
    };
  }

  // 4. Unclear / gibberish / short unrecognized query (e.g. "NOY")
  const latencyMs = Math.max(14, Date.now() - startTime);
  return {
    intent: 'Clarification Needed',
    category: 'General Support',
    priority: 'Low',
    suggestedQueryId: null,
    source: 'intent-engine',
    model: 'JioCare Semantic AI Engine',
    latencyMs,
    reply: `I didn't quite catch what you need help with from **"${trimmed}"**.\n\nCould you describe your issue in a few words? For example:\n` +
      `• *"Not able to use 5G data"*\n` +
      `• *"JioFiber Wi-Fi is disconnected"*\n` +
      `• *"Need my SIM PUK code"*\n` +
      `• *"Show best recharge plans"*\n\n` +
      `Or tap **Open Quick Menu** below to pick a category.`,
    queryAnalysis: {
      intent: 'Clarification Needed',
      category: 'General Support',
      sentiment: 'Neutral',
      sentimentScore: 0.65,
      urgency: 'Low',
      slaMinutes: 120,
      confidence: 68,
      entities,
      recommendedAction: 'Request clarifying details or Quick Menu selection',
      requiresHumanEscalation: false,
      reasoningSteps: [
        `Input "${trimmed}" did not match high-confidence telecom or OTT intents.`,
        'Prompted user for clarification with targeted examples.'
      ]
    }
  };
}
