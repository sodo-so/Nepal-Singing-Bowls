import { Product } from './product.model';

export interface OrderItem {
  id: number;
  order_id: number;
  product_id: number | null;
  quantity: number;
  price: number;
  products: Product | null; // From Supabase relation
}