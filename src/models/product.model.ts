


export interface Product {
  id?: number;
  created_at?: string;
  name: Record<string, string>;
  description: Record<string, string>;
  note: Record<string, string>;
  diameter: string;
  price: number;
  image_url?: string;
  thumbnail_url?: string;
  category: 'Bowl' | 'Accessory';
}