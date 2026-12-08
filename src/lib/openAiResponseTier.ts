export const OPENAI_RESPONSE_TIERS = [
    { id: 'auto', name: 'Project default (Auto)' },
    { id: 'default', name: 'Standard' },
    { id: 'flex', name: 'Flex' },
    { id: 'priority', name: 'Priority (Fast)' },
    { id: 'scale', name: 'Scale' },
] as const;

export type OpenAiResponseTier = typeof OPENAI_RESPONSE_TIERS[number]['id'];

export function isOpenAiResponseTier(value: unknown): value is OpenAiResponseTier {
    return OPENAI_RESPONSE_TIERS.some(tier => tier.id === value);
}

/** Custom profiles opt in independently. Keep unrelated cURL requests intact. */
export function applyOpenAiResponseTier(body: unknown, url: string, tier: unknown): unknown {
    if (!isOpenAiResponseTier(tier) || !body || typeof body !== 'object' || Array.isArray(body)) return body;
    try {
        if (!/\/(chat\/completions|responses)\/?$/.test(new URL(url).pathname)) return body;
    } catch { return body; }
    return { ...body, service_tier: tier };
}
