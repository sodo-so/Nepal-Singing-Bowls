import { OrderItem } from './order-item.model';
import { Profile } from './profile.model';

export interface Order {
  id: number;
  created_at: string;
  user_id: string;
  total: number;
  status: string;
  shipping_info: {
    email: string;
    fullName: string;
    address: string;

    city: string;
    country: string;
    zip: string;
  };
  order_items: OrderItem[];
  profiles: Pick<Profile, 'full_name'> | null;
}
