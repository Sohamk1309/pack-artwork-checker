// The exact JSON shape Gemini must return.
// Passing this as `responseSchema` makes Gemini return valid JSON in this shape
// (structured output), instead of free text we would have to parse.
//
// Design note: every field describes WHAT IS PRINTED, never whether it is correct.
// Judging correctness is the rule engine's job, not the AI's.

const str = (description) => ({ type: 'STRING', nullable: true, description });
const num = (description) => ({ type: 'NUMBER', nullable: true, description });
const bool = (description) => ({ type: 'BOOLEAN', description });

const PANEL = { type: 'STRING', enum: ['front', 'back', 'both'], nullable: true, description: 'Which panel this is printed on' };
const SIZE = num('Approximate height in pixels of the capital letters of this text in the image');

export const extractionSchema = {
  type: 'OBJECT',
  properties: {
    product_name: str('Product name exactly as printed, letter for letter, including any typos'),
    product_name_panel: PANEL,
    variant: str('Sub-line under the product name, exactly as printed (e.g. "with Zinc")'),

    net_quantity_mentions: {
      type: 'ARRAY',
      description: 'Every place a net quantity is printed (front and back). Empty array if none.',
      items: {
        type: 'OBJECT',
        properties: {
          text: str('Exactly as printed, e.g. "30 ml" or "Net Qty: 30 ml"'),
          panel: { type: 'STRING', enum: ['front', 'back'] },
          font_size_px: SIZE,
        },
        required: ['text', 'panel'],
      },
    },

    mrp: {
      type: 'OBJECT',
      properties: {
        panel: PANEL,
        present: bool('Is a maximum retail price printed anywhere?'),
        text: str('Exactly as printed, e.g. "MRP Rs 649.00"'),
        value: num('The number only, e.g. 649'),
        font_size_px: SIZE,
      },
      required: ['present'],
    },

    tax_inclusive: {
      type: 'OBJECT',
      properties: {
        panel: PANEL,
        present: bool('Is the phrase "Inclusive of all taxes" (or equivalent) printed?'),
        text: str('Exactly as printed'),
        next_to_mrp: bool('Is it printed right next to the MRP?'),
      },
      required: ['present', 'next_to_mrp'],
    },

    batch: {
      type: 'OBJECT',
      properties: {
        panel: PANEL,
        present: bool('Is a batch number printed?'),
        label: str('The label exactly as printed, e.g. "Batch No."'),
        value: str('The batch code'),
      },
      required: ['present'],
    },

    mfg_date: {
      type: 'OBJECT',
      properties: {
        panel: PANEL,
        present: bool('Is a manufacturing date printed?'),
        label: str('Label as printed, e.g. "Mfg. Date"'),
        text: str('Date as printed, e.g. "11/2026"'),
      },
      required: ['present'],
    },

    expiry: {
      type: 'OBJECT',
      properties: {
        panel: PANEL,
        present: bool('Is an expiry / use-before date printed?'),
        label: str('Label as printed, e.g. "Use before" or "Expiry"'),
        text: str('Date as printed, e.g. "10/2028"'),
      },
      required: ['present'],
    },

    manufacturer: {
      type: 'OBJECT',
      properties: {
        panel: PANEL,
        present: bool('Is a "Manufactured by" block printed? A "Marketed by" block does NOT count.'),
        text: str('The whole "Manufactured by" block copied exactly as printed (company name and full address). Copy only the printed text, nothing else.'),
      },
      required: ['present'],
    },

    marketed_by: str('"Marketed by" text if printed, else null'),

    licence_number: {
      type: 'OBJECT',
      properties: {
        panel: PANEL,
        present: bool('Is a manufacturing licence number printed?'),
        value: str('Licence number as printed'),
      },
      required: ['present'],
    },

    customer_care: {
      type: 'OBJECT',
      properties: {
        panel: PANEL,
        email: str('Customer care email if printed'),
        phone: str('Customer care phone if printed'),
      },
    },

    section_headings: {
      type: 'ARRAY',
      description: 'Every section heading exactly as printed, letter for letter (e.g. "DIRECTIONS", "INGREDIENTS", "CAUTION")',
      items: { type: 'STRING' },
    },

    ingredients: {
      type: 'ARRAY',
      description: 'The ingredient list split on commas, in printed order, each exactly as printed including typos. Empty if no list.',
      items: { type: 'STRING' },
    },
    ingredients_font_size_px: SIZE,
    ingredients_panel: PANEL,

    claims: {
      type: 'ARRAY',
      description: 'Every marketing claim or bullet point on the pack, exactly as printed',
      items: { type: 'STRING' },
    },

    claims_panel: PANEL,

    directions: {
      type: 'OBJECT',
      properties: { panel: PANEL, present: bool('Are directions for use printed?'), text: str('Directions text') },
      required: ['present'],
    },
    cautions: {
      type: 'OBJECT',
      properties: { panel: PANEL, present: bool('Are cautions / warnings printed?'), text: str('Caution text') },
      required: ['present'],
    },

    size_comparison: {
      type: 'OBJECT',
      description: 'Compare printed text sizes by eye',
      properties: {
        mrp_vs_ingredients: { type: 'STRING', enum: ['larger', 'similar', 'smaller', 'absent'] },
        net_quantity_vs_ingredients: {
          type: 'STRING',
          enum: ['larger', 'similar', 'smaller', 'absent'],
          description: 'Use the LARGEST net quantity mention',
        },
      },
      required: ['mrp_vs_ingredients', 'net_quantity_vs_ingredients'],
    },

    other_text: {
      type: 'ARRAY',
      description: 'Any other text on the pack not captured above (taglines, badges, stickers), exactly as printed',
      items: { type: 'STRING' },
    },
  },
  required: [
    'product_name', 'net_quantity_mentions', 'mrp', 'tax_inclusive', 'batch', 'mfg_date', 'expiry',
    'manufacturer', 'licence_number', 'section_headings', 'ingredients', 'claims',
    'directions', 'cautions', 'size_comparison',
  ],
};
