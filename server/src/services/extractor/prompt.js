// Instructions sent to Gemini with each artwork image.
// The most important instruction is "transcribe, don't correct": vision models
// tend to silently fix typos ("Niacinamde" -> "Niacinamide"), which would hide
// exactly the spelling errors we need to catch.

export const EXTRACTION_PROMPT = `You are reading a cosmetics pack artwork for a pre-print compliance check.
The image shows the FRONT panel (left) and BACK panel (right) of one pack.
Ignore the small grey file markers such as "A01 - FRONT" or "A01 - BACK"; they are not part of the artwork.

Your only job is to TRANSCRIBE what is printed into the JSON schema. Do not judge or fix anything.

Strict rules:
1. Copy text EXACTLY as printed, letter for letter. NEVER correct spelling mistakes.
   If the pack says "Niacinamde" or "DIRECTONS", write "Niacinamde" or "DIRECTONS".
2. If something is not printed, set present=false (or null / empty array). Never guess or fill in
   what "should" be there. A "Marketed by" address is NOT a manufacturer address.
3. List ingredients in the exact printed order, one array item per comma-separated ingredient.
4. List every bullet point and marketing claim on the pack in "claims".
5. Record EVERY net quantity mention, front and back, with its panel.
6. Estimate font sizes as the pixel height of capital letters. Be careful with very small text:
   if the MRP is printed much smaller than the ingredient list, say so in size_comparison.
7. Section headings go in section_headings exactly as printed (keep the original letter case).
8. Every field holds ONLY text copied from the pack. Never add notes, explanations or comments inside a field.`;
