import mongoose from 'mongoose';
import { parseQuantity } from '../data/products.js';

// Seeded from data/product_master.csv (npm run seed).
const productSchema = new mongoose.Schema(
  {
    code: { type: String, required: true, unique: true },
    name: { type: String, required: true },
    variant: String,
    netQuantity: { type: String, required: true },
    mrp: { type: Number, required: true },
    ingredients: [String],
    approvedClaims: [String],
  },
  { timestamps: true },
);

/** The plain shape the rule engine expects (same as data/products.js produces). */
productSchema.methods.toRuleProduct = function toRuleProduct() {
  return {
    code: this.code,
    name: this.name,
    variant: this.variant,
    netQuantity: this.netQuantity,
    netQuantityParsed: parseQuantity(this.netQuantity),
    mrp: this.mrp,
    ingredients: [...this.ingredients],
    approvedClaims: [...this.approvedClaims],
  };
};

export const Product = mongoose.model('Product', productSchema);
