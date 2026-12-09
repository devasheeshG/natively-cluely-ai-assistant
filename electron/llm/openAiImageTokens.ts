/** High-detail image input estimate using OpenAI's patch and tile sizing rules.
 *  Input dimensions are already bounded to 1536 px by the encoder. */
export function estimateOpenAiImageTokens(model: string, width: number, height: number): number {
  const id = model.toLowerCase();
  const tilePricing = /^(?:gpt-4o(?:-mini)?|gpt-4\.1|gpt-5(?:\.1)?|o1(?:-pro)?|o3)(?:$|-\d{4}-)/.test(id);
  if (tilePricing) {
    const scale = Math.min(1, 768 / Math.min(width, height));
    const tiles = Math.ceil(Math.floor(width * scale) / 512) * Math.ceil(Math.floor(height * scale) / 512);
    if (id.startsWith('gpt-4o-mini')) return 2_833 + tiles * 5_667;
    if (id.startsWith('gpt-4')) return 85 + tiles * 170;
    if (id.startsWith('gpt-5')) return 70 + tiles * 140;
    return 75 + tiles * 150;
  }
  const multiplier = id.startsWith('gpt-4.1-mini') ? 1.62
    : id.startsWith('gpt-4.1-nano') ? 2.46
      : id.startsWith('gpt-5-nano') ? 1.5
        : id.startsWith('o4-mini') ? 1.72 : 1.2;
  return Math.ceil(Math.ceil(width / 32) * Math.ceil(height / 32) * multiplier);
}
