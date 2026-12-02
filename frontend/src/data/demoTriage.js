export const SAMPLE_PRESETS = [
  {
    label: 'Duplicate Charge (Cache Hit)',
    email: 'jordan.lee@acme.co',
    text: 'I was charged twice for my monthly subscription on my credit card ($49.99 twice). Please refund the duplicate billing charge.'
  },
  {
    label: '500 Login Crash',
    email: 'dev.patel@cloudops.io',
    text: 'Users in our org are getting a 500 Internal Server Error on the login page after submitting SSO credentials. Production team is blocked!'
  },
  {
    label: 'Password Lockout',
    email: 'nina.k@finbank.org',
    text: 'I am locked out of my admin account and the password reset link expired before I received the email.'
  },
  {
    label: 'Enterprise SSO Inquiry',
    email: 'sam.wu@scaleai.dev',
    text: 'Can you share pricing and details for SAML SSO integration and API rate limits on the Enterprise tier?'
  }
];

export function createInitialDemoTickets() {
  const now = Date.now();
  return [
    {
      id: 'tkt-001',
      customer_mail: 'sarah.jones@company.com',
      raw_text:
        'I was charged twice for my monthly subscription this billing cycle. My credit card shows two identical charges of $49.99 on Sept 15th. Please refund the duplicate charge immediately.',
      status: 'completed',
      created_at: new Date(now - 3600_000 * 2).toISOString(),
      drafted_response:
        'Dear Sarah,\n\nThank you for flagging this. We verified the duplicate $49.99 charge on your Sept 15th billing cycle and initiated an immediate refund to your card ending in ****4821. It should appear within 3–5 business days.\n\nBest regards,\nSupport Team',
      classification: { category: 'billing', priority: 'high', sentiment: 'frustrated' },
      trace: {
        queueTimeMs: 42,
        cacheHit: false,
        similarity: 0.34,
        matchedId: null,
        model: 'DeepSeek-V4-Flash',
        embeddingModel: 'BAAI/bge-base-en-v1.5',
        latencyMs: 680
      }
    },
    {
      id: 'tkt-002',
      customer_mail: 'mike.chen@enterprise.io',
      raw_text:
        'The login page keeps showing a 500 Internal Server Error after I enter my credentials. I have tried clearing cookies, incognito mode, and multiple browsers. This started 2 hours ago and our team cannot access the dashboard.',
      status: 'processing',
      created_at: new Date(now - 3600_000).toISOString(),
      drafted_response: '',
      classification: null,
      trace: {
        queueTimeMs: 28,
        cacheHit: false,
        similarity: null,
        matchedId: null,
        model: 'DeepSeek-V4-Flash',
        embeddingModel: 'BAAI/bge-base-en-v1.5',
        latencyMs: null
      }
    },
    {
      id: 'tkt-003',
      customer_mail: 'lisa.park@startup.co',
      raw_text:
        'Hi, does the Enterprise tier include Okta SSO integration and custom SAML configurations? Also curious about the API rate limits for high-volume workloads.',
      status: 'completed',
      created_at: new Date(now - 5400_000).toISOString(),
      drafted_response:
        'Hello Lisa,\n\nYes — our Enterprise plan includes Okta SSO and custom SAML 2.0 support out of the box, with API limits up to 10,000 requests/minute (15,000 burst). Happy to schedule a quick technical walkthrough whenever works best.\n\nBest,\nSupport Team',
      classification: { category: 'general', priority: 'low', sentiment: 'neutral' },
      trace: {
        queueTimeMs: 31,
        cacheHit: false,
        similarity: 0.29,
        matchedId: null,
        model: 'DeepSeek-V4-Flash',
        embeddingModel: 'BAAI/bge-base-en-v1.5',
        latencyMs: 590
      }
    },
    {
      id: 'tkt-004',
      customer_mail: 'alex.rivera@gmail.com',
      raw_text:
        'I cannot access my account anymore. I tried resetting my password but the reset email never arrives, even in spam. I have urgent project files stored there.',
      status: 'pending',
      created_at: new Date(now - 1800_000).toISOString(),
      drafted_response: '',
      classification: null,
      trace: {
        queueTimeMs: 19,
        cacheHit: false,
        similarity: null,
        matchedId: null,
        model: 'DeepSeek-V4-Flash',
        embeddingModel: 'BAAI/bge-base-en-v1.5',
        latencyMs: null
      }
    },
    {
      id: 'tkt-005',
      customer_mail: 'priya.sharma@techcorp.in',
      raw_text:
        'Just wanted to say your new dark-mode dashboard redesign is fantastic! The real-time triage status widget has saved our ops team hours this week.',
      status: 'completed',
      created_at: new Date(now - 7200_000).toISOString(),
      drafted_response:
        'Hi Priya,\n\nThank you so much for the kind note! We are thrilled the real-time dashboard is helping your ops team move faster. Please let us know anytime if you have feature requests.\n\nWarmly,\nSupport Team',
      classification: { category: 'general', priority: 'low', sentiment: 'happy' },
      trace: {
        queueTimeMs: 25,
        cacheHit: false,
        similarity: 0.18,
        matchedId: null,
        model: 'DeepSeek-V4-Flash',
        embeddingModel: 'BAAI/bge-base-en-v1.5',
        latencyMs: 510
      }
    }
  ];
}

const STOPWORDS = new Set([
  'a', 'an', 'and', 'are', 'as', 'at', 'be', 'by', 'can', 'for', 'from', 'have',
  'i', 'in', 'is', 'it', 'my', 'of', 'on', 'or', 'our', 'please', 'so', 'that',
  'the', 'this', 'to', 'we', 'with', 'you', 'your', 'about', 'after', 'also'
]);

function tokenize(text) {
  return (text.toLowerCase().match(/[a-z0-9]+/g) || []).filter((t) => !STOPWORDS.has(t));
}

function jaccardSimilarity(aText, bText) {
  const aSet = new Set(tokenize(aText));
  const bSet = new Set(tokenize(bText));
  if (aSet.size === 0 || bSet.size === 0) return 0;
  let intersection = 0;
  for (const tok of aSet) {
    if (bSet.has(tok)) intersection += 1;
  }
  const union = aSet.size + bSet.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

export function classifyAndDraftDemoTicket(rawText, customerMail, existingTickets = []) {
  const lower = rawText.toLowerCase();

  // 1. Check semantic cache proxy against completed tickets (mirrors pgvector match_tickets)
  let bestMatch = null;
  let bestSim = 0;
  for (const t of existingTickets) {
    if (t.status !== 'completed' || !t.classification || !t.drafted_response) continue;
    const sim = jaccardSimilarity(rawText, t.raw_text);
    if (sim > bestSim) {
      bestSim = sim;
      bestMatch = t;
    }
  }

  if (bestMatch && bestSim >= 0.32) {
    const scaledSim = Number(Math.min(0.96, 0.85 + (bestSim - 0.32) * 0.25).toFixed(2));
    const nameHint = (customerMail || 'there').split('@')[0].replace(/[._-]+/g, ' ');
    const politeName = nameHint
      ? nameHint.charAt(0).toUpperCase() + nameHint.slice(1)
      : 'there';
    const adaptedDraft = bestMatch.drafted_response.replace(
      /^(Dear|Hi|Hello)\s+[^,\n]+,/i,
      `Hi ${politeName},`
    );
    return {
      classification: { ...bestMatch.classification },
      drafted_response: adaptedDraft,
      trace: {
        queueTimeMs: 24,
        cacheHit: true,
        similarity: scaledSim,
        matchedId: bestMatch.id,
        model: 'Cache Bypass (DeepSeek skipped)',
        embeddingModel: 'BAAI/bge-base-en-v1.5',
        latencyMs: 95
      }
    };
  }

  // 2. Fallback to AI classification proxy (mirrors DeepSeek prompt schema)
  let category = 'general';
  if (/500|error|bug|crash|broken|fail|exception|timeout|outage|down/.test(lower)) {
    category = 'technical_bug';
  } else if (/bill|charge|refund|invoice|payment|subscription|card|\$/.test(lower)) {
    category = 'billing';
  } else if (/password|login|locked|reset|account|sso|access|2fa|mfa/.test(lower)) {
    category = 'account_issue';
  }

  let priority = 'medium';
  if (/urgent|immediately|outage|blocked|production|critical|cannot access|500/.test(lower)) {
    priority = 'urgent';
  } else if (/twice|refund|deadline|locked out|failed|error/.test(lower)) {
    priority = 'high';
  } else if (/question|curious|pricing|thank|awesome|fantastic|love|info/.test(lower)) {
    priority = 'low';
  }

  let sentiment = 'neutral';
  if (/fantastic|thank|love|great|awesome|thrilled/.test(lower)) {
    sentiment = 'happy';
  } else if (/unacceptable|terrible|angry|furious|ridiculous|blocked|500/.test(lower)) {
    sentiment = 'angry';
  } else if (/twice|never arrives|locked|immediately|urgent|problem|issue|stuck/.test(lower)) {
    sentiment = 'frustrated';
  }

  const nameHint = (customerMail || 'there').split('@')[0].replace(/[._-]+/g, ' ');
  const salutation = nameHint
    ? `Hi ${nameHint.charAt(0).toUpperCase() + nameHint.slice(1)},`
    : 'Hello,';

  let drafted_response = '';
  if (category === 'billing') {
    drafted_response = `${salutation}\n\nThank you for contacting billing support. We are reviewing the transaction details on your account and will resolve any duplicate or unexpected charges within 1 business day (refunds typically post in 3–5 business days).\n\nBest regards,\nBilling Support`;
  } else if (category === 'technical_bug') {
    drafted_response = `${salutation}\n\nWe apologize for the disruption and have escalated this issue to our engineering on-call team with priority status. We are inspecting server logs around your workspace and will follow up with an update shortly.\n\nBest regards,\nTechnical Support`;
  } else if (category === 'account_issue') {
    drafted_response = `${salutation}\n\nWe understand how urgent account access is. We have triggered a fresh security verification & password recovery check for ${customerMail}—please allow 2 minutes and check your inbox or spam folder, and reply here if access is still blocked.\n\nBest regards,\nAccount Security Team`;
  } else if (sentiment === 'happy') {
    drafted_response = `${salutation}\n\nThank you for sharing such positive feedback! We have passed your message along to our product and engineering teams.\n\nWarmly,\nSupport Team`;
  } else {
    drafted_response = `${salutation}\n\nThanks for reaching out! Our solutions team has reviewed your inquiry and can confirm our platform supports your requirements. Let us know if you would like documentation or a live walkthrough.\n\nBest regards,\nCustomer Success`;
  }

  return {
    classification: { category, priority, sentiment },
    drafted_response,
    trace: {
      queueTimeMs: 32,
      cacheHit: false,
      similarity: Number(Math.max(0.18, bestSim).toFixed(2)),
      matchedId: null,
      model: 'DeepSeek-V4-Flash',
      embeddingModel: 'BAAI/bge-base-en-v1.5',
      latencyMs: 640
    }
  };
}
