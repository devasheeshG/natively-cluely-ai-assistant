export const OPENAI_RESPONSE_TIERS = [
    { id: 'auto', name: 'Project default (Auto)' },
    { id: 'default', name: 'Standard' },
    { id: 'flex', name: 'Flex' },
    { id: 'priority', name: 'Priority (Fast)' },
    { id: 'ultrafast', name: 'Ultrafast' },
    { id: 'scale', name: 'Scale' },
] as const;

export type OpenAiResponseTier = typeof OPENAI_RESPONSE_TIERS[number]['id'];

export function isOpenAiResponseTier(value: unknown): value is OpenAiResponseTier {
    return OPENAI_RESPONSE_TIERS.some(tier => tier.id === value);
}

export const ULTRAFAST_ENDPOINT_ERROR = 'Ultrafast requires a Responses API endpoint (/v1/responses).';

export function curlUsesResponsesEndpoint(curl: string): boolean {
    return /https?:\/\/[^\s'"?#]+\/responses\/?(?=[?#\s'"]|$)/.test(curl);
}

/** Custom profiles opt in independently. Keep unrelated cURL requests intact. */
export function applyOpenAiResponseTier(body: unknown, url: string, tier: unknown): unknown {
    if (!isOpenAiResponseTier(tier)) return body;
    let pathname = '';
    try {
        pathname = new URL(url).pathname;
    } catch { /* invalid URL */ }
    if (tier === 'ultrafast' && !/\/responses\/?$/.test(pathname)) throw new Error(ULTRAFAST_ENDPOINT_ERROR);
    if (!/\/(chat\/completions|responses)\/?$/.test(pathname) || !body || typeof body !== 'object' || Array.isArray(body)) return body;
    return { ...body, service_tier: tier };
}
