
export interface UserMessage {
  id: number;
  created_at: string;
  user_id: string;
  order_id: number | null;
  content: string;
  is_read: boolean;
}
